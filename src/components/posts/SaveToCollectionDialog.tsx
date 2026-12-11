import { useState } from 'react'
import { Check, FolderPlus, Plus } from 'lucide-react'
import Modal from '@/components/ui/Modal'
import { useLanguage } from '@/context/LanguageContext'
import { useToast } from '@/context/ToastContext'
import { useDataVersion } from '@/hooks/useDataVersion'
import {
  addPostToCollection, createCollection, listCollections, removePostFromCollection,
} from '@/services/collections.service'

interface Props {
  open: boolean
  onClose: () => void
  userId: string
  postId: string
}

/** Pick (or create) the collections a post belongs to. */
export default function SaveToCollectionDialog({ open, onClose, userId, postId }: Props) {
  const { t } = useLanguage()
  const { toast } = useToast()
  useDataVersion()
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)

  const collections = listCollections(userId)

  async function toggle(collectionId: string, included: boolean) {
    try {
      if (included) await removePostFromCollection(userId, collectionId, postId)
      else await addPostToCollection(userId, collectionId, postId)
    } catch (error) {
      toast((error as Error).message, 'error')
    }
  }

  async function create() {
    if (busy) return
    setBusy(true)
    try {
      const collection = await createCollection(userId, name)
      await addPostToCollection(userId, collection.id, postId)
      setName('')
      toast(t('تم إنشاء المجموعة وحفظ المنشور فيها', 'Collection created and post saved to it'))
    } catch (error) {
      toast((error as Error).message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={t('حفظ في مجموعة', 'Save to a collection')} size="sm">
      <div className="space-y-2">
        {collections.length === 0 && (
          <p className="text-xs leading-relaxed text-muted">
            {t('لسه مفيش مجموعات. اعمل واحدة وسمّيها زي ما تحب: «أفكار»، «للقراءة»، «مشروع النظم».',
              'No collections yet. Make one and name it anything: “Ideas”, “Read later”, “ERP project”.')}
          </p>
        )}
        {collections.map((collection) => {
          const included = collection.postIds.includes(postId)
          return (
            <button
              key={collection.id}
              type="button"
              onClick={() => void toggle(collection.id, included)}
              className="flex w-full items-center gap-2 rounded-xl border border-line px-3 py-2.5 text-start transition hover:bg-surface-2"
              aria-pressed={included}
            >
              <FolderPlus size={16} className="text-primary" />
              <span className="min-w-0 flex-1 truncate text-xs font-bold text-ink">{collection.name}</span>
              <span className="text-[10px] text-muted">{collection.postIds.length}</span>
              {included && <Check size={16} className="text-emerald-500" />}
            </button>
          )
        })}

        <div className="flex gap-2 border-t border-line pt-3">
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={t('اسم مجموعة جديدة', 'New collection name')}
            className="input py-2 text-xs"
            aria-label={t('اسم مجموعة جديدة', 'New collection name')}
            onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void create() } }}
          />
          <button type="button" onClick={() => void create()} disabled={busy || !name.trim()} className="btn-primary !px-3">
            <Plus size={15} />
          </button>
        </div>
      </div>
    </Modal>
  )
}
