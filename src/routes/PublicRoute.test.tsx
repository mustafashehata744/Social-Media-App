import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

const mocks = vi.hoisted(() => ({
  user: null as { id: string; name: string } | null,
  serverMode: false,
}))

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ user: mocks.user, loading: false }),
}))
vi.mock('@/services/auth.service', () => ({
  isServerMode: () => mocks.serverMode,
}))
// The app's router module is a thin adapter; the guard only needs these two.
vi.mock('react-router-dom', () => ({
  Navigate: ({ to }: { to: string }) => <p>{`redirect:${to}`}</p>,
  useLocation: () => ({ pathname: '/login', search: '', state: null }),
}))

import PublicRoute from './PublicRoute'

describe('PublicRoute', () => {
  beforeEach(() => {
    mocks.user = null
    mocks.serverMode = false
  })

  it('lets a signed-out visitor open the page', () => {
    render(<PublicRoute allowDemo><p>login-form</p></PublicRoute>)
    expect(screen.getByText('login-form')).toBeTruthy()
  })

  it('keeps the sign-in page reachable while the browser demo is open', () => {
    mocks.user = { id: 'u1', name: 'أحمد' }
    render(<PublicRoute allowDemo><p>login-form</p></PublicRoute>)
    expect(screen.getByText('login-form')).toBeTruthy()
  })

  it('sends a demo visitor away from pages that do not allow the demo', () => {
    mocks.user = { id: 'u1', name: 'أحمد' }
    render(<PublicRoute><p>landing</p></PublicRoute>)
    expect(screen.getByText('redirect:/feed')).toBeTruthy()
  })

  it('still sends a real account to the feed', () => {
    mocks.user = { id: 'acc-1', name: 'Real' }
    mocks.serverMode = true
    render(<PublicRoute allowDemo><p>login-form</p></PublicRoute>)
    expect(screen.getByText('redirect:/feed')).toBeTruthy()
  })
})
