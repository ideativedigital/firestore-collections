import type { ComponentType } from 'react'

export type DocFrontmatter = {
  title: string
  description: string
  category: string
}

export type DocEntry = {
  slug: string
  frontmatter: DocFrontmatter
  Component: ComponentType
}

type DocModule = {
  default: ComponentType
  frontmatter: DocFrontmatter
}

const modules = import.meta.glob<DocModule>('../../content/**/*.mdx', {
  eager: true
})

const ORDER = ['getting-started', 'client-recipes', 'admin-recipes', 'zustand-recipes']

const toSlug = (filePath: string): string => {
  const fileName = filePath.split('/').pop() ?? ''
  return fileName.replace(/\.mdx$/, '')
}

const docs: DocEntry[] = Object.entries(modules)
  .map(([filePath, module]) => ({
    slug: toSlug(filePath),
    frontmatter: module.frontmatter,
    Component: module.default
  }))
  .sort((a, b) => {
    const ai = ORDER.indexOf(a.slug)
    const bi = ORDER.indexOf(b.slug)
    if (ai === -1 && bi === -1) return a.frontmatter.title.localeCompare(b.frontmatter.title)
    if (ai === -1) return 1
    if (bi === -1) return -1
    return ai - bi
  })

export const getAllDocs = (): DocEntry[] => docs

export const getDocBySlug = (slug: string): DocEntry | undefined => docs.find(doc => doc.slug === slug)

export const getDocsByCategory = (): Record<string, DocEntry[]> =>
  docs.reduce<Record<string, DocEntry[]>>((acc, doc) => {
    const category = doc.frontmatter.category
    if (!acc[category]) acc[category] = []
    acc[category].push(doc)
    return acc
  }, {})
