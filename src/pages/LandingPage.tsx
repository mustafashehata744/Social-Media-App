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

  const onServer = [
    t('حساب بكلمة مرور، وبتدخل فورًا من غير تأكيد بريد', 'An account with a password, and you are in at once, no email confirmation'),
    t('منشورات نصية، وكل منشور بتختار مين يشوفه: أصدقاؤك أو أنت بس', 'Text posts, each one set to friends or to you alone'),
    t('طلب صداقة بكود تواصل، وقبول أو رفض من الطرف التاني', 'Friend requests by contact code, accepted or declined by the other person'),
    t('محادثة نصية مع أي صديق مقبول، والرسالة بتظهر عنده على طول', 'A text chat with any accepted friend, and new messages show up for them right away'),
    t('إشعارات جوه التطبيق للرسائل والطلبات', 'In-app notifications for messages and requests'),
    t('إعلانات سوق وإيفنتات للأصدقاء، وردك على الإيفنت بيظهر لك وحدك', 'Marketplace listings and events for friends, with RSVPs only you can see'),
  ]

  const inBrowser = [
    t('تفاعلات وتعليقات (منها التعليقات الصوتية) وقصص', 'Reactions, comments (voice ones too) and stories'),
    t('متابعة وكتم، محفوظات، مسودات ومنشورات مجدولة', 'Follow and mute, saved posts, drafts and scheduled posts'),
    t('بلاغات ولوحة إدارة، توثيق، إنجازات وذكريات', 'Reports and an admin view, verification, achievements and memories'),
    t('تصدير بياناتك وحذف حساب الديمو', 'Exporting your data and deleting the demo account'),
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
          <Link to="/login" className="btn-ghost hidden lg:inline-flex">{t('الديمو', 'Demo')}</Link>
          <Link to="/account/login" className="btn-ghost hidden sm:inline-flex">{t('تسجيل الدخول', 'Sign in')}</Link>
          <Link to="/account/register" className="btn-primary shrink-0 !px-2.5">{t('حساب جديد', 'Sign up')}</Link>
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
                {t('تواصل تطبيق اجتماعي بواجهة عربية. بتعمل حساب، بتنشر، بتضيف أصحاب، وبتتكلم معاهم في محادثة — والبيانات على السيرفر، فتفتح من أي جهاز وتلاقي كل حاجة زي ما سبتها.',
                  'Tawasol is a social app with an Arabic interface. You make an account, post, add friends and talk to them in a chat. The data lives on a server, so you open it from any device and everything is where you left it.')}
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link to="/account/register" className="btn-primary px-5 py-3 text-base">
                  {t('اعمل حساب', 'Make an account')} <ArrowLeft size={17} />
                </Link>
                <Link to="/account/login" className="btn-outline px-5 py-3 text-base">{t('عندي حساب', 'I have an account')}</Link>
              </div>
              <p className="mt-4 max-w-lg text-xs leading-relaxed text-muted">
                {t('الحسابات هنا حسابات تجريبية على مشروع تجريبي: مفيش إيميلات بتتبعت، والبيانات مش مشفرة من طرف لطرف. متحطش بيانات حقيقية أو حساسة.',
                  'These are demo accounts on a demo project: no emails are sent, and the data is not end-to-end encrypted. Do not put real or sensitive details in them.')}
              </p>
            </div>

            <div className="rounded-xl border border-line bg-surface p-5">
              <h2 className="text-sm font-extrabold text-ink">{t('اللي بتعمله بعد ما تدخل', 'What you do once you are in')}</h2>
              <ol className="mt-4 space-y-3 text-sm text-ink">
                {[
                  t('انشر منشور واختار مين يشوفه.', 'Post something and pick who sees it.'),
                  t('ابعت كود التواصل بتاعك لصاحبك، وهو يبعتلك طلب صداقة.', 'Send your contact code to a friend; they send you a request.'),
                  t('اقبل الطلب، وشوفوا منشورات بعض، وافتحوا محادثة.', 'Accept it, see each other’s posts, and open a chat.'),
                  t('حط إعلان في السوق أو إيفنت، وأصحابك بس هما اللي يشوفوه.', 'List something in the marketplace or post an event; only your friends see it.'),
                ].map((line, index) => (
                  <li key={line} className="flex gap-3">
                    <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full border border-line text-xs font-bold text-muted">{index + 1}</span>
                    <span className="leading-relaxed">{line}</span>
                  </li>
                ))}
              </ol>
              <p className="mt-5 border-t border-line pt-4 text-xs leading-relaxed text-muted">
                {t('فيه كمان ديمو كامل على المتصفح، لو عايز تبص من غير ما تعمل حساب.', 'There is also a full browser demo if you want to look around without an account.')}
              </p>
            </div>
          </div>
        </section>

        <section id="features" className="scroll-mt-20 py-14">
          <div className="mx-auto max-w-6xl px-4">
            <p className="eyebrow">{t('اللي شغال دلوقتي', 'What works right now')}</p>
            <h2 className="display mt-2 text-3xl text-ink">{t('حاجتين مختلفتين، ومكتوبين بصراحة', 'Two different things, said plainly')}</h2>
            <div className="mt-8 grid gap-8 md:grid-cols-[1.2fr_0.8fr]">
              <div>
                <h3 className="text-lg font-extrabold text-ink">{t('على السيرفر، لحساب حقيقي', 'On the server, for a real account')}</h3>
                <p className="mt-1 text-sm text-muted">
                  {t('الخصوصية هنا مفروضة على السيرفر نفسه، يعني حتى لو حد عبث في المتصفح مش هيشوف حاجة مش من حقه.',
                    'Privacy here is enforced by the server itself, so tampering with the browser does not reveal anything a person should not see.')}
                </p>
                <ul className="mt-4 space-y-2.5">
                  {onServer.map((line) => (
                    <li key={line} className="flex gap-2.5 text-sm leading-relaxed text-ink">
                      <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                      {line}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-xl border border-line bg-surface-2/60 p-5">
                <h3 className="text-lg font-extrabold text-ink">{t('في المتصفح، في الديمو', 'In the browser, in the demo')}</h3>
                <p className="mt-1 text-sm text-muted">
                  {t('دي شغالة ببيانات على جهازك، فمش بتنتقل بين الأجهزة.', 'These run on data stored on your device, so they do not move between devices.')}
                </p>
                <ul className="mt-4 space-y-2.5">
                  {inBrowser.map((line) => (
                    <li key={line} className="flex gap-2.5 text-sm leading-relaxed text-ink">
                      <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-muted/60" />
                      {line}
                    </li>
                  ))}
                </ul>
                <Link to="/login" className="link mt-5 inline-block text-sm">{t('افتح الديمو ←', 'Open the demo ←')}</Link>
              </div>
            </div>
          </div>
        </section>

        <section id="honest" className="scroll-mt-20 border-y border-line/70 bg-surface/60 py-14">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 md:grid-cols-[0.9fr_1.1fr]">
            <div>
              <p className="eyebrow">{t('بصراحة', 'Straight answer')}</p>
              <h2 className="display mt-2 text-3xl text-ink">{t('إيه اللي حقيقي وإيه اللي لسه ناقص', 'What is real, and what is still missing')}</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                {t('المشروع ده مشروع واجهة أمامية، والباك إند بتاعه Supabase. الحاجات اللي مش جاهزة مكتوبة هنا بدل ما تسيبك تكتشفها بنفسك.',
                  'This is a front-end project with a Supabase backend. The parts that are not ready are written here instead of leaving you to find them.')}
              </p>
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <h3 className="text-sm font-extrabold text-ink">{t('حقيقي', 'Real')}</h3>
                <ul className="mt-2 space-y-2 text-sm leading-relaxed text-muted">
                  <li>{t('الحساب والمنشورات والأصدقاء والمحادثة على السيرفر.', 'Accounts, posts, friends and chat on the server.')}</li>
                  <li>{t('الخصوصية متطبقة بـ Row Level Security في قاعدة البيانات.', 'Privacy enforced with Row Level Security in the database.')}</li>
                  <li>{t('الرسائل بتوصل لحظيًا بين جهازين مفتوحين.', 'Messages arrive live between two open devices.')}</li>
                </ul>
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-ink">{t('لسه ناقص', 'Still missing')}</h3>
                <ul className="mt-2 space-y-2 text-sm leading-relaxed text-muted">
                  <li>{t('مفيش رفع صور أو فيديو، ولا مكالمات ولا بث.', 'No photo or video uploads, no calls, no live video.')}</li>
                  <li>{t('مفيش دفع ولا إعلانات مدفوعة، ومفيش تنبيهات إيميل أو push.', 'No payments or paid listings, and no email or push alerts.')}</li>
                  <li>{t('البحث والمسودات والذكريات لسه في الديمو بس.', 'Search, drafts and memories are still demo-only.')}</li>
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
                {t('الديمو بيفتح بحساب جاهز وبيديك كل المزايا اللي بتشتغل في المتصفح، وبياناته بتتحفظ على جهازك لوحده. مش بيلمس حسابك الحقيقي، ومش بيتمسح لما تدخل أو تخرج.',
                  'The demo opens with a ready account and gives you everything that runs in the browser. Its data stays on your device, separate from a real account, and it is never erased when you sign in or out.')}
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <Link to="/login" className="btn-primary px-5 py-3 text-base">{t('افتح الديمو', 'Open the demo')}</Link>
                <Link to="/account/register" className="btn-outline px-5 py-3 text-base">{t('أو اعمل حساب حقيقي', 'Or make a real account')}</Link>
              </div>
            </div>
            <div className="rounded-xl border border-dashed border-line bg-surface p-4">
              <p className="text-xs font-bold text-muted">{t('حساب الديمو', 'The demo account')}</p>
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
          <p>{t('مشروع واجهة أمامية، والباك إند Supabase', 'A front-end project, with Supabase behind it')}</p>
        </div>
      </footer>
    </div>
  )
}
