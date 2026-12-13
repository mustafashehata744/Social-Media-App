import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Flag, Plus, Users } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { useToast } from '@/context/ToastContext'
import { useDataVersion } from '@/hooks/useDataVersion'
import { createPage, listPages, setPageFollow } from '@/services/community.service'

export default function PagesPage() {
  const { user } = useAuth()
  const { t } = useLanguage()
  const { toast } = useToast()
  useDataVersion()
  const [name, setName] = useState('')
  const [category, setCategory] = useState('')
  const [description, setDescription] = useState('')
  const [creating, setCreating] = useState(false)

  if (!user) return null
  const pages = listPages()

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!user || creating) return
    setCreating(true)
    try {
      const page = createPage(user.id, name, description, category)
      setName('')
      setCategory('')
      setDescription('')
      toast(t(`تم إنشاء صفحة ${page.name}`, `${page.name} page was created`))
    } catch (error) {
      toast((error as Error).message, 'error')
    } finally {
      setCreating(false)
    }
  }

  function toggle(pageId: string, following: boolean) {
    if (!user) return
    try {
      setPageFollow(pageId, user.id, following)
      toast(following ? t('تابعت الصفحة', 'You follow the page') : t('ألغيت المتابعة', 'You unfollowed the page'))
    } catch (error) {
      toast((error as Error).message, 'error')
    }
  }

  return (
    <div className="space-y-4">
      <header className="card p-5">
        <h1 className="text-xl font-extrabold text-ink">{t('الصفحات', 'Pages')}</h1>
        <p className="mt-1 text-sm text-muted">{t('صفحة بسيطة باسم ووصف ومنشورات، ومتابعين.', 'A simple page with a name, description, posts and followers.')}</p>
      </header>

      <form onSubmit={submit} className="card space-y-2 p-5">
        <h2 className="text-sm font-extrabold text-ink">{t('اعمل صفحة جديدة', 'Create a page')}</h2>
        <input value={name} onChange={(event) => setName(event.target.value)} placeholder={t('اسم الصفحة', 'Page name')} className="input py-2.5" aria-label={t('اسم الصفحة', 'Page name')} />
        <input value={category} onChange={(event) => setCategory(event.target.value)} placeholder={t('التصنيف', 'Category')} className="input py-2.5" aria-label={t('تصنيف الصفحة', 'Page category')} />
        <textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={2} placeholder={t('عن إيه الصفحة؟', 'What is the page about?')} className="input resize-none py-2.5" aria-label={t('وصف الصفحة', 'Page description')} />
        <button type="submit" className="btn-primary" disabled={creating || name.trim().length < 2}>
          <Plus size={16} /> {t('إنشاء', 'Create')}
        </button>
      </form>

      <div className="space-y-3">
        {pages.map((page) => {
          const following = page.followerIds.includes(user.id)
          return (
            <article key={page.id} className="card p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <Link to={`/pages/${page.id}`} className="block truncate text-base font-extrabold text-ink hover:text-primary">{page.name}</Link>
                  <p className="mt-0.5 text-[11px] font-bold text-primary">{page.category}</p>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted">{page.description}</p>
                  <p className="mt-2 flex items-center gap-1.5 text-[11px] font-bold text-muted">
                    <Users size={13} /> {t(`${page.followerIds.length} متابع`, `${page.followerIds.length} followers`)}
                  </p>
                </div>
                <button onClick={() => toggle(page.id, !following)} className={following ? 'btn-ghost shrink-0' : 'btn-primary shrink-0'}>
                  {following ? t('إلغاء المتابعة', 'Unfollow') : t('متابعة', 'Follow')}
                </button>
              </div>
            </article>
          )
        })}
        {pages.length === 0 && (
          <p className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-line py-10 text-xs text-muted">
            <Flag size={15} /> {t('مفيش صفحات لسه', 'No pages yet')}
          </p>
        )}
      </div>
    </div>
  )
}
