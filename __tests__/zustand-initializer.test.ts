import { describe, expect, it, vi } from 'vitest'

const effectCleanups: Array<() => void> = []

vi.mock('react', () => ({
  Fragment: 'fragment',
  createElement: vi.fn(() => null),
  useEffect: (cb: () => void | (() => void)) => {
    const cleanup = cb()
    if (typeof cleanup === 'function') effectCleanups.push(cleanup)
  }
}))

const firestoreMocks = vi.hoisted(() => ({
  getDocs: vi.fn(),
  onSnapshot: vi.fn()
}))

vi.mock('firebase/firestore', () => ({
  getDocs: firestoreMocks.getDocs,
  onSnapshot: firestoreMocks.onSnapshot
}))

vi.mock('zustand/traditional', () => ({
  createWithEqualityFn: (initializer: (set: any, get: any) => any) => {
    let state: any
    const set = (patch: any) => {
      const next = typeof patch === 'function' ? patch(state) : patch
      state = { ...state, ...next }
    }
    const get = () => state
    state = initializer(set, get)

    const store = ((selector: (s: any) => any) => selector(state)) as any
    store.getState = () => state
    return store
  }
}))

import { createFeuerStore } from '../src/zustand'

describe('zustand initializer lifecycle', () => {
  it('runs effect setup and cleanup unsubscribe path', async () => {
    const unsubscribe = vi.fn()
    firestoreMocks.onSnapshot.mockImplementation((_ref, _cb) => unsubscribe)
    firestoreMocks.getDocs.mockResolvedValue({ docs: [] })

    const collection = {
      id: 'users',
      search: vi.fn(async () => ({ data: () => [] }))
    } as any

    const [, WithStore, Initializer] = createFeuerStore(collection, {
      defaultFetcher: async () => ({ ref: true } as any)
    })

    // Trigger both component constructors to exercise createElement wiring and effect registration.
    WithStore({ children: null })
    Initializer()

    await new Promise(resolve => setTimeout(resolve, 0))

    for (const cleanup of effectCleanups) cleanup()
    expect(unsubscribe).toHaveBeenCalled()
  })
})
