import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  FieldValue,
  Firestore,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  Query,
  QueryCompositeFilterConstraint,
  QueryConstraint,
  QuerySnapshot,
  setDoc,
  Timestamp,
  updateDoc,
  type CollectionReference,
  type DocumentData,
  type FirestoreDataConverter,
  type QueryNonFilterConstraint,
  type UpdateData,
  type WithFieldValue
} from 'firebase/firestore'
import type { ZodType } from 'zod'
import type { CollectionDefinition, CollectionRegistry } from './collections'
import type { FirestoreDoc, FirestoreDocType } from './firestore-doc'
import { mapValues, omit, type AnyObject, isClassInstance } from './internal/object-utils'
import type { Serializer } from './serializer'

export type FirestoreTimestamp<D extends FirestoreDocType> = D extends 'firestore'
  ? Timestamp
  : never

export type TimestampSerializer<D extends FirestoreDocType> = Serializer<
  FirestoreTimestamp<D>,
  Date
>

export type ImprovedSnapshot<T extends DocumentData> = QuerySnapshot<FirestoreDoc<T>, T> & {
  data: () => FirestoreDoc<T>[]
}

export const improveQuerySnapshot = <T extends DocumentData>(
  s: QuerySnapshot<FirestoreDoc<T>, T>
): ImprovedSnapshot<T> =>
  Object.assign(s, {
    data: () => s.docs.map(d => d.data())
  })

export const convertObjectFromTimestamps = <T extends AnyObject>(
  obj: T,
  tsSerializer: TimestampSerializer<'firestore'>
): T => {
  const loop = (v: any): any => {
    if (!v) return v
    if (tsSerializer.isFrom(v)) return tsSerializer.from(v)
    if (Array.isArray(v)) return v.map(loop)
    if (typeof v === 'object') return mapValues(v, val => loop(val))
    return v
  }
  return mapValues(obj, v => loop(v))
}

export const convertObjectToTimestamps = <T extends AnyObject>(
  obj: T,
  tsSerializer: TimestampSerializer<'firestore'>
): T => {
  const loop = (v: any): any => {
    if (!v) return v
    if (tsSerializer.isTo(v)) return tsSerializer.to(v)
    if (Array.isArray(v)) return v.map(loop)
    if (isClassInstance(v) || v instanceof FieldValue || (typeof v === 'object' && '_methodName' in v)) {
      if (typeof v === 'object' && 'vc' in v) {
        ;(v as any).vc = (v as any).vc.map((x: any) => loop(x))
      }
      return v
    }
    if (typeof v === 'object') return mapValues(v, val => loop(val))
    return v
  }
  return mapValues(obj, v => loop(v))
}

export const zodFirestoreConverter = <T extends AnyObject>(
  typ: ZodType<T>,
  timestampSerializer: TimestampSerializer<'firestore'>
): FirestoreDataConverter<FirestoreDoc<T>, T> => ({
  toFirestore: (doc: FirestoreDoc<T>) => {
    const obj = omit(doc, 'doc') as unknown as T
    return convertObjectToTimestamps(obj, timestampSerializer)
  },
  fromFirestore: snapshot => {
    const data = snapshot.data()
    const obj = convertObjectFromTimestamps(data, timestampSerializer)
    const parsed = typ.parse(obj)
    return { ...parsed, doc: snapshot, id: snapshot.id } as FirestoreDoc<T>
  }
})

export type FirestoreSearcher = (search: string) => QueryCompositeFilterConstraint[]
export type CollectionOptions<T extends AnyObject> = {
  search?: FirestoreSearcher
  converter?: FirestoreDataConverter<FirestoreDoc<T>, T>
}

export type FirestoreCollection<T extends DocumentData> = CollectionReference<FirestoreDoc<T>, T> & {
  zodType: ZodType<T>
  colPath: string
  docs: (limit?: number) => Promise<ImprovedSnapshot<T>>
  get: (id: string) => Promise<FirestoreDoc<T> | undefined>
  exists: (id: string) => Promise<boolean>
  query: (
    compositeFilter: QueryCompositeFilterConstraint | QueryConstraint | QueryNonFilterConstraint,
    ...queryConstraints: QueryNonFilterConstraint[]
  ) => Promise<ImprovedSnapshot<T>>
  count: (
    compositeFilter?: QueryCompositeFilterConstraint,
    ...queryConstraints: QueryNonFilterConstraint[]
  ) => Promise<number>
  search: (search: string) => Promise<ImprovedSnapshot<T>>
  update: (id: string, data: UpdateData<T>) => Promise<() => Promise<FirestoreDoc<T>>>
  upsert: (id: string, data: WithFieldValue<T>) => Promise<() => Promise<FirestoreDoc<T>>>
  create: (data: T, id?: string) => Promise<string>
  delete: (id: string) => Promise<void>
  onSnapshot: (callback: (snapshot: ImprovedSnapshot<T>) => void) => () => void
  onDocSnapshot: (id: string, callback: (snapshot: FirestoreDoc<T>) => void) => () => void
  onQuerySnapshot: (
    queryBuilder: (col: CollectionReference<FirestoreDoc<T>, T>) => Query<FirestoreDoc<T>, T>,
    callback: (snapshot: ImprovedSnapshot<T>) => void
  ) => () => void
}

