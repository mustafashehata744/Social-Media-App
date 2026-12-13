import { Link } from 'react-router-dom'
import { useLanguage } from '@/context/LanguageContext'
import type { ServerPost } from '@/services/server'

export default function ServerPostList({ posts, showAuthor = true }: { posts: ServerPost[] | null; showAuthor?: boolean }) {
  const { t, language } = useLanguage()
  if (!posts) return <p role="status" className="text-sm text-muted">{t('جارٍ تحميل المنشورات…', 'Loading posts…')}</p>
  if (posts.length === 0) return <p className="text-sm text-muted">{t('لسه مفيش منشورات هنا.', 'No posts here yet.')}</p>
  return (
    <div className="space-y-3">
      {posts.map((post) => (
        <article key={post.id} className="card space-y-2 p-4">
          {showAuthor && (
            <Link to={`/profile/${post.author_id}`} className="link break-all font-bold">{post.author_name || t('عضو', 'Member')}</Link>
          )}
          <p className="text-xs text-muted">
            <time dateTime={post.created_at}>{new Date(post.created_at).toLocaleString(language, { dateStyle: 'short', timeStyle: 'short' })}</time>
            {' · '}
            {post.audience === 'self' ? t('أنا بس', 'Only me') : t('الأصدقاء', 'Friends')}
          </p>
          <p dir="auto" className="whitespace-pre-wrap break-words text-ink">{post.body}</p>
        </article>
      ))}
    </div>
  )
}
