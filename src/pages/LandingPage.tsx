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
    t('منشورات وتفاعلات وتعليقات، ومنها التعليقات الصوتية', 'Posts, reactions and comments, voice comments included'),
    t('قصص بتختفي بعد ٢٤ ساعة، واستطلاعات', 'Stories that expire after 24 hours, and polls'),
    t('أصدقاء وطلبات، متابعة وكتم', 'Friends and requests, follow and mute'),
    t('محادثات وإشعارات جوه التطبيق', 'Conversations and in-app notifications'),
    t('سوق وإيفنتات بردود RSVP', 'A marketplace, and events with RSVPs'),
    t('محفوظات ومسودات ومنشورات مجدولة، وبحث وهاشتاجات', 'Saved posts, drafts and scheduled posts, plus search and hashtags'),
    t('بلاغات ولوحة إدارة، توثيق، إنجازات وذكريات', 'Reports and an admin view, verification, achievements and memories'),
    t('تصدير بياناتك وحذف حسابك، ووضع داكن، وتثبيت التطبيق', 'Exporting your data, deleting your account, dark mode, and installing the app'),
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
          <div className="mx-auto grid max-w-6xl items-start gap-10 px-4 py-14 md:py-20 lg:grid-cols-[1.15fr_0.85fr] lg:gap-14">
            <div>
              <p className="eyebrow">{t('تطبيق اجتماعي عربي', 'An Arabic-first social app')}</p>
              <h1 className="display mt-3 text-4xl text-ink sm:text-5xl">
                {t('اكتب حاجة، وخلّي أصحابك يشوفوها', 'Write something. Your friends see it.')}
              </h1>
              <p className="mt-5 max-w-xl text-base leading-loose text-muted">
                {t('تواصل تطبيق اجتماعي بواجهة عربية كاملة: بتنشر، بتضيف أصحاب، وبتتكلم معاهم في محادثة. كل حاجة بتتحفظ في المتصفح اللي إنت فيه، فبتلاقيها زي ما سبتها كل ما ترجع من نفس الجهاز.',
                  'Tawasol is a social app with a full Arabic interface: you post, add friends and talk to them in a chat. Everything is stored in the browser you are using, so it is all where you left it whenever you come back on the same device.')}
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link to="/login" className="btn-primary px-5 py-3 text-base">
                  {t('افتح حساب تجريبي', 'Open a demo account')} <ArrowLeft size={17} />
                </Link>
                <Link to="/register" className="btn-outline px-5 py-3 text-base">{t('اعمل حساب', 'Make an account')}</Link>
              </div>
              <p className="mt-4 max-w-lg text-xs leading-relaxed text-muted">
                {t('دي نسخة ديمو: بياناتك على المتصفح ده بس، ومش بتنتقل بين الأجهزة. متحطش بيانات حقيقية أو حساسة.',
                  'This is a demo build: your data lives in this browser only and does not move between devices. Do not put real or sensitive details in it.')}
              </p>
            </div>

            <div className="rounded-xl border border-line bg-surface p-5">
              <h2 className="text-sm font-extrabold text-ink">{t('اللي بتعمله بعد ما تدخل', 'What you do once you are in')}</h2>
              <ol className="mt-4 space-y-3 text-sm text-ink">
                {[
                  t('انشر منشور، أو قصتك، أو استطلاع.', 'Post something, add a story, or start a poll.'),
                  t('ضيف أصحاب واقبل طلباتهم.', 'Add friends and accept their requests.'),
                  t('اتكلم معاهم في المحادثات، وتابع إشعاراتك.', 'Talk to them in messages, and keep up with your notifications.'),
                  t('حط إعلان في السوق أو إيفنت، وأصحابك هما اللي يشوفوه.', 'List something in the marketplace or post an event for your friends.'),
                ].map((line, index) => (
                  <li key={line} className="flex gap-3">
                    <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full border border-line text-xs font-bold text-muted">{index + 1}</span>
                    <span className="leading-relaxed">{line}</span>
                  </li>
                ))}
              </ol>
              <p className="mt-5 border-t border-line pt-4 text-xs leading-relaxed text-muted">
                {t('فيه حساب جاهز لو مش عايز تعمل واحد.', 'There is a ready account if you would rather not make one.')}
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
                  <li>{t('فيه اختبارات للواجهة وللرحلات الأساسية، وبتشتغل مع كل تعديل.', 'There are unit tests and browser journeys, and they run on every change.')}</li>
                </ul>
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-ink">{t('لسه ناقص', 'Still missing')}</h3>
                <ul className="mt-2 space-y-2 text-sm leading-relaxed text-muted">
                  <li>{t('مفيش سيرفر مشترك: حسابين على جهازين مختلفين مش بيشوفوا بعض.', 'There is no shared server: two accounts on two devices do not see each other.')}</li>
                  <li>{t('مفيش مكالمات ولا بث مباشر، ولا تنبيهات والتطبيق مقفول.', 'No calls or live video, and no alerts while the app is closed.')}</li>
                  <li>{t('الصور بتتحفظ في المتصفح، فمساحتها محدودة.', 'Images are stored in the browser, so their space is limited.')}</li>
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
