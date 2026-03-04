import { Link, Navigate } from 'react-router-dom'
import { DocsLayout } from '../components/DocsLayout'
import { getAllDocs } from '../lib/content'

export function HomePage() {
  const docs = getAllDocs()
  if (docs.length === 0) return <Navigate to="/" replace />

  return (
    <DocsLayout>
      <h1>Documentation</h1>
      <p>Browse the guides below.</p>
      <ul>
        {docs.map(doc => (
          <li key={doc.slug}>
            <Link to={`/docs/${doc.slug}`}>{doc.frontmatter.title}</Link>
            <div>{doc.frontmatter.description}</div>
          </li>
        ))}
      </ul>
    </DocsLayout>
  )
}
