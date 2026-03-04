import { MDXProvider } from '@mdx-js/react'
import { Navigate, useParams } from 'react-router-dom'
import { DocsLayout } from '../components/DocsLayout'
import { getDocBySlug } from '../lib/content'
import { mdxComponents } from '../mdx-components'

export function DocPage() {
  const { slug = '' } = useParams()
  const doc = getDocBySlug(slug)
  if (!doc) return <Navigate to="/docs" replace />

  const Component = doc.Component
  return (
    <DocsLayout>
      <h1>{doc.frontmatter.title}</h1>
      <p>{doc.frontmatter.description}</p>
      <MDXProvider components={mdxComponents}>
        <Component />
      </MDXProvider>
    </DocsLayout>
  )
}
