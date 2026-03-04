import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { convertObjectFromTimestamps, convertObjectToTimestamps, zodFirestoreConverter } from '../src/client'
import type { TimestampSerializer } from '../src/client'

const numberDateSerializer: TimestampSerializer<'firestore'> = {
  isTo: (v: unknown): v is Date => v instanceof Date,
  isFrom: (v: unknown): v is any => typeof v === 'number',
  to: (v: Date) => v.getTime() as any,
  from: (v: any) => new Date(v as number)
}

describe('client timestamp conversion helpers', () => {
  it('converts nested date fields to serialized values', () => {
    class CustomType {
      constructor(public readonly label: string) {}
    }
    const now = new Date('2025-01-01T00:00:00.000Z')
    const custom = new CustomType('preserve')
    const sentinel = { _methodName: 'serverTimestamp', vc: [now] }

    const converted = convertObjectToTimestamps(
      {
        now,
        list: [now],
        nested: { at: now },
        custom,
        sentinel
      },
      numberDateSerializer
    )

    expect(converted.now).toBe(now.getTime())
    expect(converted.list[0]).toBe(now.getTime())
    expect((converted.nested as any).at).toBe(now.getTime())
    expect(converted.custom).toBe(custom)
    expect((converted.sentinel as any).vc[0]).toBe(now.getTime())
  })

  it('converts serialized values back from nested objects', () => {
    const ts = Date.parse('2026-01-01T10:00:00.000Z')
    const converted = convertObjectFromTimestamps(
      {
        at: ts,
        nested: { at: ts },
        list: [ts]
      },
      numberDateSerializer
    )

    expect(converted.at).toBeInstanceOf(Date)
    expect((converted.nested as any).at).toBeInstanceOf(Date)
    expect(converted.list[0]).toBeInstanceOf(Date)
  })

  it('zod converter strips doc and validates parsed payload', () => {
    const schema = z.object({
      title: z.string(),
      createdAt: z.date()
    })
    const converter = zodFirestoreConverter(schema, numberDateSerializer as any)

    const snapshot = {
      id: 'doc-1',
      data: () => ({
        title: 'example',
        createdAt: Date.parse('2025-03-04T10:20:30.000Z')
      })
    }

    const parsed = converter.fromFirestore(snapshot as any)
    expect(parsed.id).toBe('doc-1')
    expect(parsed.title).toBe('example')
    expect(parsed.createdAt).toBeInstanceOf(Date)
    expect(parsed.doc).toBe(snapshot)

    const toDb = converter.toFirestore({
      title: 'saved',
      createdAt: new Date('2025-03-04T10:20:30.000Z'),
      id: 'doc-2',
      doc: snapshot as any
    })
    expect((toDb as any).doc).toBeUndefined()
    expect((toDb as any).id).toBe('doc-2')
    expect((toDb as any).createdAt).toBe(Date.parse('2025-03-04T10:20:30.000Z'))
  })
})
