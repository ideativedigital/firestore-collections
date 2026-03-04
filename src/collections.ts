import type { ZodType } from 'zod'

export type CollectionDefinition<T extends Record<string, any>> = {
  name: string
  type: ZodType<T>
}

export const colDef = <T extends Record<string, any>>(
  name: string,
  type: ZodType<T>
): CollectionDefinition<T> => ({
  name,
  type
})

export type CollectionDefinitionFactory = (...args: any[]) => CollectionDefinition<any>
export type CollectionRegistryValue = CollectionDefinition<any> | CollectionDefinitionFactory
export type CollectionRegistry = Record<string, CollectionRegistryValue>
