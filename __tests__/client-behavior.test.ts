import { beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { colDef } from '../src/collections'

const mocks = vi.hoisted(() => {
  const collectionMock = vi.fn()
  const docMock = vi.fn()
  const queryMock = vi.fn()
  const limitMock = vi.fn()
  const getDocsMock = vi.fn()
  const getDocMock = vi.fn()
  const getCountFromServerMock = vi.fn()
  const addDocMock = vi.fn()
  const setDocMock = vi.fn()
  const updateDocMock = vi.fn()
  const deleteDocMock = vi.fn()
  const onSnapshotMock = vi.fn()

  class FieldValueMock {}
  class TimestampMock {
    constructor(public readonly value: Date) {}
    static fromDate(date: Date) {
      return new TimestampMock(date)
    }
    toDate() {
      return this.value
    }
  }

  return {
    collectionMock,
    docMock,
    queryMock,
    limitMock,
    getDocsMock,
    getDocMock,
    getCountFromServerMock,
    addDocMock,
    setDocMock,
    updateDocMock,
    deleteDocMock,
    onSnapshotMock,
    FieldValueMock,
    TimestampMock
  }
})

vi.mock('firebase/firestore', () => ({
  addDoc: mocks.addDocMock,
  collection: mocks.collectionMock,
  deleteDoc: mocks.deleteDocMock,
  doc: mocks.docMock,
  FieldValue: mocks.FieldValueMock,
  getCountFromServer: mocks.getCountFromServerMock,
  getDoc: mocks.getDocMock,
  getDocs: mocks.getDocsMock,
  limit: mocks.limitMock,
  onSnapshot: mocks.onSnapshotMock,
  query: mocks.queryMock,
  setDoc: mocks.setDocMock,
  Timestamp: mocks.TimestampMock,
  updateDoc: mocks.updateDocMock
}))

import { improveQuerySnapshot, makeFeuerCollection, mkFirestoreFrontCollections } from '../src/client'

describe('client behavior', () => {
  const schema = z.object({
    name: z.string(),
    createdAt: z.date().optional()
  })
  let colRef: any
  let convertedCol: any

  beforeEach(() => {
    vi.clearAllMocks()
    convertedCol = { id: 'users-col' }
    colRef = {
      withConverter: vi.fn(() => convertedCol)
    }
    mocks.collectionMock.mockReturnValue(colRef)
    mocks.limitMock.mockImplementation(n => ({ kind: 'limit', n }))
    mocks.queryMock.mockImplementation((...args) => ({ kind: 'query', args }))
    mocks.docMock.mockImplementation((...args) => ({ kind: 'doc', args, id: args[1] ?? args[2] }))
    mocks.addDocMock.mockResolvedValue({ id: 'new-doc' })
    mocks.setDocMock.mockResolvedValue(undefined)
    mocks.updateDocMock.mockResolvedValue(undefined)
    mocks.deleteDocMock.mockResolvedValue(undefined)
    mocks.getCountFromServerMock.mockResolvedValue({ data: () => ({ count: 7 }) })
    mocks.getDocsMock.mockResolvedValue({
      docs: [{ data: () => ({ id: '1', name: 'Alice' }) }]
    })
    mocks.getDocMock.mockResolvedValue({
      data: () => ({ id: '1', name: 'Alice' }),
      exists: () => true
    })
    mocks.onSnapshotMock.mockImplementation((ref, cb) => {
      if (ref?.kind === 'doc') {
        cb({
          data: () => ({ id: '1', name: 'snap-doc', doc: {} })
        })
      } else {
        cb({
          docs: [{ data: () => ({ id: '1', name: 'snap' }) }]
        })
      }
      return vi.fn()
    })
  })

  it('improves query snapshots with data helper', () => {
    const snap = {
      docs: [{ data: () => ({ id: 'a' }) }, { data: () => ({ id: 'b' }) }]
    }
    const improved = improveQuerySnapshot(snap as any)
    expect(improved.data()).toEqual([{ id: 'a' }, { id: 'b' }])
  })

  it('covers makeFeuerCollection read/write/subscription methods', async () => {
    const db = { tag: 'db' } as any
    const collection = makeFeuerCollection(db, 'users', schema)

    expect(collection.zodType).toBe(schema)
    expect(collection.colPath).toBe('users')

    await collection.docs()
    expect(mocks.limitMock).toHaveBeenCalledWith(100)
    await collection.docs(5)
    expect(mocks.limitMock).toHaveBeenCalledWith(5)

    const one = await collection.get('1')
    expect(one?.name).toBe('Alice')

    await collection.query({ kind: 'where' } as any, { kind: 'orderBy' } as any)
    await collection.count()
    await collection.count({ kind: 'where' } as any, { kind: 'limit' } as any)
    expect(await collection.exists('1')).toBe(true)

    await collection.search('')
    await collection.search('alice')

    const getUpdated = await collection.update('1', { name: 'Alicia' } as any)
    expect(typeof getUpdated).toBe('function')
    await getUpdated()

    const getUpserted = await collection.upsert('1', { name: 'Alicia' } as any)
    expect(typeof getUpserted).toBe('function')
    await getUpserted()

    expect(await collection.create({ name: 'Bob' })).toBe('new-doc')
    expect(await collection.create({ name: 'Bob' }, 'custom-id')).toBe('custom-id')
    await collection.delete('custom-id')

    const unsubCol = collection.onSnapshot(s => {
      expect(s.data()).toEqual([{ id: '1', name: 'snap' }])
    })
    expect(typeof unsubCol).toBe('function')

    const unsubDoc = collection.onDocSnapshot('1', s => {
      expect(s.id).toBe('1')
      expect(s.name).toBe('snap-doc')
    })
    expect(typeof unsubDoc).toBe('function')

    const unsubQuery = collection.onQuerySnapshot(
      col => ({ kind: 'custom-query', col } as any),
      s => {
        expect(s.data()).toEqual([{ id: '1', name: 'snap' }])
      }
    )
    expect(typeof unsubQuery).toBe('function')
  })

  it('uses search mapper when provided in options', async () => {
    const db = {} as any
    const searchRule = [{ kind: 'where' } as any]
    const collection = makeFeuerCollection(db, 'users', schema, {
      search: term => {
        expect(term).toBe('needle')
        return searchRule
      }
    })

    await collection.search('needle')
    const calls = mocks.queryMock.mock.calls
    expect(calls.some(args => args[0] === convertedCol && args[1] === searchRule[0])).toBe(true)
  })

  it('builds registry with static and factory collection definitions', async () => {
    const db = {} as any
    const registry = {
      users: colDef('users', schema),
      drivers: (companyId: string) => colDef(`companies/${companyId}/drivers`, schema)
    }

    const cols = mkFirestoreFrontCollections(db, registry)
    expect(typeof cols.users.docs).toBe('function')
    expect(typeof cols.drivers).toBe('function')
    await cols.users.docs()
    await cols.drivers('c1').docs()
    expect(mocks.collectionMock).toHaveBeenCalledWith(db, 'users')
    expect(mocks.collectionMock).toHaveBeenCalledWith(db, 'companies/c1/drivers')
  })
})
