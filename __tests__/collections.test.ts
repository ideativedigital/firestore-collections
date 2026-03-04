import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { colDef } from '../src/collections'

describe('collections', () => {
  it('creates a collection definition with name and zod type', () => {
    const schema = z.object({ email: z.string().email() })
    const def = colDef('users', schema)
    expect(def.name).toBe('users')
    expect(def.type).toBe(schema)
  })
})
