import { Link } from 'react-router-dom'
import { History } from 'lucide-react'
import PostCard from '@/components/posts/PostCard'
import EmptyState from '@/components/ui/EmptyState'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { useDataVersion } from '@/hooks/useDataVersion'
import { getMemories } from '@/services/achievements.service'

export default function MemoriesPage() {
  const { user } = useAuth()
  const { t, language } = useLanguage()
  useDataVersion()

  if (!user) return null
  const memories = getMemories(user.id)

  return (
    <div className="space-y-4">
      <div className="px-1">
        <h1 className="flex items-center gap-2 text-xl font-extrabold text-ink sm:text-2xl">
          <History size={20} className="text-primary" /> {t('ذكرياتي', 'Memories')}
        </h1>
        <p className="text-xs text-muted">{t('منشوراتك من نفس اليوم في شهور وسنين فاتت', 'Your posts from this day in earlier months and years')}</p>
      </div>

      {memories.length === 0 ? (
        <EmptyState
          icon={History}
          title={t('مفيش ذكريات النهارده', 'No memories for today')}
          description={t('لما تنشر منشور في يوم زي النهارده في شهر تاني، هتلاقيه هنا.', 'When you post on this day in another month, it shows up here.')}
          action={<Link to="/feed" className="btn-primary">{t('تصفح الخلاصة', 'Browse feed')}</Link>}
        />
      ) : (
        <div className="space-y-4">
          {memories.map((memory) => (
            <div key={memory.post.id} className="space-y-2">
              <p className="px-1 text-xs font-bold text-primary">{language === 'ar' ? memory.labelAr : memory.labelEn}</p>
              <PostCard post={memory.post} onChange={() => {}} />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
