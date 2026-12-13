import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import Logo from '@/components/ui/Logo'
import LanguageToggle from '@/components/ui/LanguageToggle'
import ThemeToggle from '@/components/ui/ThemeToggle'
import { useLanguage } from '@/context/LanguageContext'

export default function LandingPage() {
  const { t } = useLanguage()

  // Plain <a href="#..."> anchors would rewrite the URL hash and break HashRouter,
  // so in-page navigation scrolls to the section instead.
  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const shot = (name: string) => `${import.meta.env.BASE_URL}img/${name}`

  const features = [
    t('منشورات بالصور، تفاعلات، وتعليقات — ومنها التعليقات الصوتية', 'Photo posts, reactions and comments, voice comments included'),
    t('قصص تختفي بعد ٢٤ ساعة، واستطلاعات رأي', 'Stories that expire after 24 hours, and polls'),
    t('أصدقاء وطلبات صداقة، متابعة وكتم', 'Friends and friend requests, follow and mute'),
    t('محادثات وإشعارات داخل التطبيق', 'Conversations and in-app notifications'),
    t('سوق وإيفنتات مع تأكيد الحضور', 'A marketplace and events with RSVPs'),
    t('محفوظات، مسودات، منشورات مجدولة، وبحث وهاشتاجات', 'Saved posts, drafts, scheduled posts, search and hashtags'),
    t('بروفايل كامل، توثيق، إنجازات وذكريات', 'A full profile, verification, achievements and memories'),
    t('وضع داكن، وتثبيت التطبيق على جهازك', 'Dark mode, and installing the app on your device'),
  ]

  return (
    <div className="min-h-screen bg-canvas">
      <header className="sticky top-0 z-50 border-b border-line/70 bg-surface/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-3 md:px-4">
          <Logo />
          <div className="flex shrink-0 items-center gap-2">
            <LanguageToggle />
            <ThemeToggle className="icon-btn" />
          </div>
        </div>
      </header>

      <main>
        <section className="border-b border-line/70">
          <div className="mx-auto max-w-3xl px-4 py-16 md:py-24">
            <h1 className="display text-4xl text-ink sm:text-5xl">
              {t('اكتب حاجة، وخلّي أصحابك يشوفوها', 'Write something. Your friends see it.')}
            </h1>
            <p className="mt-5 max-w-xl text-base leading-loose text-muted">
              {t('منشورات، قصص، أصدقاء، ومحادثات — بواجهة عربية كاملة.',
                'Posts, stories, friends and messages, in a full Arabic interface.')}
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link to="/login" className="btn-primary px-5 py-3 text-base">
                {t('ادخل على حسابك', 'Sign in to your account')} <ArrowLeft size={17} />
              </Link>
              <button type="button" onClick={() => scrollToSection('features')} className="btn-outline px-5 py-3 text-base">
                {t('اعرف أكتر', 'Learn more')}
              </button>
            </div>
          </div>
        </section>

        <section id="features" className="scroll-mt-20 py-14">
          <div className="mx-auto max-w-6xl px-4">
            <h2 className="display text-3xl text-ink">{t('استكشف ماذا يقدم موقعنا', 'Explore what the site offers')}</h2>
            <div className="mt-8 grid gap-x-10 gap-y-3 sm:grid-cols-2">
              {features.map((line) => (
                <p key={line} className="flex gap-2.5 border-b border-line/70 pb-3 text-sm leading-relaxed text-ink">
                  <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                  {line}
                </p>
              ))}
            </div>
          </div>
        </section>

        <section id="screenshots" className="scroll-mt-20 border-t border-line/70 py-14">
          <div className="mx-auto max-w-6xl px-4">
            <h2 className="display text-3xl text-ink">{t('ده شكل موقعنا', 'This is what our site looks like')}</h2>
            <div className="relative mx-auto mt-8 max-w-4xl sm:mb-14">
              <img src={shot('feed-desktop-light.jpg')} alt={t('الصفحة الرئيسية لتواصل على الكمبيوتر بالوضع الفاتح', 'Tawasol home feed on desktop in light mode')} loading="lazy" decoding="async" className="w-full rounded-xl border border-line shadow-card dark:hidden" />
              <img src={shot('feed-desktop-dark.jpg')} alt={t('الصفحة الرئيسية لتواصل على الكمبيوتر بالوضع الداكن', 'Tawasol home feed on desktop in dark mode')} loading="lazy" decoding="async" className="hidden w-full rounded-xl border border-line shadow-card dark:block" />
              <img src={shot('feed-mobile-light.jpg')} alt={t('الصفحة الرئيسية لتواصل على الموبايل', 'Tawasol home feed on mobile')} loading="lazy" decoding="async" className="absolute -bottom-10 right-4 hidden w-24 rotate-1 rounded-[1.2rem] border-4 border-surface shadow-card sm:block lg:w-32" />
              <img src={shot('messages-mobile-light.jpg')} alt={t('المحادثات في تواصل على الموبايل', 'Tawasol messages on mobile')} loading="lazy" decoding="async" className="absolute -bottom-10 left-4 hidden w-24 -rotate-1 rounded-[1.2rem] border-4 border-surface shadow-card sm:block lg:w-32" />
            </div>
            <div className="mt-6 grid grid-cols-2 gap-3 sm:hidden">
              <img src={shot('feed-mobile-light.jpg')} alt={t('الصفحة الرئيسية لتواصل على الموبايل', 'Tawasol home feed on mobile')} loading="lazy" decoding="async" className="w-full rounded-xl border border-line" />
              <img src={shot('messages-mobile-light.jpg')} alt={t('المحادثات في تواصل على الموبايل', 'Tawasol messages on mobile')} loading="lazy" decoding="async" className="w-full rounded-xl border border-line" />
            </div>
          </div>
        </section>

        <section className="border-t border-line/70 py-14">
          <div className="mx-auto max-w-6xl px-4">
            <div className="flex flex-col gap-2">
              <p className="text-sm font-bold text-ink">{t('لديك حساب', 'Already have an account')}</p>
              <Link to="/login" className="link text-sm">{t('تسجيل الدخول', 'Sign in')}</Link>
              <Link to="/register" className="link mt-2 text-sm">{t('إنشاء حساب جديد', 'Create a new account')}</Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-surface py-6">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 text-center text-xs text-muted sm:flex-row">
          <Logo compact />
          <p>{t('تواصل ©', 'Tawasol ©')} {new Date().getFullYear()}</p>
        </div>
      </footer>
    </div>
  )
}
