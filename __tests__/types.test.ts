import { describe, expectTypeOf, it } from 'vitest'
import { z } from 'zod'
import { colDef } from '../src/collections'
import type { AdminCollection, InferAdminCollections } from '../src/admin'
import type { FirestoreCollection, InferFrontCollections } from '../src/client'
import type { FirestoreDoc } from '../src/firestore-doc'

const registry = {
  users: colDef(
    'users',
    z.object({
      email: z.string().email()
    })
  ),
  drivers: (companyId: string) =>
    colDef(
      `companies/${companyId}/drivers`,
      z.object({
        email: z.string().email()
      })
    )
}

type User = { email: string }

describe('public API type contracts', () => {
  it('infers front collection registry types', () => {
    type Front = InferFrontCollections<typeof registry>
    expectTypeOf<Front['users']>().toEqualTypeOf<FirestoreCollection<User>>()
    expectTypeOf<Front['drivers']>().parameters.toEqualTypeOf<[string]>()
    expectTypeOf<ReturnType<Front['drivers']>>().toEqualTypeOf<FirestoreCollection<User>>()
  })

  it('infers admin collection registry types', () => {
    type Admin = InferAdminCollections<typeof registry>
    expectTypeOf<Admin['users']>().toEqualTypeOf<AdminCollection<User>>()
    expectTypeOf<Admin['drivers']>().parameters.toEqualTypeOf<[string]>()
    expectTypeOf<ReturnType<Admin['drivers']>>().toEqualTypeOf<AdminCollection<User>>()
  })

  it('preserves firestore doc helper type shape', () => {
    expectTypeOf<FirestoreDoc<User>>().toMatchTypeOf<User & { id: string; doc: unknown }>()
  })
})
