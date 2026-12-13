import { Outlet } from 'react-router-dom'
import { ShieldCheck, Users, MessageCircle, Globe2 } from 'lucide-react'
import Logo from '@/components/ui/Logo'
import LanguageToggle from '@/components/ui/LanguageToggle'
import ThemeToggle from '@/components/ui/ThemeToggle'
import { useLanguage } from '@/context/LanguageContext'

export default function AuthLayout() {
  const { t } = useLanguage()
  const highlights = [
    { icon: Users, text: t('طلبات صداقة بكود تواصل، وقبول من الطرف التاني', 'Friend requests by contact code, accepted by the other person') },
    { icon: MessageCircle, text: t('محادثة نصية بينك وبين أصحابك على أي جهاز', 'A text chat with your friends on any device') },
    { icon: ShieldCheck, text: t('الخصوصية مفروضة على السيرفر، مش في المتصفح', 'Privacy enforced on the server, not in the browser') },
    { icon: Globe2, text: t('واجهة عربية RTL كاملة، وإنجليزي بضغطة', 'A full Arabic RTL interface, and English in one click') },
  ]

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="flex flex-col">
        <header className="flex items-center justify-between px-5 py-5">
          <Logo />
          <div className="flex shrink-0 items-center gap-2"><LanguageToggle /><ThemeToggle /></div>
        </header>
        <main className="flex flex-1 items-center justify-center overflow-y-auto px-4 pb-12 pt-4">
          <div className="w-full max-w-md animate-fade-in"><Outlet /></div>
        </main>
      </div>

      <div className="relative hidden overflow-hidden bg-gradient-to-br from-sky-500 via-primary to-violet-700 p-12 text-white lg:flex lg:flex-col lg:justify-center">
        <div className="absolute -left-24 -top-24 h-80 w-80 rounded-full bg-white/10 blur-2xl" />
        <div className="absolute -bottom-32 -right-16 h-96 w-96 rounded-full bg-fuchsia-400/20 blur-3xl" />
        <div className="relative max-w-md">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-white/70">{t('تواصل', 'Tawasol')}</p>
          <h2 className="mt-4 text-4xl font-extrabold leading-tight">
            {t('حساب واحد،', 'One account,')}<br />{t('وكل أجهزتك', 'every device')}
          </h2>
          <p className="mt-4 text-base leading-relaxed text-white/85">
            {t('المنشورات والأصدقاء والمحادثة محفوظة على السيرفر، فتفتح من أي جهاز وتلاقي كل حاجة زي ما سبتها. والديمو القديم لسه شغال على المتصفح زي ما هو.', 'Posts, friends and chat live on the server, so you open it from any device and everything is where you left it. The original demo still runs in the browser exactly as before.')}
          </p>
          <div className="mt-10 space-y-4">
            {highlights.map(({ icon: Icon, text }) => (
              <div key={text} className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-white/15"><Icon size={19} /></span>
                <span className="text-sm font-medium text-white/90">{text}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
