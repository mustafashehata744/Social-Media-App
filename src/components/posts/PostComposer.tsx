import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  BarChart3, Bold, CalendarClock, ImagePlus, Italic, Link2, List, Plus, Save, Send, Smile, Sparkles, Video, Wand2, X,
} from 'lucide-react'
import Avatar from '@/components/ui/Avatar'
import RichText from '@/components/ui/RichText'
import ImagePicker from '@/components/ui/ImagePicker'
import Modal from '@/components/ui/Modal'
import TypingDots from '@/components/ui/TypingDots'
import PrivacySelector from './PrivacySelector'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { useToast } from '@/context/ToastContext'
import { uid } from '@/lib/storage'
import { findMentionQuery, insertLink, insertMention, toggleList, wrapSelection, type EditResult } from '@/lib/richTextFormat'
import { cn } from '@/lib/utils'
import { clearDraft, getDraft, saveDraft } from '@/services/drafts.service'
import { createPost } from '@/services/posts.service'
import { celebrate } from '@/lib/celebrate'
import { deletePostDraft, listPostDrafts, savePostDraft, schedulePost } from '@/services/publishing.service'
import { handleFor, mentionSuggestions } from '@/services/users.service'
import { isApiMode } from '@/services/auth.service'
import { getSettingsSync } from '@/services/settings.service'
import { generatePostIdea, improvePost, translateText } from '@/services/ai'
import type { Poll, PostPrivacy } from '@/types'

