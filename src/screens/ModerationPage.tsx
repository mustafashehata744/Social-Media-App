import { useState } from 'react'
import { Check, EyeOff, ShieldCheck, Trash2, X } from 'lucide-react'
import EmptyState from '@/components/ui/EmptyState'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { useToast } from '@/context/ToastContext'
import { useDataVersion } from '@/hooks/useDataVersion'
import { relativeTime } from '@/lib/storage'
import { cn } from '@/lib/utils'
import { getUser } from '@/services/users.service'
import {
  decideVerification, describeReport, isModerator, listReports, listVerificationRequests, resolveReport,
} from '@/services/moderation.service'

/**
 * The moderator queue. Reports are local to this device; the account flagged as
 * moderator in settings is the one that can act. Reporters stay private: their
 * name is shown here and nowhere the reported person can see.
 */
export default function ModerationPage() {
  const { user } = useAuth()
  const { t, language } = useLanguage()
  const { toast } = useToast()
  useDataVersion()
  const [tab, setTab] = useState<'reports' | 'verification'>('reports')
  const [busy, setBusy] = useState('')

  if (!user) return null
  const moderator = isModerator(user.id)
  const reports = listReports()
  const open = reports.filter((report) => (report.status ?? 'open') === 'open')
  const verifications = listVerificationRequests()

  if (!moderator) {
    return (
      <EmptyState
        icon={ShieldCheck}
        title={t('الإدارة مش متاحة لحسابك', 'Moderation is not available for your account')}
        description={t('في النسخة التجريبية، حساب «أحمد محمد» هو حساب الإدارة. سجّل بيه عشان تشوف البلاغات.',
          'In this demo the “أحمد محمد” account is the moderator. Sign in with it to see reports.')}
      />
    )
  }

  async function act(reportId: string, resolution: 'hidden' | 'removed' | 'dismissed') {
    setBusy(reportId)
    try {
      await resolveReport(reportId, resolution)
      toast(resolution === 'hidden'
        ? t('تم إخفاء المحتوى من الخلاصة', 'Content hidden from feeds')
        : resolution === 'removed'
          ? t('تم حذف المحتوى', 'Content removed')
          : t('تم تجاهل البلاغ', 'Report dismissed'))
    } catch (error) {
      toast((error as Error).message, 'error')
    } finally {
      setBusy('')
    }
  }

  async function decide(id: string, decision: 'approved' | 'rejected') {
    setBusy(id)
    try {
      await decideVerification(id, decision)
      toast(decision === 'approved' ? t('تم توثيق الحساب', 'Account verified') : t('تم رفض طلب التوثيق', 'Verification rejected'))
    } catch (error) {
      toast((error as Error).message, 'error')
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="space-y-4">
      <div className="px-1">
        <h1 className="flex items-center gap-2 text-xl font-extrabold text-ink sm:text-2xl">
          <ShieldCheck size={20} className="text-primary" /> {t('الإدارة', 'Moderation')}
        </h1>
        <p className="text-xs text-muted">{t('بلاغات المستخدمين وطلبات التوثيق', 'User reports and verification requests')}</p>
      </div>

      <div className="card flex border-b border-line">
        {([['reports', `${t('البلاغات', 'Reports')} (${open.length})`], ['verification', `${t('طلبات التوثيق', 'Verification')} (${verifications.filter((item) => item.status === 'pending').length})`]] as const).map(([value, label]) => (
          <button
            key={value}
            onClick={() => setTab(value)}
            className={cn('flex-1 border-b-2 px-2 py-3 text-xs font-bold transition sm:text-sm', tab === value ? 'border-primary text-primary' : 'border-transparent text-muted hover:text-ink')}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'reports' && (
        reports.length === 0 ? (
          <EmptyState icon={ShieldCheck} title={t('مفيش بلاغات', 'No reports')} description={t('أي بلاغ جديد من المستخدمين هيظهر هنا.', 'New reports from users appear here.')} />
        ) : (
          <div className="space-y-2">
            {reports.map((report) => {
              const reporter = getUser(report.reporterId)
              const status = report.status ?? 'open'
              return (
                <article key={report.id} className="card p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-ink">{describeReport(report)}</p>
                      <p className="mt-1 text-[11px] text-muted">
                        {report.reason} · {relativeTime(report.createdAt, language)}
                      </p>
                      <p className="mt-1 text-[11px] text-muted">
                        {t('المُبلِّغ', 'Reporter')}: {reporter?.name ?? report.reporterId}
                        <span className="ms-1 rounded-full bg-surface-2 px-1.5 py-0.5 text-[10px]">
                          {t('مخفي عن صاحب المحتوى', 'hidden from the reported person')}
                        </span>
                      </p>
                    </div>
                    <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-bold',
                      status === 'open' ? 'bg-amber-500/10 text-amber-600'
                        : status === 'actioned' ? 'bg-emerald-500/10 text-emerald-600'
                          : 'bg-surface-2 text-muted')}>
                      {status === 'open' ? t('مفتوح', 'Open') : status === 'actioned' ? t('اتصرف', 'Actioned') : t('متجاهل', 'Dismissed')}
                    </span>
                  </div>

                  {status === 'open' && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button onClick={() => void act(report.id, 'hidden')} disabled={busy === report.id} className="btn-secondary !px-3 !py-1.5 !text-[11px]">
                        <EyeOff size={14} /> {t('إخفاء المحتوى', 'Hide content')}
                      </button>
                      <button onClick={() => void act(report.id, 'removed')} disabled={busy === report.id} className="btn-danger !px-3 !py-1.5 !text-[11px]">
                        <Trash2 size={14} /> {t('حذف المحتوى', 'Remove content')}
                      </button>
                      <button onClick={() => void act(report.id, 'dismissed')} disabled={busy === report.id} className="btn-ghost !px-3 !py-1.5 !text-[11px]">
                        <X size={14} /> {t('تجاهل', 'Dismiss')}
                      </button>
                    </div>
                  )}
                </article>
              )
            })}
          </div>
        )
      )}

      {tab === 'verification' && (
        verifications.length === 0 ? (
          <EmptyState icon={ShieldCheck} title={t('مفيش طلبات توثيق', 'No verification requests')} description={t('طلبات التوثيق من الإعدادات هتظهر هنا.', 'Requests sent from settings appear here.')} />
        ) : (
          <div className="space-y-2">
            {verifications.map((request) => {
              const person = getUser(request.userId)
              return (
                <article key={request.id} className="card flex flex-wrap items-center justify-between gap-2 p-4">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-ink">{person?.name ?? request.userId}</p>
                    {request.note && <p className="mt-1 text-[11px] text-muted">{request.note}</p>}
                    <p className="mt-1 text-[11px] text-muted">{relativeTime(request.createdAt, language)}</p>
                  </div>
                  {request.status === 'pending' ? (
                    <div className="flex gap-2">
                      <button onClick={() => void decide(request.id, 'approved')} disabled={busy === request.id} className="btn-primary !px-3 !py-1.5 !text-[11px]">
                        <Check size={14} /> {t('اعتماد', 'Approve')}
                      </button>
                      <button onClick={() => void decide(request.id, 'rejected')} disabled={busy === request.id} className="btn-ghost !px-3 !py-1.5 !text-[11px]">
                        <X size={14} /> {t('رفض', 'Reject')}
                      </button>
                    </div>
                  ) : (
                    <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-bold',
                      request.status === 'approved' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-rose-500/10 text-rose-500')}>
                      {request.status === 'approved' ? t('معتمد', 'Approved') : t('مرفوض', 'Rejected')}
                    </span>
                  )}
                </article>
              )
            })}
          </div>
        )
      )}

      <p className="px-1 text-[11px] leading-relaxed text-muted">
        {t('الإدارة في النسخة التجريبية محلية على الجهاز ده، وحساب الإدارة هو «أحمد محمد». في نسخة بسيرفر، الدور ده بيتحدد من الخادم.',
          'Moderation is local to this device in the demo, and the moderator account is “أحمد محمد”. On a server-backed build, the role would come from the server.')}
      </p>
    </div>
  )
}
