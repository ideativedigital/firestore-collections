import { beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { colDef } from '../src/collections'

const mocks = vi.hoisted(() => {
  const timestampFromDateMock = vi.fn((d: Date) => ({ toDate: () => d }))
  const collectionFactoryMock = vi.fn()
  class TimestampMock {
    constructor(private readonly d: Date) {}
    static fromDate(date: Date) {
      return timestampFromDateMock(date)
    }
    toDate() {
      return this.d
    }
  }
  return {
    timestampFromDateMock,
    collectionFactoryMock,
    TimestampMock
  }
})

vi.mock('firebase-admin/firestore', () => ({
  Timestamp: mocks.TimestampMock
}))

import { makeAdminCollection, mkFirestoreAdminCollections } from '../src/admin'

describe('admin behavior', () => {
  const schema = z.object({
    email: z.string().email(),
    createdAt: z.date().optional()
  })

  let docStore: Record<string, any>
  let col: any
  let db: any

  const mkDocRef = (id: string) => ({
    get: vi.fn(async () => ({
      exists: Boolean(docStore[id]),
      data: () => docStore[id]
    })),
    create: vi.fn(async (data: any) => {
      docStore[id] = { ...data, id }
    }),
    update: vi.fn(async (data: any) => ({ ok: true, data })),
    delete: vi.fn(async () => {
      delete docStore[id]
    })
  })

  beforeEach(() => {
    vi.clearAllMocks()
    docStore = {
      existsDoc: { id: 'existsDoc', email: 'a@b.com' }
    }
    col = {
      get: vi.fn(async () => ({
        docs: [{ data: () => ({ id: '1', email: 'a@b.com' }) }]
      })),
      doc: vi.fn((id: string) => mkDocRef(id)),
      where: vi.fn((_field: unknown, _op: unknown, _val: unknown) => ({
        get: vi.fn(async () => ({
          docs: [{ data: () => ({ id: 'w1', email: 'where@x.com' }) }]
        }))
      })),
      add: vi.fn(async (data: any) => {
        docStore.generated = { ...data, id: 'generated' }
        return { id: 'generated' }
      })
    }
    db = {
      collection: vi.fn((_name: string) => ({
        withConverter: vi.fn(() => col)
      }))
    }
  })

  it('covers admin collection read/write and conditional branches', async () => {
    const admin = makeAdminCollection(db, 'users', schema)

    const docs = await admin.docs()
    expect(docs.data()).toEqual([{ id: '1', email: 'a@b.com' }])

    expect((await admin.getOne('existsDoc'))?.id).toBe('existsDoc')
    expect(await admin.exists('existsDoc')).toBe(true)
    expect(await admin.exists('missing')).toBe(false)

    const found = await admin.getOrCreate('existsDoc', { email: 'existing@x.com' } as any)
    expect(found.id).toBe('existsDoc')

    const created = await admin.getOrCreate('newDoc', { email: 'new@x.com' } as any)
    expect(created.id).toBe('newDoc')

    const queried = await admin.query('email', '==', 'a@b.com')
    expect(queried.data()[0].id).toBe('w1')

    await admin.update('existsDoc', { email: 'changed@x.com' } as any)
    expect(await admin.create({ email: 'add@x.com' } as any)).toBe('generated')

    expect(await admin.create({ email: 'id@x.com' } as any, 'fixed-id')).toBe('fixed-id')
    expect(await admin.create({ email: 'id@x.com' } as any, 'existsDoc')).toBe('existsDoc')

    await admin.delete('existsDoc')
    expect(docStore.existsDoc).toBeUndefined()
  })

  it('uses provided converter option path', () => {
    const converter = { toFirestore: vi.fn(), fromFirestore: vi.fn() } as any
    const localDb = {
      collection: vi.fn(() => {
        const withConverter = vi.fn(() => col)
        return { withConverter }
      })
    }

    makeAdminCollection(localDb as any, 'users', schema, { converter })
    const call = (localDb.collection as any).mock.results[0].value.withConverter.mock.calls[0][0]
    expect(call).toBe(converter)
  })

  it('builds registry with static and factory definitions', async () => {
    const registry = {
      users: colDef('users', schema),
      drivers: (companyId: string) => colDef(`companies/${companyId}/drivers`, schema)
    }
    const cols = mkFirestoreAdminCollections(db, registry)

    expect(typeof cols.users.docs).toBe('function')
    expect(typeof cols.drivers).toBe('function')

    await cols.users.docs()
    await cols.drivers('co-1').docs()

    expect(db.collection).toHaveBeenCalledWith('users')
    expect(db.collection).toHaveBeenCalledWith('companies/co-1/drivers')
  })

  it('covers default timestamp converter for Date', () => {
    makeAdminCollection(db, 'users', schema)
    const converter = (db.collection as any).mock.results[0].value.withConverter.mock.calls[0][0]

    const now = new Date('2026-02-02T10:00:00.000Z')
    const toDbFromDate = converter.toFirestore({
      id: 'x',
      email: 'x@y.com',
      createdAt: now,
      doc: {} as any
    })
    expect(mocks.timestampFromDateMock).toHaveBeenCalled()
    expect(toDbFromDate.createdAt.toDate()).toEqual(now)

    const fromDb = converter.fromFirestore({
      id: 'z',
      data: () => ({
        email: 'z@y.com',
        createdAt: new mocks.TimestampMock(now)
      })
    })
    expect(fromDb.id).toBe('z')
    expect(fromDb.createdAt).toBeInstanceOf(Date)
  })
})