const tsSerializer: TimestampSerializer<'firestore'> = {
  isTo: (v: unknown): v is Date => v instanceof Date,
  isFrom: (v: unknown): v is Timestamp => v instanceof Timestamp,
  to: v => Timestamp.fromDate(v),
  from: v => v.toDate()
}

export function makeFeuerCollection<T extends AnyObject>(
  db: Firestore,
  name: string,
  type: ZodType<T>,
  opts?: CollectionOptions<T>
): FirestoreCollection<T> {
  const col = collection(db, name).withConverter(opts?.converter ?? zodFirestoreConverter(type, tsSerializer))
  return Object.assign(col, {
    zodType: type,
    colPath: name,
    docs: async (l?: number) => improveQuerySnapshot(await getDocs(query(col, limit(l || 100)))),
    get: async (id: string) => (await getDoc(doc(col, id))).data(),
    query: async (compositeFilter: any, ...queryConstraints: QueryNonFilterConstraint[]) =>
      improveQuerySnapshot(await getDocs(query(col, compositeFilter, ...queryConstraints))),
    count: async (compositeFilter?: QueryCompositeFilterConstraint, ...queryConstraints: QueryNonFilterConstraint[]) =>
      (await getCountFromServer(compositeFilter ? query(col, compositeFilter, ...queryConstraints) : query(col))).data().count,
    exists: async (id: string) => (await getDoc(doc(db, name, id))).exists(),
    search: async (search: string) => {
      if (!search) return improveQuerySnapshot(await getDocs(col))
      return improveQuerySnapshot(await getDocs(query(col, ...((opts?.search?.(search) ?? []) as unknown as QueryConstraint[]))))
    },
    update: async (id: string, data: UpdateData<T>) => {
      const docRef = doc(col, id)
      await updateDoc(docRef, convertObjectToTimestamps(data, tsSerializer))
      return async () => (await getDoc(docRef)).data()!
    },
    upsert: async (id: string, data: WithFieldValue<T>) => {
      const docRef = doc(col, id)
      await setDoc(docRef, data, { merge: true })
      return async () => (await getDoc(docRef)).data()!
    },
    create: async (_data: T, id?: string) => {
      const data = type.parse(_data)
      if (!id) return (await addDoc(col, data)).id
      await setDoc(doc(col, id), data)
      return id
    },
    delete: async (id: string) => {
      await deleteDoc(doc(col, id))
    },
    onSnapshot: (callback: (snapshot: ImprovedSnapshot<any>) => void) =>
      onSnapshot(col, snap => callback(improveQuerySnapshot(snap))),
    onDocSnapshot: (id: string, callback: (snapshot: FirestoreDoc<any>) => void) =>
      onSnapshot(doc(col, id), snap => callback(snap.data() as FirestoreDoc<any>)),
    onQuerySnapshot: (
      queryBuilder: (col: CollectionReference<FirestoreDoc<T>, T>) => Query<FirestoreDoc<T>, T>,
      callback: (snapshot: ImprovedSnapshot<any>) => void
    ) => onSnapshot(queryBuilder(col), snap => callback(improveQuerySnapshot(snap)))
  })
}

export type InferFrontCollections<TRegistry extends CollectionRegistry> = {
  [k in keyof TRegistry]: TRegistry[k] extends (...p: infer P) => CollectionDefinition<infer T>
    ? (...p: P) => FirestoreCollection<T>
    : TRegistry[k] extends CollectionDefinition<infer T>
      ? FirestoreCollection<T>
      : never
}

export const mkFirestoreFrontCollections = <TRegistry extends CollectionRegistry>(
  db: Firestore,
  registry: TRegistry
): InferFrontCollections<TRegistry> =>
  mapValues(registry, colDef => {
    if (typeof colDef === 'function') {
      const factory = colDef as (...args: any[]) => CollectionDefinition<any>
      return (...args: any[]) => {
        const { name, type } = factory(...args)
        return makeFeuerCollection(db, name, type)
      }
    }
    return makeFeuerCollection(db, colDef.name, colDef.type)
  }) as InferFrontCollections<TRegistry>
