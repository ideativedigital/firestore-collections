import { beforeEach, describe, expect, it, vi } from 'vitest'

const { onSnapshotMock, getDocsMock } = vi.hoisted(() => ({
  onSnapshotMock: vi.fn(),
  getDocsMock: vi.fn()
}))

vi.mock('firebase/firestore', () => ({
  onSnapshot: onSnapshotMock,
  getDocs: getDocsMock
}))

import { createFeuerStore, createFueurStore } from '../src/zustand'

type User = { name: string }

const makeSnapshot = (items: Array<{ id: string; name: string }>) => ({
  docs: items.map(item => ({
    data: () => ({ ...item, doc: {} })
  }))
})

describe('createFeuerStore', () => {
  beforeEach(() => {
    onSnapshotMock.mockReset()
    getDocsMock.mockReset()
  })

  it('fetches from collection search and resolves initialized', async () => {
    const collection = {
      id: 'users',
      search: vi.fn(async () => ({
        data: () => [{ id: '1', name: 'Alice', doc: {} }]
      })),
      update: vi.fn(),
      upsert: vi.fn(),
      create: vi.fn(),
      delete: vi.fn()
    } as any

    const [useStore, , , initialized] = createFeuerStore<User>(collection)
    await useStore.getState().fetch()
    await initialized

    expect(collection.search).toHaveBeenCalledWith('')
    expect(useStore.getState().isInitialized).toBe(true)
    expect(useStore.getState().items).toHaveLength(1)
  })

  it('uses defaultFetcher path and snapshot subscription during init', async () => {
    const collection = {
      id: 'users',
      search: vi.fn(),
      update: vi.fn(),
      upsert: vi.fn(),
      create: vi.fn(),
      delete: vi.fn()
    } as any
    const unsub = vi.fn()
    onSnapshotMock.mockImplementation((_ref, cb) => {
      cb(makeSnapshot([{ id: '2', name: 'Bob' }]))
      return unsub
    })

    const [useStore] = createFeuerStore<User>(collection, {
      defaultFetcher: async () => ({ mocked: true } as any)
    })

    const returnedUnsub = await useStore.getState().init()
    expect(typeof returnedUnsub).toBe('function')
    expect(useStore.getState().items.map(i => i.id).sort()).toEqual(['2'])
    expect(useStore.getState().isInitialized).toBe(true)
    expect(getDocsMock).not.toHaveBeenCalled()
  })

  it('handles subsequent snapshot events after first initialization', async () => {
    const collection = {
      id: 'users',
      search: vi.fn(),
      update: vi.fn(),
      upsert: vi.fn(),
      create: vi.fn(),
      delete: vi.fn()
    } as any
    onSnapshotMock.mockImplementation((_ref, cb) => {
      cb(makeSnapshot([{ id: '1', name: 'first' }]))
      cb(makeSnapshot([{ id: '2', name: 'second' }]))
      return vi.fn()
    })

    const [useStore] = createFeuerStore<User>(collection)
    await useStore.getState().init()
    expect(useStore.getState().isInitialized).toBe(true)
    expect(useStore.getState().items.map(i => i.id).sort()).toEqual(['1', '2'])
  })

  it('exposes CRUD passthroughs and local merge/remove', async () => {
    const collection = {
      id: 'users',
      search: vi.fn(async () => ({ data: () => [] })),
      update: vi.fn(async () => undefined),
      upsert: vi.fn(async () => undefined),
      create: vi.fn(async () => '3'),
      delete: vi.fn(async () => undefined)
    } as any

    const [useStore] = createFeuerStore<User>(collection)
    useStore.getState().merge([{ id: '1', name: 'A', doc: {} } as any])
    await useStore.getState().update('1', { name: 'AA' } as any)
    await useStore.getState().upsert('1', { name: 'AA' } as any)
    await useStore.getState().create({ name: 'B' })
    await useStore.getState().remove('1')

    expect(collection.update).toHaveBeenCalledWith('1', { name: 'AA' })
    expect(collection.upsert).toHaveBeenCalledWith('1', { name: 'AA' })
    expect(collection.create).toHaveBeenCalledWith({ name: 'B' }, undefined)
    expect(collection.delete).toHaveBeenCalledWith('1')
    expect(useStore.getState().items).toEqual([])
  })

  it('covers setSearch, toggleForm, update object path, and merge single', async () => {
    const collection = {
      id: 'users',
      search: vi.fn(async (search: string) => ({
        data: () => [{ id: '2', name: `S:${search}`, doc: {} }]
      })),
      update: vi.fn(async () => undefined),
      upsert: vi.fn(async () => undefined),
      create: vi.fn(async () => '3'),
      delete: vi.fn(async () => undefined)
    } as any

    const [useStore] = createFeuerStore<User>(collection)
    await useStore.getState().setSearch('needle')
    expect(useStore.getState().search).toBe('needle')
    expect(collection.search).toHaveBeenCalledWith('needle')

    const current = { id: '2', name: 'Current', doc: {} } as any
    useStore.getState().toggleForm(true, current)
    expect(useStore.getState().isFormVisible).toBe(true)
    expect(useStore.getState().current?.id).toBe('2')
    useStore.getState().toggleForm(false)
    expect(useStore.getState().isFormVisible).toBe(false)

    await useStore.getState().update(current, { name: 'Updated' } as any)
    expect(collection.update).toHaveBeenCalledWith('2', { name: 'Updated' })

    useStore.getState().merge({ id: '3', name: 'Single', doc: {} } as any)
    expect(useStore.getState().items.some(i => i.id === '3')).toBe(true)
  })

  it('calls onError when fetch fails', async () => {
    const error = new Error('fetch failed')
    const onError = vi.fn()
    const collection = {
      id: 'users',
      search: vi.fn(async () => {
        throw error
      }),
      update: vi.fn(),
      upsert: vi.fn(),
      create: vi.fn(),
      delete: vi.fn()
    } as any

    const [useStore] = createFeuerStore<User>(collection, { onError })
    await expect(useStore.getState().fetch()).rejects.toThrow('fetch failed')
    expect(onError).toHaveBeenCalledWith(error, { stage: 'fetch', collectionId: 'users' })
    expect(useStore.getState().isFetching).toBe(false)
  })

  it('keeps typo alias for backward compatibility', () => {
    expect(createFueurStore).toBe(createFeuerStore)
  })

  it('calls onError when init setup fails', async () => {
    const error = new Error('init failed')
    const onError = vi.fn()
    const collection = {
      id: 'users',
      search: vi.fn(),
      update: vi.fn(),
      upsert: vi.fn(),
      create: vi.fn(),
      delete: vi.fn()
    } as any

    const [useStore] = createFeuerStore<User>(collection, {
      onError,
      defaultFetcher: async () => {
        throw error
      }
    })

    await expect(useStore.getState().init()).rejects.toThrow('init failed')
    expect(onError).toHaveBeenCalledWith(error, { stage: 'init', collectionId: 'users' })
    expect(useStore.getState().isFetching).toBe(false)
  })

  it('calls onError when snapshot listener reports error', async () => {
    const onError = vi.fn()
    const error = new Error('snapshot failed')
    const collection = {
      id: 'users',
      search: vi.fn(),
      update: vi.fn(),
      upsert: vi.fn(),
      create: vi.fn(),
      delete: vi.fn()
    } as any

    onSnapshotMock.mockImplementation((_ref, _next, onErr) => {
      onErr?.(error)
      return vi.fn()
    })

    const [useStore] = createFeuerStore<User>(collection, { onError })
    await useStore.getState().init()
    expect(onError).toHaveBeenCalledWith(error, { stage: 'init', collectionId: 'users' })
    expect(useStore.getState().isFetching).toBe(false)
  })
})
