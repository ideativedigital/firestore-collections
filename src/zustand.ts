import { Fragment, createElement, useEffect, type PropsWithChildren } from 'react'
import { createWithEqualityFn } from 'zustand/traditional'
import { getDocs, onSnapshot, type Query, type UpdateData, type WithFieldValue } from 'firebase/firestore'
import type { AnyObject } from './internal/object-utils'
import { mergeById } from './internal/object-utils'
import { improveQuerySnapshot, type FirestoreCollection } from './client'
import type { FirestoreDoc } from './firestore-doc'

export type BaseFeuerStore<T extends AnyObject> = {
  items: FirestoreDoc<T>[]
  search: string
  isFetching: boolean
  isInitialized: boolean
  current?: FirestoreDoc<T>
  isFormVisible: boolean
  init: () => Promise<() => void>
  fetch: (search?: string) => Promise<void>
  setSearch: (search: string) => Promise<void>
  toggleForm: (isFormVisible: boolean, item?: FirestoreDoc<T>) => void
  update: (item: FirestoreDoc<T> | string, edit: UpdateData<T>) => Promise<void>
  upsert: (id: string, edit: WithFieldValue<T>) => Promise<void>
  create: (item: T, id?: string) => Promise<void>
  merge: (items: FirestoreDoc<T>[] | FirestoreDoc<T>) => void
  remove: (id: string) => Promise<void>
}

export type FeuerStore<T extends AnyObject, S extends AnyObject> = Omit<BaseFeuerStore<T>, keyof S> & S

export type FeuerStoreOptions<T extends AnyObject, S extends AnyObject = {}> = {
  additional?: (set: any, get: any) => S
  defaultFetcher?: (
    col: FirestoreCollection<T>,
    search?: string
  ) => Promise<Query<FirestoreDoc<T>, T>>
  onError?: (error: unknown, context: { stage: 'fetch' | 'init'; collectionId: string }) => void
}

export const createFeuerStore = <T extends AnyObject, S extends AnyObject = {}>(
  collection: FirestoreCollection<T>,
  opts?: FeuerStoreOptions<T, S>
) => {
  let resolve: (value: unknown) => void = () => {}
  const initialized = new Promise(res => {
    resolve = res
  })

  const useStore = createWithEqualityFn<FeuerStore<T, S>>((set: any, get: any) => ({
    items: [],
    search: '',
    isFormVisible: false,
    isFetching: false,
    isInitialized: false,
    init: async () => {
      try {
        set({ isFetching: true } as any)
        const ref = opts?.defaultFetcher ? await opts.defaultFetcher(collection) : collection
        let isFirstSnapshot = true
        return onSnapshot(
          ref,
          snap => {
            const data = improveQuerySnapshot(snap).data()
            if (isFirstSnapshot) {
              isFirstSnapshot = false
              set({ isFetching: false, isInitialized: true } as any)
              resolve(true)
            }
            set((s: any) => ({ items: mergeById(s.items, data) }))
          },
          error => {
            set({ isFetching: false } as any)
            opts?.onError?.(error, { stage: 'init', collectionId: collection.id })
          }
        )
      } catch (error) {
        set({ isFetching: false } as any)
        opts?.onError?.(error, { stage: 'init', collectionId: collection.id })
        throw error
      }
    },
    fetch: async () => {
      try {
        set({ isFetching: true } as any)
        const search = get().search
        const items = await (opts?.defaultFetcher
          ? improveQuerySnapshot(await getDocs(await opts.defaultFetcher(collection, search)))
          : collection.search(search))
        set({
          items: items.data(),
          isFetching: false,
          isInitialized: true
        } as any)
        resolve(true)
      } catch (error) {
        set({ isFetching: false } as any)
        opts?.onError?.(error, { stage: 'fetch', collectionId: collection.id })
        throw error
      }
    },
    setSearch: async (search: string) => {
      set({ search } as any)
      await get().fetch()
    },
    toggleForm: (isFormVisible: boolean, current?: FirestoreDoc<T>) => {
      set({ current, isFormVisible } as any)
    },
    update: async (current: FirestoreDoc<T> | string, edit: UpdateData<T>) => {
      await collection.update(typeof current === 'string' ? current : current.id, edit)
    },
    upsert: async (id: string, edit: WithFieldValue<T>) => {
      await collection.upsert(id, edit)
    },
    create: async (item: T, id?: string) => {
      await collection.create(item, id)
    },
    remove: async (id: string) => {
      await collection.delete(id)
      set((s: any) => ({ items: s.items.filter((item: FirestoreDoc<T>) => item.id !== id) }))
    },
    merge: (items: FirestoreDoc<T>[] | FirestoreDoc<T>) => {
      const incoming = Array.isArray(items) ? items : [items]
      set((s: any) => ({ items: mergeById(s.items, incoming) }))
    },
    ...(opts?.additional?.(set as any, get as any) ?? ({} as S))
  }))

  const Initializer = () => {
    const init = useStore((s: any) => s.init)
    useEffect(() => {
      let unsubscribe: (() => void) | undefined
      init().then((u: () => void) => {
        unsubscribe = u
      })
      return () => unsubscribe?.()
    }, [init])
    return null
  }

  const WithStore = ({ children }: PropsWithChildren) =>
    createElement(Fragment, null, children, createElement(Initializer))

  return [useStore, WithStore, Initializer, initialized] as const
}

export const createFueurStore = createFeuerStore
