import type {
  QueryDocumentSnapshot as AdminQueryDocumentSnapshot,
  DocumentData as AdminDocumentData
} from 'firebase-admin/firestore'
import type { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore'

export type FirestoreDocType = 'firestore' | 'admin'

export type FireStoreDocSnapType<
  T extends DocumentData | AdminDocumentData,
  D extends FirestoreDocType = 'firestore'
> = D extends 'firestore'
  ? QueryDocumentSnapshot<T>
  : AdminQueryDocumentSnapshot<T, T>

export type FirestoreDoc<T extends DocumentData, D extends FirestoreDocType = 'firestore'> = T & {
  doc: FireStoreDocSnapType<T, D>
  id: string
}
