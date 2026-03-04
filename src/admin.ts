import type { ZodType } from 'zod'
import type { CollectionDefinition, CollectionRegistry } from './collections'
import type { FirestoreDoc } from './firestore-doc'
import { mapValues, type AnyObject, omit } from './internal/object-utils'
import type { Serializer } from './serializer'
import { zodFirestoreConverter } from './client'
import type {
  Firestore as AdminFirestore,
  CollectionReference,
  DocumentData,
  UpdateData,
  WriteResult,
  FieldPath,
  WhereFilterOp,
  QuerySnapshot,
  FirestoreDataConverter
} from 'firebase-admin/firestore'
import { Timestamp } from 'firebase-admin/firestore'

export type ImprovedAdminSnapshot<T extends DocumentData> = QuerySnapshot<FirestoreDoc<T, 'admin'>, T> & {
  data: () => FirestoreDoc<T, 'admin'>[]
}

export const improveAdminQuerySnapshot = <T extends DocumentData>(
  s: QuerySnapshot<FirestoreDoc<T, 'admin'>, T>
): ImprovedAdminSnapshot<T> =>
  Object.assign(s, {
    data: () => s.docs.map(d => d.data())
  })

export type TimestampSerializer = Serializer<Timestamp, Date>

const tsSerializer: TimestampSerializer = {
  isTo: (o: unknown): o is Date => o instanceof Date,
  isFrom: (v: unknown): v is Timestamp => v instanceof Timestamp,
  to: v => Timestamp.fromDate(v),
  from: v => v.toDate()
}

export type AdminCollectionOptions<T extends AnyObject> = {
  converter?: FirestoreDataConverter<FirestoreDoc<T, 'admin'>, T>
}

export type AdminCollection<T extends DocumentData> = CollectionReference<FirestoreDoc<T, 'admin'>, T> & {
  docs: () => Promise<ImprovedAdminSnapshot<T>>
  getOne: (id: string) => Promise<FirestoreDoc<T, 'admin'> | undefined>
  getOrCreate: (id: string, data: T) => Promise<FirestoreDoc<T, 'admin'>>
  exists: (id: string) => Promise<boolean>
  query: (fieldPath: string | FieldPath, opStr: WhereFilterOp, value: any) => Promise<ImprovedAdminSnapshot<T>>
  update: (id: string, data: UpdateData<T>) => Promise<WriteResult>
  create: (data: T, id?: string) => Promise<string>
  delete: (id: string) => Promise<void>
}

export function makeAdminCollection<T extends AnyObject>(
  db: AdminFirestore,
  name: string,
  type: ZodType<T>,
  opts?: AdminCollectionOptions<T>
): AdminCollection<T> {
  const col = db.collection(name).withConverter(
    opts?.converter ?? (zodFirestoreConverter(type, tsSerializer as any) as any)
  ) as CollectionReference<FirestoreDoc<T, 'admin'>, T>

  return Object.assign(col, {
    docs: async () => improveAdminQuerySnapshot(await col.get()),
    getOne: async (id: string) => (await col.doc(id).get()).data(),
    getOrCreate: async (id: string, data: T) => {
      const docRef = col.doc(id)
      const found = await docRef.get()
      if (found.exists) return found.data()!
      await docRef.create(data as any)
      return (await docRef.get()).data()!
    },
    query: async (fieldPath: string | FieldPath, opStr: WhereFilterOp, value: any) =>
      improveAdminQuerySnapshot(await col.where(fieldPath, opStr, value).get()),
    exists: async (id: string) => (await col.doc(id).get()).exists,
    update: async (id: string, data: UpdateData<T>) => col.doc(id).update(data),
    create: async (data: T, id?: string) => {
      if (id) {
        const docRef = col.doc(id)
        if (!(await docRef.get()).exists) await docRef.create(data as any)
        return id
      }
      return (await col.add(data as any)).id
    },
    delete: async (id: string) => {
      await col.doc(id).delete()
    }
  })
}

export type InferAdminCollections<TRegistry extends CollectionRegistry> = {
  [k in keyof TRegistry]: TRegistry[k] extends (...p: infer P) => CollectionDefinition<infer T>
    ? (...p: P) => AdminCollection<T>
    : TRegistry[k] extends CollectionDefinition<infer T>
      ? AdminCollection<T>
      : never
}

export const mkFirestoreAdminCollections = <TRegistry extends CollectionRegistry>(
  db: AdminFirestore,
  registry: TRegistry
): InferAdminCollections<TRegistry> =>
  mapValues(registry, colDef => {
    if (typeof colDef === 'function') {
      const factory = colDef as (...args: any[]) => CollectionDefinition<any>
      return (...args: any[]) => {
        const { name, type } = factory(...args)
        return makeAdminCollection(db, name, type)
      }
    }
    return makeAdminCollection(db, colDef.name, colDef.type)
  }) as InferAdminCollections<TRegistry>
