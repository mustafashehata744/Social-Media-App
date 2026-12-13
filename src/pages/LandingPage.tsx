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

  const works = [
    t('منشورات وتفاعلات وتعليقات، ومنها الصوتية', 'Posts, reactions and comments, voice ones included'),
    t('قصص، استطلاعات، أصدقاء وطلبات', 'Stories, polls, friends and requests'),
    t('محادثات وإشعارات، سوق وإيفنتات', 'Messages and notifications, a marketplace and events'),
    t('محفوظات ومسودات وبحث، ووضع داكن', 'Saved posts, drafts, search, and dark mode'),
    t('مساعد كتابة على Cloudflare Worker', 'A writing helper on Cloudflare Workers'),
  ]

  return (
    <div className="min-h-screen bg-canvas">
      <header className="sticky top-0 z-50 border-b border-line/70 bg-surface/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-3 md:gap-4 md:px-4">
          <Logo />
          <nav className="me-auto hidden items-center gap-5 text-sm font-bold text-muted lg:flex">
            <button type="button" onClick={() => scrollToSection('features')} className="hover:text-primary">{t('اللي شغال', 'What works')}</button>
            <button type="button" onClick={() => scrollToSection('honest')} className="hover:text-primary">{t('إيه الحقيقي؟', 'What is real?')}</button>
            <button type="button" onClick={() => scrollToSection('screenshots')} className="hover:text-primary">{t('لقطات', 'Screens')}</button>
            <button type="button" onClick={() => scrollToSection('demo')} className="hover:text-primary">{t('الديمو', 'Demo')}</button>
          </nav>
          <div className="ms-auto flex shrink-0 items-center md:ms-0"><LanguageToggle /></div>
          <ThemeToggle className="hidden lg:grid" />
          <Link to="/login" className="btn-ghost hidden sm:inline-flex">{t('تسجيل الدخول', 'Sign in')}</Link>
          <Link to="/register" className="btn-primary shrink-0 !px-2.5">{t('حساب جديد', 'Sign up')}</Link>
        </div>
      </header>

      <main>
        <section className="border-b border-line/70">
          <div className="mx-auto max-w-3xl px-4 py-16 md:py-24">
            <div>
              <p className="eyebrow">{t('تطبيق اجتماعي عربي', 'An Arabic-first social app')}</p>
              <h1 className="display mt-3 text-4xl text-ink sm:text-5xl">
                {t('اكتب حاجة، وخلّي أصحابك يشوفوها', 'Write something. Your friends see it.')}
              </h1>
              <p className="mt-5 max-w-xl text-base leading-loose text-muted">
                {t('منشورات، قصص، أصدقاء، ومحادثات — بواجهة عربية، وكل حاجة محفوظة على جهازك.',
                  'Posts, stories, friends and messages, in Arabic, with everything saved on your device.')}
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link to="/login" className="btn-primary px-5 py-3 text-base">
                  {t('افتح حساب تجريبي', 'Open a demo account')} <ArrowLeft size={17} />
                </Link>
                <Link to="/register" className="btn-outline px-5 py-3 text-base">{t('اعمل حساب', 'Make an account')}</Link>
              </div>
              <p className="mt-5 text-xs leading-relaxed text-muted">
                {t('نسخة ديمو. بياناتك في المتصفح ده بس.', 'A demo build. Your data stays in this browser.')}
              </p>
            </div>

          </div>
        </section>

        <section id="features" className="scroll-mt-20 py-14">
          <div className="mx-auto max-w-6xl px-4">
            <p className="eyebrow">{t('اللي شغال دلوقتي', 'What works right now')}</p>
            <h2 className="display mt-2 text-3xl text-ink">{t('كل ده شغال، ومجرب', 'All of this works, and it is tested')}</h2>
            <div className="mt-8 grid gap-x-10 gap-y-3 sm:grid-cols-2">
              {works.map((line) => (
                <p key={line} className="flex gap-2.5 border-b border-line/70 pb-3 text-sm leading-relaxed text-ink">
                  <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                  {line}
                </p>
              ))}
            </div>
          </div>
        </section>

        <section id="honest" className="scroll-mt-20 border-y border-line/70 bg-surface/60 py-14">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 md:grid-cols-[0.9fr_1.1fr]">
            <div>
              <p className="eyebrow">{t('بصراحة', 'Straight answer')}</p>
              <h2 className="display mt-2 text-3xl text-ink">{t('إيه اللي حقيقي وإيه اللي لسه ناقص', 'What is real, and what is still missing')}</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                {t('المشروع ده مشروع واجهة أمامية. الحاجات اللي مش جاهزة مكتوبة هنا بدل ما تسيبك تكتشفها بنفسك.',
                  'This is a front-end project. The parts that are not ready are written here instead of leaving you to find them.')}
              </p>
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <h3 className="text-sm font-extrabold text-ink">{t('حقيقي', 'Real')}</h3>
                <ul className="mt-2 space-y-2 text-sm leading-relaxed text-muted">
                  <li>{t('كل المزايا المكتوبة فوق شغالة فعلًا، والبيانات بتتحفظ على جهازك.', 'Every feature listed above really works, and the data is saved on your device.')}</li>
                  <li>{t('مساعد الذكاء الاصطناعي بيشتغل على Cloudflare Worker حقيقي.', 'The AI helper runs on a real Cloudflare Worker.')}</li>

                </ul>
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-ink">{t('لسه ناقص', 'Still missing')}</h3>
                <ul className="mt-2 space-y-2 text-sm leading-relaxed text-muted">
                  <li>{t('مفيش سيرفر مشترك: حسابين على جهازين مختلفين مش بيشوفوا بعض.', 'There is no shared server: two accounts on two devices do not see each other.')}</li>
                  <li>{t('مفيش مكالمات ولا بث مباشر، ولا تنبيهات والتطبيق مقفول.', 'No calls or live video, and no alerts while the app is closed.')}</li>

                </ul>
              </div>
            </div>
          </div>
        </section>

        <section id="screenshots" className="scroll-mt-20 py-14">
          <div className="mx-auto max-w-6xl px-4">
            <p className="eyebrow">{t('من جوه التطبيق', 'Inside the app')}</p>
            <h2 className="display mt-2 text-3xl text-ink">{t('شكل الصفحات على الكمبيوتر والموبايل', 'How the pages look on desktop and mobile')}</h2>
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

        <section id="demo" className="scroll-mt-20 border-t border-line/70 py-14">
          <div className="mx-auto grid max-w-6xl items-center gap-6 px-4 md:grid-cols-[1.1fr_0.9fr]">
            <div>
              <h2 className="display text-3xl text-ink">{t('عايز تبص الأول؟', 'Want to look first?')}</h2>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted">
                {t('فيه حساب جاهز بيديك كل حاجة من غير ما تعمل حساب. بياناته على جهازك لوحده، ومش بتتمسح لما تدخل أو تخرج.',
                  'There is a ready account that gives you everything without making one. Its data stays on your device and is never erased when you sign in or out.')}
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <Link to="/login" className="btn-primary px-5 py-3 text-base">{t('افتح الحساب الجاهز', 'Open the ready account')}</Link>
                <Link to="/register" className="btn-outline px-5 py-3 text-base">{t('أو اعمل حساب', 'Or make an account')}</Link>
              </div>
            </div>
            <div className="rounded-xl border border-dashed border-line bg-surface p-4">
              <p className="text-xs font-bold text-muted">{t('الحساب الجاهز', 'The ready account')}</p>
              <p className="mt-1 text-sm text-ink" dir="ltr">ahmed@tawasol.com · 123456</p>
              <p className="mt-3 text-xs leading-relaxed text-muted">
                {t('نفس الحساب اللي كان موجود من أول يوم، وبياناته زي ما هي.', 'The same account that has always been there, with its data untouched.')}
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-surface py-6">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 text-center text-xs text-muted sm:flex-row">
          <Logo compact />
          <p>{t('تواصل ©', 'Tawasol ©')} {new Date().getFullYear()}</p>
          <p>{t('مشروع واجهة أمامية', 'A front-end project')}</p>
        </div>
      </footer>
    </div>
  )
}
