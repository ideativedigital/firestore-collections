export type AnyObject = Record<string, any>

export const mapValues = <T extends Record<string, any>, R>(
  obj: T,
  mapper: (value: T[keyof T], key: keyof T) => R
): { [K in keyof T]: R } => {
  const out: Partial<{ [K in keyof T]: R }> = {}
  for (const key of Object.keys(obj) as Array<keyof T>) {
    out[key] = mapper(obj[key], key)
  }
  return out as { [K in keyof T]: R }
}

export const omit = <T extends AnyObject, K extends keyof T>(obj: T, ...keys: K[]): Omit<T, K> => {
  const clone = { ...obj }
  for (const key of keys) {
    delete clone[key]
  }
  return clone
}

export const mergeById = <T extends { id: string }>(current: T[], incoming: T[]): T[] => {
  const map = new Map(current.map(item => [item.id, item]))
  for (const item of incoming) map.set(item.id, item)
  return [...map.values()]
}

export const isClassInstance = (value: unknown): boolean => {
  if (!value || typeof value !== 'object') return false
  const proto = Object.getPrototypeOf(value)
  return proto && proto !== Object.prototype
}
