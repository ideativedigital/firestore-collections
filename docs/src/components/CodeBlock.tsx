import { Children, type ReactNode } from 'react'
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter'
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism'

type PreProps = {
  children: ReactNode
}

const getCodeNode = (children: ReactNode) => {
  const child = Children.toArray(children)[0] as
    | {
        props?: {
          className?: string
          children?: ReactNode
        }
      }
    | undefined
  return child
}

export function CodeBlock({ children }: PreProps) {
  const codeNode = getCodeNode(children)
  const className = codeNode?.props?.className ?? ''
  const language = className.replace('language-', '') || 'text'
  const content = String(codeNode?.props?.children ?? '').replace(/\n$/, '')

  return (
    <div className="code-block-wrap">
      <div className="code-block-head">{language}</div>
      <SyntaxHighlighter
        language={language}
        style={oneDark}
        customStyle={{ margin: 0, borderRadius: 0, padding: '1rem' }}
        wrapLongLines
      >
        {content}
      </SyntaxHighlighter>
    </div>
  )
}
