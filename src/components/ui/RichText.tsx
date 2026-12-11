import { Link } from 'react-router-dom'
import { parseRichText, type InlineToken } from '@/lib/richText'
import { findUserByHandle } from '@/services/users.service'

/**
 * Renders post text: bold, italic, links, lists, hashtags and mentions.
 * Everything is React elements built from parsed data, never HTML.
 */
export default function RichText({ text, className }: { text: string; className?: string }) {
  const blocks = parseRichText(text)
  if (blocks.length === 0) return null

  return (
    <div className={className}>
      {blocks.map((block, blockIndex) => {
        if (block.type === 'list') {
          return (
            <ul key={blockIndex} className="my-1 list-disc space-y-1 ps-6">
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex}>{item.map((token, index) => renderToken(token, index))}</li>
              ))}
            </ul>
          )
        }
        return <p key={blockIndex}>{block.tokens.map((token, index) => renderToken(token, index))}</p>
      })}
    </div>
  )
}

function renderToken(token: InlineToken, index: number) {
  switch (token.type) {
    case 'strong':
      return <strong key={index} className="font-extrabold">{token.value}</strong>
    case 'em':
      return <em key={index} className="italic">{token.value}</em>
    case 'link':
      return (
        <a
          key={index}
          href={token.href}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="font-bold text-primary underline decoration-primary/40 hover:decoration-primary"
        >
          {token.value}
        </a>
      )
    case 'hashtag':
      return (
        <Link key={index} to={`/tag/${encodeURIComponent(token.tag)}`} className="font-bold text-primary hover:underline">
          {token.value}
        </Link>
      )
    case 'mention': {
      const person = findUserByHandle(token.handle)
      return person
        ? <Link key={index} to={`/profile/${person.id}`} className="font-bold text-primary hover:underline">{token.value}</Link>
        : <span key={index} className="font-bold text-muted">{token.value}</span>
    }
    default:
      return <span key={index}>{token.value}</span>
  }
}
