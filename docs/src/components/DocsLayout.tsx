import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { getDocsByCategory } from '../lib/content'

type DocsLayoutProps = {
  children: ReactNode
}

export function DocsLayout({ children }: DocsLayoutProps) {
  const categories = getDocsByCategory()

  return (
    <div className="layout">
      <aside className="sidebar">
        <h1>@ideative/firestore-collections</h1>
        <p>Guides, recipes, and API usage notes.</p>
        <ul>
          <li>
            <Link to="/docs">All docs</Link>
          </li>
        </ul>
        {Object.entries(categories).map(([category, entries]) => (
          <div key={category}>
            <h4>{category}</h4>
            <ul>
              {entries.map(entry => (
                <li key={entry.slug}>
                  <Link to={`/docs/${entry.slug}`}>{entry.frontmatter.title}</Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </aside>
      <main className="content">{children}</main>
    </div>
  )
}
