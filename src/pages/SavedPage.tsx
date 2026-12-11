import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Bookmark, Check, FolderPlus, Pencil, Plus, Trash2, X } from 'lucide-react'
import PostCard from '@/components/posts/PostCard'
import EmptyState from '@/components/ui/EmptyState'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { useToast } from '@/context/ToastContext'
import { useDataVersion } from '@/hooks/useDataVersion'
import { cn } from '@/lib/utils'
import {
  createCollection, deleteCollection, getCollectionPosts, listCollections, renameCollection,
} from '@/services/collections.service'
import { getBookmarkedPosts } from '@/services/posts.service'

export default function SavedPage() {
  const { user } = useAuth()
  const { t } = useLanguage()
  const { toast } = useToast()
  useDataVersion()
  const [activeId, setActiveId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')

  if (!user) return null
  const userId = user.id

  const collections = listCollections(userId)
  const active = collections.find((collection) => collection.id === activeId) ?? null
  const posts = active ? getCollectionPosts(active) : getBookmarkedPosts(userId)

  async function create() {
    try {
      const collection = await createCollection(userId, name)
      setName('')
      setCreating(false)
      setActiveId(collection.id)
      toast(t('تم إنشاء المجموعة', 'Collection created'))
    } catch (error) {
      toast((error as Error).message, 'error')
    }
  }

  async function rename(id: string) {
    try {
      await renameCollection(userId, id, renameValue)
      setRenamingId(null)
      setRenameValue('')
      toast(t('تم تعديل اسم المجموعة', 'Collection renamed'))
    } catch (error) {
      toast((error as Error).message, 'error')
    }
  }

  async function remove(id: string) {
    await deleteCollection(userId, id)
    if (activeId === id) setActiveId(null)
    toast(t('تم حذف المجموعة. المنشورات نفسها لسه محفوظة.', 'Collection deleted. The posts themselves are still saved.'), 'info')
  }

  return (
    <div className="space-y-4">
      <div className="px-1">
        <h1 className="text-xl font-extrabold text-ink sm:text-2xl">{t('المنشورات المحفوظة', 'Saved posts')}</h1>
        <p className="text-xs text-muted">
          {active
            ? t(`${posts.length} منشور في «${active.name}»`, `${posts.length} post${posts.length === 1 ? '' : 's'} in “${active.name}”`)
            : t('كل اللي حفظته، ومجموعات ترتبه زي ما تحب', 'Everything you saved, organised in collections you name')}
        </p>
      </div>

      <div className="card flex flex-wrap items-center gap-2 p-3">
        <button
          onClick={() => setActiveId(null)}
          className={cn('rounded-full px-3 py-1.5 text-xs font-bold transition', activeId === null ? 'bg-primary text-white' : 'bg-surface-2 text-muted hover:text-ink')}
        >
          {t('كل المحفوظات', 'All saved')}
        </button>
        {collections.map((collection) => (
          <span key={collection.id} className={cn('flex items-center gap-1 rounded-full px-1 py-1', activeId === collection.id ? 'bg-primary text-white' : 'bg-surface-2 text-muted')}>
            {renamingId === collection.id ? (
              <span className="flex items-center gap-1">
                <input
                  value={renameValue}
                  onChange={(event) => setRenameValue(event.target.value)}
                  className="w-28 rounded-md bg-surface px-2 py-1 text-[11px] text-ink outline-none"
                  aria-label={t('اسم المجموعة', 'Collection name')}
                  autoFocus
                />
                <button onClick={() => void rename(collection.id)} aria-label={t('حفظ الاسم', 'Save name')}><Check size={14} /></button>
                <button onClick={() => setRenamingId(null)} aria-label={t('إلغاء', 'Cancel')}><X size={14} /></button>
              </span>
            ) : (
              <>
                <button onClick={() => setActiveId(collection.id)} className="px-2 py-0.5 text-xs font-bold">
                  {collection.name} <span className="opacity-70">{collection.postIds.length}</span>
                </button>
                <button
                  onClick={() => { setRenamingId(collection.id); setRenameValue(collection.name) }}
                  aria-label={t('تعديل اسم المجموعة', 'Rename collection')}
                  className="opacity-70 hover:opacity-100"
                >
                  <Pencil size={12} />
                </button>
                <button onClick={() => void remove(collection.id)} aria-label={t('حذف المجموعة', 'Delete collection')} className="opacity-70 hover:opacity-100">
                  <Trash2 size={12} />
                </button>
              </>
            )}
          </span>
        ))}
        {creating ? (
          <span className="flex items-center gap-1">
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t('اسم المجموعة', 'Collection name')}
              className="input w-36 py-1 text-xs"
              aria-label={t('اسم مجموعة جديدة', 'New collection name')}
              onKeyDown={(event) => { if (event.key === 'Enter') void create() }}
              autoFocus
            />
            <button onClick={() => void create()} className="btn-primary !px-2 !py-1 !text-[11px]">{t('إنشاء', 'Create')}</button>
            <button onClick={() => setCreating(false)} className="btn-ghost !px-2 !py-1 !text-[11px]">{t('إلغاء', 'Cancel')}</button>
          </span>
        ) : (
          <button onClick={() => setCreating(true)} className="flex items-center gap-1 rounded-full border border-dashed border-line px-3 py-1.5 text-xs font-bold text-muted transition hover:border-primary hover:text-primary">
            <Plus size={13} /> {t('مجموعة جديدة', 'New collection')}
          </button>
        )}
      </div>

      {posts.length === 0 ? (
        <EmptyState
          icon={active ? FolderPlus : Bookmark}
          title={active ? t('المجموعة فاضية', 'This collection is empty') : t('لا توجد منشورات محفوظة', 'No saved posts')}
          description={active
            ? t('من منيو أي منشور اختار «حفظ في مجموعة» وضيفه هنا.', 'From any post menu choose “Save to collection” to add it here.')
            : t('اضغط على زر الحفظ في أي منشور ليظهر هنا.', 'Tap the save button on any post and it will appear here.')}
          action={<Link to="/feed" className="btn-primary">{t('تصفح الخلاصة', 'Browse feed')}</Link>}
        />
      ) : (
        <div className="space-y-4">
          {posts.map((post) => (
            <PostCard key={post.id} post={post} onChange={() => {}} />
          ))}
        </div>
      )}
    </div>
  )
}
