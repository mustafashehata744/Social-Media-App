'use client'

import { useState, type ReactNode } from 'react'
import { ThemeProvider } from '@/context/ThemeContext'
import { AuthProvider } from '@/context/AuthContext'
import { ToastProvider } from '@/context/ToastContext'
import { LanguageProvider } from '@/context/LanguageContext'
import ErrorBoundary from '@/components/ui/ErrorBoundary'
import { NavStateProvider } from '@/lib/router'

export default function Providers({ children }: { children: ReactNode }) {
  const [navState, setNavState] = useState<{ from?: string } | null>(null)
  return (
    <ThemeProvider>
      <AuthProvider>
        <LanguageProvider>
          <ToastProvider>
            <ErrorBoundary>
              <NavStateProvider value={{ state: navState, setState: setNavState }}>{children}</NavStateProvider>
            </ErrorBoundary>
          </ToastProvider>
        </LanguageProvider>
      </AuthProvider>
    </ThemeProvider>
  )
}
