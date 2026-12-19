import type { Metadata, Viewport } from 'next'
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/inter/latin-600.css'
import '@fontsource/inter/latin-700.css'
import '@fontsource/inter/latin-800.css'
import '@fontsource/tajawal/arabic-400.css'
import '@fontsource/tajawal/arabic-500.css'
import '@fontsource/tajawal/arabic-700.css'
import '@fontsource/tajawal/arabic-800.css'
import '@fontsource/tajawal/latin-400.css'
import '@fontsource/tajawal/latin-500.css'
import '@fontsource/tajawal/latin-700.css'
import '@fontsource/tajawal/latin-800.css'
import '@/index.css'
import Providers from './providers'
import Bootstrap from './bootstrap'
import AIChatWidget from '@/components/ai/AIChatWidget'

export const metadata: Metadata = {
  title: 'Vynk — تواصل مع من تحب',
  description: 'Vynk — منصة اجتماعية عربية تجمعك بأحبائك وأصدقائك: شارك المنشورات، وتحدث مع أصدقائك، واكتشف ما يهمك.',
  manifest: '/Social-Media-App/manifest.webmanifest',
  icons: { icon: '/Social-Media-App/icons/icon.svg', apple: '/Social-Media-App/icons/apple-touch-icon.png' },
}

export const viewport: Viewport = { themeColor: '#6366F1' }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <body>
        <Providers>
          <Bootstrap />
          {children}
          <AIChatWidget />
        </Providers>
      </body>
    </html>
  )
}