function defaultScheduleValue(): string {
  const date = new Date(Date.now() + 60 * 60 * 1000)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export default function PostComposer({ onCreated }: { onCreated: () => void }) {
  const { user } = useAuth()
  const { t } = useLanguage()
  const { toast } = useToast()
  const [params, setParams] = useSearchParams()
  const draftKey = user ? `post:${user.id}` : 'post:guest'
  const [content, setContent] = useState(() => getDraft(draftKey))
  const [images, setImages] = useState<string[]>([])
  const [video, setVideo] = useState<string | null>(null)
  const videoRef = useRef<HTMLInputElement>(null)
  const [feeling, setFeeling] = useState('')
  const [showImages, setShowImages] = useState(false)
  const [aiMenu, setAiMenu] = useState(false)
  const [aiBusy, setAiBusy] = useState('')
  const [publishing, setPublishing] = useState(false)
  const [pollOpen, setPollOpen] = useState(false)
  const [pollQuestion, setPollQuestion] = useState('')
  const [pollOptions, setPollOptions] = useState(['', ''])
  const [mention, setMention] = useState<{ query: string; start: number } | null>(null)
  const [scheduleOpen, setScheduleOpen] = useState(false)
  const [scheduleAt, setScheduleAt] = useState(defaultScheduleValue)
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null)
  const [preview, setPreview] = useState(false)
  const [privacy, setPrivacy] = useState<PostPrivacy>(() => (user ? getSettingsSync(user.id).defaultPrivacy ?? 'public' : 'public'))
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const blurTimer = useRef<number | null>(null)
  const feelings = ['', t('سعيد 😊', 'Happy 😊'), t('متحمس 🎉', 'Excited 🎉'), t('مفكر 🤔', 'Thoughtful 🤔'), t('ممتن 🙏', 'Grateful 🙏')]
  // Polls are stored locally only; the posts API has no poll contract yet,
  // so the option is hidden while connected to the server.
  const pollsAvailable = !isApiMode()

  useEffect(() => {
    const timer = window.setTimeout(() => saveDraft(draftKey, content), 450)
    return () => window.clearTimeout(timer)
  }, [content, draftKey])

  // Opened from the drafts page: fill the composer with that draft.
  const requestedDraft = params.get('draft')
  useEffect(() => {
    if (!requestedDraft || !user) return
    const draft = listPostDrafts(user.id).find((item) => item.id === requestedDraft)
    if (!draft) return
    setContent(draft.content)
    setImages(draft.images)
    setFeeling(draft.feeling ?? '')
    setEditingDraftId(draft.id)
  }, [requestedDraft, user])

  if (!user) return null

  const usableOptions = pollOptions.map((option) => option.trim()).filter(Boolean)
  const poll: Poll | undefined = pollOpen && pollQuestion.trim() && usableOptions.length >= 2
    ? {
      question: pollQuestion.trim(),
      options: usableOptions.map((text) => ({ id: uid('po'), text, votes: [] })),
    }
    : undefined
  const suggestions = mention ? mentionSuggestions(mention.query, user.id, 4) : []
  const canSubmit = !!content.trim() || images.length > 0 || !!poll || !!video

  function resetComposer() {
    setContent('')
    setImages([])
    setVideo(null)
    setFeeling('')
    setShowImages(false)
    setPollOpen(false)
    setPollQuestion('')
    setPollOptions(['', ''])
    setEditingDraftId(null)
    clearDraft(draftKey)
    if (params.has('draft')) setParams({}, { replace: true })
  }

  function applyEdit(edit: EditResult) {
    setContent(edit.value)
    window.requestAnimationFrame(() => {
      const field = textareaRef.current
      if (!field) return
      field.focus()
      field.setSelectionRange(edit.selectionStart, edit.selectionEnd)
    })
  }

  function format(kind: 'bold' | 'italic' | 'list' | 'link') {
    const field = textareaRef.current
    const start = field?.selectionStart ?? content.length
    const end = field?.selectionEnd ?? content.length
    if (kind === 'bold') applyEdit(wrapSelection(content, start, end, '**'))
    if (kind === 'italic') applyEdit(wrapSelection(content, start, end, '*'))
    if (kind === 'list') applyEdit(toggleList(content, start, end))
    if (kind === 'link') {
      const url = window.prompt(t('اكتب رابطًا يبدأ بـ https://', 'Paste a link starting with https://'), 'https://')
      if (url && /^https?:\/\//i.test(url.trim())) applyEdit(insertLink(content, start, end, url.trim()))
      else if (url) toast(t('الرابط لازم يبدأ بـ http أو https', 'The link must start with http or https'), 'error')
    }
  }

  function syncMention(field: HTMLTextAreaElement) {
    // A blur that just happened must not clear a mention the user is typing again.
    if (blurTimer.current) {
      window.clearTimeout(blurTimer.current)
      blurTimer.current = null
    }
    setMention(findMentionQuery(field.value, field.selectionStart ?? field.value.length))
  }

  function pickMention(handle: string) {
    const caret = textareaRef.current?.selectionStart ?? content.length
    if (!mention) return
    applyEdit(insertMention(content, mention.start, caret, handle))
    setMention(null)
  }

  async function runAI(kind: 'idea' | 'improve' | 'en' | 'ar') {
    setAiMenu(false)
    setAiBusy(kind)
    try {
      if (kind === 'idea') {
        setContent(await generatePostIdea())
      } else {
        if (!content.trim()) throw new Error(t('اكتب نصًا أولًا عشان أقدر أساعدك', 'Write some text first so I can help'))
        const result = kind === 'improve'
          ? await improvePost(content)
          : await translateText(content, kind === 'en' ? 'en' : 'ar')
        setContent(result)
      }
    } catch (error) {
      toast((error as Error).message, 'error')
    } finally {
      setAiBusy('')
    }
  }

  async function publish() {
    if (!canSubmit) return
    setPublishing(true)
    try {
      await createPost(user!.id, content, images, feeling || undefined, poll, privacy, video ?? undefined)
      if (editingDraftId) await deletePostDraft(user!.id, editingDraftId)
      resetComposer()
      onCreated()
      toast(poll ? t('تم نشر الاستطلاع 🗳️', 'Poll published 🗳️') : images.length > 0 ? t('تم نشر منشورك بالصور 📸', 'Photo post published 📸') : t('تم نشر منشورك بنجاح 🎉', 'Post published 🎉'))
      celebrate()
    } catch (error) {
      toast((error as Error).message, 'error')
    } finally {
      setPublishing(false)
    }
  }

  async function saveDraftNow() {
    try {
      await savePostDraft(user!.id, {
        id: editingDraftId ?? undefined,
        content,
        images,
        feeling: feeling || undefined,
      })
      resetComposer()
      toast(t('تم حفظ المسودة. هتلاقيها في «المسودات والمجدولة»', 'Draft saved. You will find it under Drafts & scheduled'))
    } catch (error) {
      toast((error as Error).message, 'error')
    }
  }

  async function confirmSchedule() {
    try {
      const scheduled = await schedulePost(user!.id, {
        content,
        images,
        feeling: feeling || undefined,
        publishAt: scheduleAt,
      })
      if (editingDraftId) await deletePostDraft(user!.id, editingDraftId)
      setScheduleOpen(false)
      resetComposer()
      toast(t(
        `تمت الجدولة. هينشر ${new Date(scheduled.publishAt).toLocaleString('ar-EG')} والتطبيق مفتوح.`,
        `Scheduled. It publishes on ${new Date(scheduled.publishAt).toLocaleString('en-GB')} while the app is open.`,
      ))
    } catch (error) {
      toast((error as Error).message, 'error')
    }
  }

  function updateOption(index: number, value: string) {
    setPollOptions((current) => current.map((option, position) => position === index ? value : option))
  }

  return (
    <section className="card p-4 sm:p-5">
      <div className="flex items-center gap-3">
        <Avatar user={user} size="md" verified={user.verified} />
        <div>
          <p className="text-sm font-extrabold text-ink">{t('ما الذي يدور في بالك؟', "What's on your mind?")}</p>
          <p className="text-xs text-muted">{t('شارك أصدقائك فكرة أو لحظة—بالنص أو بالصور', 'Share an idea or moment—with text or photos')}</p>
        </div>
        {editingDraftId && (
          <span className="ms-auto rounded-full bg-primary-soft px-2.5 py-1 text-[10px] font-bold text-primary">
            {t('تعديل مسودة', 'Editing draft')}
          </span>
        )}
      </div>

      <div className="relative mt-4">
        <textarea
          ref={textareaRef}
          value={content}
          onChange={(event) => { setContent(event.target.value); syncMention(event.target) }}
          onKeyUp={(event) => syncMention(event.currentTarget)}
          onKeyDown={(event) => { if (event.key === 'Escape' && mention) { event.stopPropagation(); setMention(null) } }}
          onClick={(event) => syncMention(event.currentTarget)}
          onBlur={() => {
            blurTimer.current = window.setTimeout(() => setMention(null), 150)
          }}
          placeholder={t(`اكتب شيئًا يا ${user.name.split(' ')[0]}...`, `Write something, ${user.name.split(' ')[0]}...`)}
          rows={content.length > 120 ? 5 : 3}
          className="input resize-none leading-relaxed"
          aria-label={t('نص المنشور', 'Post text')}
        />
        {mention && suggestions.length > 0 && (
          <div className="absolute inset-x-2 top-full z-30 mt-1 overflow-hidden rounded-2xl border border-line bg-surface shadow-pop" role="listbox" aria-label={t('اقتراحات المنشن', 'Mention suggestions')}>
            {suggestions.map((person) => (
              <button
                key={person.id}
                type="button"
                onMouseDown={(event) => { event.preventDefault(); pickMention(handleFor(person)) }}
                className="flex w-full items-center gap-2 px-3 py-2 text-start transition hover:bg-surface-2"
                role="option"
                aria-selected={false}
              >
                <Avatar user={person} size="xs" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-bold text-ink">{person.name}</span>
                  <span className="block truncate text-[11px] text-muted">@{handleFor(person)}</span>
                </span>
              </button>
            ))}
          </div>
        )}
        {content && <span className="absolute bottom-2 start-3 text-[10px] text-muted">{t('تم حفظ المسودة تلقائيًا', 'Draft saved automatically')}</span>}
        {aiBusy && <div className="absolute bottom-3 left-3"><TypingDots label={t('المساعد بيكتب...', 'Assistant is typing...')} /></div>}
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-1">
        <ToolbarButton icon={Bold} label={t('عريض', 'Bold')} onClick={() => format('bold')} />
        <ToolbarButton icon={Italic} label={t('مائل', 'Italic')} onClick={() => format('italic')} />
        <ToolbarButton icon={Link2} label={t('رابط', 'Link')} onClick={() => format('link')} />
        <ToolbarButton icon={List} label={t('قائمة', 'List')} onClick={() => format('list')} />
        <span className="ms-1 hidden text-[10px] text-muted sm:inline">
          {t('اكتب @ لمنشن، و# للوسم، و- للسطر في القائمة', 'Type @ to mention, # to tag, - to start a list')}
        </span>
        <button
          type="button"
          onClick={() => setPreview((value) => !value)}
          aria-pressed={preview}
          className={cn('ms-auto rounded-lg px-2 py-1 text-[11px] font-bold transition', preview ? 'bg-primary-soft text-primary' : 'text-muted hover:text-ink')}
        >
          {preview ? t('إخفاء المعاينة', 'Hide preview') : t('معاينة', 'Preview')}
        </button>
      </div>

      {preview && content.trim() && (
        <div className="mt-2 rounded-xl border border-line bg-surface-2/40 p-3 text-sm leading-relaxed text-ink">
          <RichText text={content} />
        </div>
      )}

      {video && (
        <div className="mt-3">
          <div className="relative overflow-hidden rounded-2xl border border-line bg-black">
            <video src={video} controls playsInline className="max-h-[320px] w-full" />
            <button type="button" onClick={() => setVideo(null)} aria-label={t('إزالة الفيديو', 'Remove video')} className="absolute end-2 top-2 grid h-8 w-8 place-items-center rounded-full bg-black/60 text-white hover:bg-black/80"><X size={15} /></button>
          </div>
        </div>
      )}

      {showImages && (
        <div className="mt-3">
          <ImagePicker
            value={images}
            onChange={setImages}
            max={4}
            label={t('اسحب الصور هنا أو اضغط للاختيار — حتى ٤ صور', 'Drop photos here or click to choose — up to 4')}
          />
        </div>
      )}

      {pollsAvailable && pollOpen && (
        <div className="mt-3 space-y-2 rounded-2xl border border-line bg-surface-2/50 p-3">
          <input value={pollQuestion} onChange={(event) => setPollQuestion(event.target.value)} placeholder={t('سؤال الاستطلاع', 'Poll question')} className="input py-2 text-xs" aria-label={t('سؤال الاستطلاع', 'Poll question')} />
          {pollOptions.map((option, index) => (
            <div key={index} className="flex gap-2">
              <input value={option} onChange={(event) => updateOption(index, event.target.value)} placeholder={t(`الخيار ${index + 1}`, `Option ${index + 1}`)} className="input py-2 text-xs" />
              {pollOptions.length > 2 && (
                <button type="button" onClick={() => setPollOptions((current) => current.filter((_, position) => position !== index))} className="icon-btn h-9 w-9" aria-label={t('حذف الخيار', 'Remove option')}><X size={15} /></button>
              )}
            </div>
          ))}
          {pollOptions.length < 4 && (
            <button type="button" onClick={() => setPollOptions((current) => [...current, ''])} className="flex items-center gap-1 text-[11px] font-bold text-primary">
              <Plus size={13} /> {t('إضافة خيار', 'Add option')}
            </button>
          )}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-line pt-3">
        <div className="relative">
          <button
            onClick={() => setAiMenu((open) => !open)}
            className={cn('btn-ghost !px-3 text-primary', aiBusy && 'opacity-50')}
            disabled={!!aiBusy}
            aria-expanded={aiMenu}
          >
            <Sparkles size={17} /> {t('مساعد الذكاء', 'AI assistant')}
          </button>
          {aiMenu && (
            <div className="absolute end-0 top-full z-20 mt-2 w-56 max-w-[calc(100vw-1rem)] animate-pop-in rounded-2xl border border-line bg-surface p-1.5 shadow-pop">
              <AIMenuItem icon={Wand2} label={t('اقترح فكرة منشور', 'Suggest a post idea')} onClick={() => runAI('idea')} />
              <AIMenuItem icon={Sparkles} label={t('حسّن صياغة النص', 'Improve writing')} onClick={() => runAI('improve')} />
              <AIMenuItem icon={Send} label={t('ترجم للإنجليزية', 'Translate to English')} onClick={() => runAI('en')} />
              <AIMenuItem icon={Send} label={t('ترجم للعربية', 'Translate to Arabic')} onClick={() => runAI('ar')} />
            </div>
          )}
        </div>

        <button onClick={() => videoRef.current?.click()} className={cn('btn-ghost !px-3', video && 'text-primary')}>
          <Video size={17} /> {t('فيديو', 'Video')}
        </button>
        <input
          ref={videoRef}
          type="file"
          accept="video/*"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (!file) return
            if (file.size > 2_500_000) {
              toast(t('الفيديو كبير أوي. الحد ٢.٥ ميجا لأن الفيديوهات بتتحفظ في المتصفح.', 'That video is too big. The limit is 2.5 MB because videos are stored in the browser.'), 'error')
              return
            }
            const reader = new FileReader()
            reader.onloadend = () => setVideo(String(reader.result))
            reader.readAsDataURL(file)
          }}
        />
        <button onClick={() => setShowImages((value) => !value)} className={cn('btn-ghost !px-3', images.length > 0 && 'text-primary')} aria-pressed={showImages}>
          <ImagePlus size={17} /> {t('صور', 'Photos')} {images.length > 0 && `(${images.length})`}
        </button>

        {pollsAvailable && (
          <button onClick={() => setPollOpen((value) => !value)} className={cn('btn-ghost !px-3', pollOpen && 'text-primary')} aria-pressed={pollOpen}>
            <BarChart3 size={17} /> {t('استطلاع', 'Poll')}
          </button>
        )}

        <label className="btn-ghost !px-3 cursor-pointer">
          <Smile size={17} />
          <select value={feeling} onChange={(event) => setFeeling(event.target.value)} className="max-w-[92px] cursor-pointer bg-transparent text-xs font-bold text-ink outline-none" aria-label={t('مشاعر', 'Feeling')}>
            {feelings.map((item) => <option key={item} value={item} className="bg-surface text-ink">{item || t('مشاعر', 'Feeling')}</option>)}
          </select>
        </label>

        <div className="mr-auto flex items-center gap-1.5">
          <PrivacySelector value={privacy} onChange={setPrivacy} disabled={publishing} />
          <button onClick={() => void saveDraftNow()} disabled={!canSubmit} className="btn-ghost !px-3" title={t('حفظ كمسودة', 'Save as draft')}>
            <Save size={16} /> <span className="hidden sm:inline">{t('مسودة', 'Draft')}</span>
          </button>
          <button onClick={() => setScheduleOpen(true)} disabled={!canSubmit} className="btn-ghost !px-3" title={t('جدولة النشر', 'Schedule')}>
            <CalendarClock size={16} /> <span className="hidden sm:inline">{t('جدولة', 'Schedule')}</span>
          </button>
          <button onClick={() => void publish()} disabled={publishing || !canSubmit} className="btn-primary !px-4">
            {publishing ? t('جارٍ النشر...', 'Publishing...') : <>{t('انشر', 'Post')} <Send size={16} /></>}
          </button>
        </div>
      </div>

      <Modal open={scheduleOpen} onClose={() => setScheduleOpen(false)} title={t('جدولة المنشور', 'Schedule this post')} size="sm">
        <div className="space-y-3">
          <label className="block text-xs font-bold text-ink" htmlFor="schedule-at">{t('وقت النشر', 'Publish at')}</label>
          <input
            id="schedule-at"
            type="datetime-local"
            value={scheduleAt}
            min={defaultScheduleValue().slice(0, 16)}
            onChange={(event) => setScheduleAt(event.target.value)}
            className="input"
          />
          <p className="rounded-xl bg-amber-500/10 px-3 py-2 text-[11px] leading-relaxed text-amber-600 dark:text-amber-400">
            {t('الجدولة بتشتغل والتطبيق مفتوح بس، لأن مفيش سيرفر. لو قفلت التطبيق، المنشور هيتنشر أول ما تفتحه بعد الوقت المحدد.',
              'Scheduling works while the app is open, because there is no server. If you close it, the post publishes the next time you open the app after that time.')}
          </p>
          <div className="flex gap-2">
            <button onClick={() => void confirmSchedule()} className="btn-primary flex-1">
              <CalendarClock size={16} /> {t('جدولة', 'Schedule')}
            </button>
            <button onClick={() => setScheduleOpen(false)} className="btn-outline">{t('إلغاء', 'Cancel')}</button>
          </div>
        </div>
      </Modal>
    </section>
  )
}

function ToolbarButton({ icon: Icon, label, onClick }: { icon: typeof Bold; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="grid h-8 w-8 place-items-center rounded-lg text-muted transition hover:bg-surface-2 hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
      aria-label={label}
      title={label}
    >
      <Icon size={16} />
    </button>
  )
}

function AIMenuItem({ icon: Icon, label, onClick }: { icon: typeof Wand2; label: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-right text-xs font-bold text-ink transition hover:bg-primary-soft hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
      <Icon size={15} /> {label}
    </button>
  )
}
