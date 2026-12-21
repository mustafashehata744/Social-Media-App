import type { ReactNode } from 'react'
import Logo from '@/components/ui/Logo'
import ServerStatusNotice from '@/components/system/ServerStatusNotice'
import DemoSessionNotice from '@/components/system/DemoSessionNotice'
import LanguageToggle from '@/components/ui/LanguageToggle'
import ThemeToggle from '@/components/ui/ThemeToggle'

export default function AuthLayout({ children }: { children?: ReactNode }) {
  return (
    <div className="min-h-screen">
      <div className="flex flex-col">
        <header className="flex items-center justify-between px-5 py-5">
          <Logo />
          <div className="flex shrink-0 items-center gap-2"><LanguageToggle /><ThemeToggle /></div>
        </header>
        <main className="flex flex-1 items-center justify-center overflow-y-auto px-4 pb-12 pt-4">
          <div className="w-full max-w-md animate-fade-in">
            <ServerStatusNotice />
            <DemoSessionNotice />
            {children}
          </div>
        </main>
      </div>

    </div>
  )
}
