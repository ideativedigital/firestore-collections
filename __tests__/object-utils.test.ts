import { describe, expect, it } from 'vitest'
import { isClassInstance, mapValues, mergeById, omit } from '../src/internal/object-utils'

describe('object-utils', () => {
  it('maps object values and preserves keys', () => {
    const input = { a: 1, b: 2 }
    const out = mapValues(input, (value, key) => `${String(key)}:${value * 2}`)
    expect(out).toEqual({ a: 'a:2', b: 'b:4' })
  })

  it('omits requested keys', () => {
    const out = omit({ a: 1, b: 2, c: 3 }, 'b')
    expect(out).toEqual({ a: 1, c: 3 })
  })

  it('merges by id with incoming overwrite semantics', () => {
    const current = [
      { id: '1', value: 'old' },
      { id: '2', value: 'keep' }
    ]
    const incoming = [
      { id: '1', value: 'new' },
      { id: '3', value: 'added' }
    ]

    expect(mergeById(current, incoming)).toEqual([
      { id: '1', value: 'new' },
      { id: '2', value: 'keep' },
      { id: '3', value: 'added' }
    ])
  })

  it('detects class instances but not plain objects', () => {
    class Box {
      constructor(public readonly value: string) {}
    }
    expect(isClassInstance(new Box('x'))).toBe(true)
    expect(isClassInstance({ value: 'x' })).toBe(false)
    expect(isClassInstance(null)).toBe(false)
  })
})
