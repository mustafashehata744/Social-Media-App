import { Link } from 'react-router-dom'
import { ArrowLeft, Bell, Check, Heart, MessageCircle, MessagesSquare, Share2, ShieldCheck, Sparkles, Users, Zap } from 'lucide-react'
import Logo from '@/components/ui/Logo'
import LanguageToggle from '@/components/ui/LanguageToggle'
import ThemeToggle from '@/components/ui/ThemeToggle'
import { useLanguage } from '@/context/LanguageContext'

export default function LandingPage() {
  const { t } = useLanguage()
  const chatEnabled = /^https:\/\/[a-z0-9]+\.supabase\.co$/.test(import.meta.env.VITE_SUPABASE_URL ?? '') && (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '').startsWith('sb_publishable_')
  const features = [
    { icon: Users, title: t('أصدقاء وخلاصة كاملة', 'Friends and a full feed'), text: t('طلبات صداقة، قبول ورفض، متابعة وكتم — الدورة كلها شغالة ومحفوظة في متصفحك.', 'Friend requests, accept and decline, follow and mute — the whole loop works and is saved in your browser.') },
    { icon: Sparkles, title: t('مساعد ذكي على السيرفر', 'An AI helper that really runs'), text: t('اكتب أو حسّن أو ترجم منشورك بمساعدة Cloudflare Worker حقيقية، مش محاكاة.', 'Write, improve or translate a post through a real Cloudflare Worker, not a mock.') },
    { icon: MessagesSquare, title: t('محادثات كاملة الواجهة', 'A complete messaging UI'), text: t('محادثات وإشعارات وردود — الواجهة كاملة، والبيانات على جهازك. وللشات بين جهازين فيه تجربة منفصلة.', 'Chats, notifications and replies — the interface is complete and the data stays on your device. The separate chat pilot is for cross-device text messaging.') },
    { icon: ShieldCheck, title: t('خصوصية بتحترم اختيارك', 'Privacy you actually control'), text: t('من يرى المنشور، حساب خاص، وإخفاء البريد — الإعدادات دي مطبّقة فعلاً في التطبيق. فرضها على الجميع بيبقى شغل السيرفر.', 'Post visibility, a private account and a hidden email really apply in the app. Enforcing them for everyone is the server’s job.') },
  ]

  // Plain <a href="#..."> anchors would rewrite the URL hash and break HashRouter,
  // so in-page navigation scrolls to the section instead.
  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const shot = (name: string) => `${import.meta.env.BASE_URL}img/${name}`

  return (
    <div className="min-h-screen bg-canvas">
      <header className="sticky top-0 z-50 border-b border-line/70 bg-surface/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-3 md:gap-3 md:px-4">
          <Logo />
          <nav className="me-auto hidden items-center gap-4 lg:gap-6 text-sm font-bold text-muted md:flex">
            <button type="button" onClick={() => scrollToSection('features')} className="hover:text-primary">{t('المزايا', 'Features')}</button>
            <button type="button" onClick={() => scrollToSection('screenshots')} className="hover:text-primary">{t('لقطات', 'Screenshots')}</button>
            <button type="button" onClick={() => scrollToSection('demo')} className="hover:text-primary">{t('جرّب الآن', 'Try it')}</button>
            <button type="button" onClick={() => scrollToSection('honest')} className="hover:text-primary">{t('إيه الحقيقي؟', 'What’s real?')}</button>
          </nav>
          <div className="ms-auto flex shrink-0 items-center md:ms-0"><LanguageToggle /></div>
          <ThemeToggle className="hidden lg:grid" />
          <Link to="/login" className="btn-ghost hidden lg:inline-flex">{t('الديمو', 'Demo')}</Link>
          <Link to="/account/login" className="btn-ghost hidden sm:inline-flex">{t('تسجيل الدخول', 'Sign in')}</Link>
          <Link to="/account/register" className="btn-primary shrink-0 !px-3">{t('أنشئ حساب', 'Create account')}</Link>
        </div>
      </header>

      <main>
        <section className="relative overflow-hidden">
          <div className="absolute -right-32 -top-32 h-[420px] w-[420px] rounded-full bg-primary/15 blur-3xl" />
          <div className="absolute -bottom-40 -left-24 h-[420px] w-[420px] rounded-full bg-violet-500/15 blur-3xl" />
          <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 md:py-24 lg:grid-cols-2">
            <div className="animate-fade-in">
              <span className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary-soft px-3 py-1.5 text-xs font-extrabold text-primary">
                <Sparkles size={14} /> {t('حساب حقيقي بين الأجهزة + ديمو في المتصفح', 'A real cross-device account + a browser demo')}
              </span>
              <h1 className="mt-6 text-4xl font-extrabold leading-[1.25] tracking-tight text-ink sm:text-5xl lg:text-6xl">
                {t('كل لحظة تستحق', 'Every moment')}<br />
                <span className="bg-gradient-to-l from-primary to-violet-600 bg-clip-text text-transparent">{t('أن تُشارَك', 'is worth sharing')}</span> ❤️
              </h1>
              <p className="mt-5 max-w-lg text-base leading-loose text-muted sm:text-lg">
                {t('تواصل تطبيق اجتماعي عربي: أنشئ حساب حقيقي وادخل فورًا — منشورات بخصوصية، بروفايل، أصدقاء وطلبات، إشعارات، محادثات، سوق وإيفنتات، كلها على السيرفر وبتتزامن على كل أجهزتك. وفي نفس التطبيق ديمو كامل على المتصفح لو عايز تجرب من غير حساب.',
                  'Tawasol is an Arabic-first social app: create a real account and get in immediately — posts with privacy, profiles, friends and requests, notifications, chat, a marketplace and events, all on the server and synced across your devices. A full browser demo is still here if you just want to look around.')}
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link to="/account/register" className="btn-primary px-6 py-3 text-base">
                  {t('أنشئ حساب حقيقي', 'Create a real account')} <ArrowLeft size={18} />
                </Link>
                <Link to="/account/login" className="btn-outline px-6 py-3 text-base">{t('عندك حساب؟ ادخل', 'I already have an account')}</Link>
                <Link to="/login" className="btn-outline px-6 py-3 text-base">{t('جرّب الديمو', 'Try the demo')}</Link>
                {chatEnabled && <Link to="/server-chat" className="btn-outline px-6 py-3 text-base">{t('رابط تجربة الشات القديم', 'Old chat pilot link')}</Link>}
              </div>

              <div id="demo" className="mt-9 scroll-mt-24 max-w-md rounded-2xl border border-dashed border-primary/30 bg-surface/70 p-4">
                <p className="flex items-center gap-2 text-xs font-extrabold text-primary"><Zap size={14} /> {t('حساب تجريبي جاهز', 'Try a demo account')}</p>
                <p className="mt-2 text-sm text-muted" dir="ltr">
                  ahmed@tawasol.com&nbsp;&nbsp;•&nbsp;&nbsp;123456
                </p>
                <Link to="/login" className="mt-2 inline-block text-xs font-bold text-primary hover:underline">{t('جرّب تسجيل الدخول ←', 'Try signing in ←')}</Link>
                <p className="mt-2 text-[11px] leading-relaxed text-muted">
                  {t('الديمو بيشتغل في المتصفح ده بس، والبيانات بتتحفظ على جهازك. للحساب الحقيقي: كل حاجة بتتزامن بين الأجهزة.',
                    'The demo runs in this browser only, with its data on your device. On a real account everything syncs across devices.')}
                </p>
              </div>

            </div>

            <div className="relative hidden lg:block" aria-hidden="true">
              <div className="card rotate-1 p-5 shadow-pop">
                <div className="flex items-center gap-3">
                  <span className="grid h-11 w-11 place-items-center rounded-full bg-gradient-to-br from-primary to-violet-600 text-lg font-extrabold text-white">{t('س', 'S')}</span>
                  <div>
                    <p className="text-sm font-extrabold text-ink">{t('سارة أحمد', 'Sara Ahmed')}</p>
                    <p className="text-[11px] text-muted">{t('منذ ٥ دقائق', '5 minutes ago')}</p>
                  </div>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-ink">{t('أول يوم في مشروعي الجديد! متحمسة أشارككم الرحلة 🌱', 'First day on my new project! Excited to share the journey 🌱')}</p>
                <div className="mt-3 h-36 rounded-2xl bg-gradient-to-br from-primary/25 via-violet-500/20 to-emerald-400/20" />
                <div className="mt-4 flex items-center gap-5 text-xs font-bold text-muted">
                  <span className="flex items-center gap-1.5 text-rose-500"><Heart size={16} fill="currentColor" /> {t('١٢٤', '124')}</span>
                  <span className="flex items-center gap-1.5"><MessageCircle size={16} /> {t('١٨', '18')}</span>
                  <span className="flex items-center gap-1.5"><Share2 size={16} /> {t('٥', '5')}</span>
                </div>
              </div>
              <div className="card absolute -bottom-6 right-10 flex -rotate-2 items-center gap-2.5 p-3 shadow-pop">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-primary-soft text-primary"><Bell size={17} /></span>
                <p className="text-xs font-bold text-ink">{t('أحمد علّق على منشورك 💬', 'Ahmed commented on your post 💬')}</p>
              </div>
            </div>

          </div>
        </section>

        <section id="features" className="scroll-mt-20 border-y border-line bg-surface/50 py-16">
          <div className="mx-auto max-w-6xl px-4">
            <div className="mb-10 text-center">
              <h2 className="text-3xl font-extrabold text-ink">{t('كل اللي تحبه في مكان واحد', 'Everything you love, in one place')}</h2>
              <p className="mt-2 text-muted">{t('واجهة بسيطة، سريعة، ومرتاحة لكل أفراد العائلة', 'A simple, fast experience designed for everyone')}</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {features.map(({ icon: Icon, title, text }) => (
                <div key={title} className="card p-5 transition hover:-translate-y-1 hover:shadow-pop">
                  <span className="mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-primary-soft text-primary"><Icon size={22} /></span>
                  <h3 className="text-base font-extrabold text-ink">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="honest" className="scroll-mt-20 py-14">
          <div className="mx-auto max-w-4xl px-4">
            <div className="card border-primary/25 p-6 sm:p-8">
              <h2 className="text-2xl font-extrabold text-ink">{t('إيه اللي حقيقي وإيه اللي ديمو؟', 'What is real, and what is a demo?')}</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                {t('فيه وضعين واضحين: حساب حقيقي على السيرفر، أو ديمو على المتصفح. الشريط العلوي بيقولك إنت في أنهي واحد.',
                  'There are two clear modes: a real account on the server, or the browser demo. The top bar always tells you which one you are in.')}
              </p>
              <ul className="mt-4 space-y-2 text-sm leading-relaxed text-ink">
                <li className="flex gap-2"><Check size={16} className="mt-1 shrink-0 text-primary" /><span>{t('على السيرفر لحساب حقيقي: إنشاء حساب فوري، منشورات بخصوصية، بروفايل، أصدقاء وطلبات، إشعارات، محادثات، سوق وإيفنتات بـRSVP — والخصوصية مفروضة على السيرفر (RLS) مش في المتصفح.',
                  'Server-backed for a real account: instant sign-up, posts with privacy, profiles, friends and requests, notifications, chat, and a marketplace with events and RSVPs — with privacy enforced on the server (RLS), not in the browser.')}</span></li>
                <li className="flex gap-2"><Check size={16} className="mt-1 shrink-0 text-primary" /><span>{t('محفوظ على جهازك: الديمو القديم ببياناته على المتصفح، ومش بيتأثر بالحساب الحقيقي ولا بيتمسح لما تدخل أو تخرج.',
                  'Stored on your device: the original demo keeps its browser data, untouched by real accounts and never erased by signing in or out.')}</span></li>
                <li className="flex gap-2"><Check size={16} className="mt-1 shrink-0 text-primary" /><span>{t('حسابات تجريبية بصراحة: مفيش إيميلات بتتبعت، والبيانات مش مشفرة من طرف لطرف، ومفيش دفع ولا مكالمات ولا رفع صور.',
                  'Honest about the accounts: they are demo accounts, no emails are sent, data is not end-to-end encrypted, and there are no payments, calls or uploads.')}</span></li>
                <li className="flex gap-2"><Check size={16} className="mt-1 shrink-0 text-primary" /><span>{t('مساعد الذكاء الاصطناعي شغال على Cloudflare Worker، وبيانات الديمو لسه في المتصفح زي ما هي.',
                  'The AI helper runs on a Cloudflare Worker, and demo data still lives in the browser exactly as before.')}</span></li>
              </ul>
            </div>
          </div>
        </section>

        <section id="screenshots" className="scroll-mt-20 py-16">
          <div className="mx-auto max-w-6xl px-4">
            <div className="mb-12 text-center">
              <h2 className="text-3xl font-extrabold text-ink">{t('شوف التطبيق من جوّه', 'See the app from the inside')}</h2>
              <p className="mt-2 text-muted">{t('لقطات حقيقية من تواصل على الكمبيوتر والموبايل، بالوضع الفاتح والداكن', 'Real screenshots of Tawasol on desktop and mobile, in light and dark mode')}</p>
            </div>
            <div className="relative mx-auto max-w-4xl sm:mb-16">
              <img src={shot('feed-desktop-light.jpg')} alt={t('الصفحة الرئيسية لتواصل على الكمبيوتر بالوضع الفاتح', 'Tawasol home feed on desktop in light mode')} loading="lazy" decoding="async" className="w-full rounded-2xl border border-line shadow-pop dark:hidden" />
              <img src={shot('feed-desktop-dark.jpg')} alt={t('الصفحة الرئيسية لتواصل على الكمبيوتر بالوضع الداكن', 'Tawasol home feed on desktop in dark mode')} loading="lazy" decoding="async" className="hidden w-full rounded-2xl border border-line shadow-pop dark:block" />
              <img src={shot('feed-mobile-light.jpg')} alt={t('الصفحة الرئيسية لتواصل على الموبايل', 'Tawasol home feed on mobile')} loading="lazy" decoding="async" className="absolute -bottom-12 right-4 hidden w-28 rotate-2 rounded-[1.4rem] border-4 border-surface shadow-pop sm:block lg:w-36" />
              <img src={shot('messages-mobile-light.jpg')} alt={t('المحادثات في تواصل على الموبايل', 'Tawasol messages on mobile')} loading="lazy" decoding="async" className="absolute -bottom-12 left-4 hidden w-28 -rotate-2 rounded-[1.4rem] border-4 border-surface shadow-pop sm:block lg:w-36" />
            </div>
            <div className="mt-8 grid grid-cols-2 gap-4 sm:hidden">
              <img src={shot('feed-mobile-light.jpg')} alt={t('الصفحة الرئيسية لتواصل على الموبايل', 'Tawasol home feed on mobile')} loading="lazy" decoding="async" className="w-full rounded-2xl border border-line shadow-pop" />
              <img src={shot('messages-mobile-light.jpg')} alt={t('المحادثات في تواصل على الموبايل', 'Tawasol messages on mobile')} loading="lazy" decoding="async" className="w-full rounded-2xl border border-line shadow-pop" />
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-4xl px-4 py-16 text-center">
          <h2 className="text-3xl font-extrabold text-ink">{t('جرّب تواصل دلوقتي', 'Try Tawasol now')}</h2>
          <p className="mt-3 text-muted">{t('أنشئ حساب حقيقي وادخل فورًا من غير تأكيد بريد، أو افتح الديمو التجريبي بضغطة.', 'Create a real account and get in immediately with no email confirmation, or open the demo in one click.')}</p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link to="/account/register" className="btn-primary px-8 py-3 text-base">{t('أنشئ حساب حقيقي', 'Create a real account')}</Link>
            <Link to="/login" className="btn-outline px-8 py-3 text-base">{t('افتح الديمو', 'Open the demo')}</Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-surface py-6">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 text-center text-xs text-muted sm:flex-row">
          <Logo compact />
          <p>{t('تواصل ©', 'Tawasol ©')} {new Date().getFullYear()} — {t('صُنع بحب للعربية ❤️', 'Made with love ❤️')}</p>
          <p>{t('حساب حقيقي على السيرفر، وديمو على المتصفح', 'A real server-backed account, plus a browser demo')}</p>
        </div>
      </footer>
    </div>
  )
}
