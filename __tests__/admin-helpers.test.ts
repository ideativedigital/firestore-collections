import { describe, expect, it } from 'vitest'
import { improveAdminQuerySnapshot } from '../src/admin'

describe('admin helpers', () => {
  it('adds a data() helper that maps over docs', () => {
    const snapshot = {
      docs: [{ data: () => ({ id: '1' }) }, { data: () => ({ id: '2' }) }]
    }
    const improved = improveAdminQuerySnapshot(snapshot as any)
    expect(improved.data()).toEqual([{ id: '1' }, { id: '2' }])
  })
})
