import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Plus, Users } from 'lucide-react'
import Avatar from '@/components/ui/Avatar'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { useToast } from '@/context/ToastContext'
import { useDataVersion } from '@/hooks/useDataVersion'
import { createGroup, listGroups, loadGroups, setGroupMembership } from '@/services/community.service'
import { getUser } from '@/services/users.service'
import type { CommunityGroup } from '@/types'

export default function GroupsPage() {
  const { user } = useAuth()
  const { t } = useLanguage()
  const { toast } = useToast()
  const version = useDataVersion()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [creating, setCreating] = useState(false)
  const [groups, setGroups] = useState<CommunityGroup[]>(() => listGroups())

  // A real account's groups come from the server; the demo reads its store.
  useEffect(() => {
    let alive = true
    void loadGroups().then((next) => { if (alive) setGroups(next) }).catch(() => undefined)
    return () => { alive = false }
  }, [version])

  if (!user) return null

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!user || creating) return
    setCreating(true)
    try {
      const group = await createGroup(user.id, name, description)
      setName('')
      setDescription('')
      setGroups(await loadGroups())
      toast(t(`تم إنشاء ${group.name}`, `${group.name} was created`))
    } catch (error) {
      toast((error as Error).message, 'error')
    } finally {
      setCreating(false)
    }
  }

  async function toggle(groupId: string, joined: boolean) {
    if (!user) return
    try {
      await setGroupMembership(groupId, user.id, joined)
      setGroups(await loadGroups())
      toast(joined ? t('انضممت للمجموعة', 'You joined the group') : t('خرجت من المجموعة', 'You left the group'))
    } catch (error) {
      toast((error as Error).message, 'error')
    }
  }

  return (
    <div className="space-y-4">
      <header className="card p-5">
        <h1 className="text-xl font-extrabold text-ink">{t('المجموعات', 'Groups')}</h1>
        <p className="mt-1 text-sm text-muted">{t('مجموعات بسيطة، كل واحدة ليها منشوراتها وأعضاؤها.', 'Simple groups, each with its own posts and members.')}</p>
      </header>

      <form onSubmit={submit} className="card space-y-2 p-5">
        <h2 className="text-sm font-extrabold text-ink">{t('اعمل مجموعة جديدة', 'Create a group')}</h2>
        <input value={name} onChange={(event) => setName(event.target.value)} placeholder={t('اسم المجموعة', 'Group name')} className="input py-2.5" aria-label={t('اسم المجموعة', 'Group name')} />
        <textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={2} placeholder={t('عن إيه المجموعة؟', 'What is the group about?')} className="input resize-none py-2.5" aria-label={t('وصف المجموعة', 'Group description')} />
        <button type="submit" className="btn-primary" disabled={creating || name.trim().length < 3}>
          <Plus size={16} /> {t('إنشاء', 'Create')}
        </button>
      </form>

      <div className="space-y-3">
        {groups.map((group) => {
          const joined = group.joined ?? group.memberIds.includes(user.id)
          const members = group.memberCount ?? group.memberIds.length
          return (
            <article key={group.id} className="card p-5" data-version={version}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <Link to={`/groups/${group.id}`} className="block truncate text-base font-extrabold text-ink hover:text-primary">{group.name}</Link>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted">{group.description}</p>
                  <p className="mt-2 flex items-center gap-1.5 text-[11px] font-bold text-muted">
                    <Users size={13} /> {t(`${members} عضو`, `${members} members`)}
                  </p>
                </div>
                <button onClick={() => void toggle(group.id, !joined)} className={joined ? 'btn-ghost shrink-0' : 'btn-primary shrink-0'}>
                  {joined ? t('خروج', 'Leave') : t('انضمام', 'Join')}
                </button>
              </div>
              <div className="mt-3 flex -space-x-2 space-x-reverse">
                {group.memberIds.slice(0, 5).map((id) => <Avatar key={id} user={getUser(id)} size="sm" />)}
              </div>
            </article>
          )
        })}
      </div>
    </div>
  )
}
