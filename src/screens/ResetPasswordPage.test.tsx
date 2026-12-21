import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const auth = vi.hoisted(() => ({
  configured: true,
  opened: true,
  open: vi.fn(),
  update: vi.fn(),
  logout: vi.fn(),
  navigate: vi.fn(),
  toast: vi.fn(),
}))

vi.mock('@/services/auth.server', () => ({
  serverAuthConfigured: () => auth.configured,
  openRecoverySession: (params: unknown) => auth.open(params),
  updateServerPassword: (password: string) => auth.update(password),
}))
vi.mock('@/services/auth.service', () => ({ logout: () => auth.logout() }))
vi.mock('@/context/LanguageContext', () => ({ useLanguage: () => ({ t: (ar: string) => ar }) }))
vi.mock('@/context/ToastContext', () => ({ useToast: () => ({ toast: auth.toast }) }))
vi.mock('react-router-dom', () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
  useNavigate: () => auth.navigate,
}))

const ResetPasswordPage = (await import('./ResetPasswordPage')).default

let root: Root
let host: HTMLDivElement

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  auth.configured = true
  auth.opened = true
  auth.open.mockReset().mockImplementation(async () => auth.opened)
  auth.update.mockReset().mockResolvedValue(undefined)
  auth.logout.mockReset()
  auth.navigate.mockReset()
  auth.toast.mockReset()
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.restoreAllMocks()
})

async function renderPage() {
  await act(async () => root.render(<ResetPasswordPage />))
  await act(async () => { await Promise.resolve() })
}

async function type(selector: string, value: string) {
  const input = document.querySelector<HTMLInputElement>(selector)!
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
  await act(async () => {
    setter.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

async function submit() {
  const form = document.querySelector('form')!
  await act(async () => {
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await Promise.resolve()
  })
}

describe('the reset-password page', () => {
  it('says the link is invalid on a build with no server, without trying to open it', async () => {
    auth.configured = false
    await renderPage()

    expect(document.body.textContent).toContain('اللينك ده مش صالح أو انتهت صلاحيته')
    expect(auth.open).not.toHaveBeenCalled()
    expect(document.querySelector('form')).toBeNull()
  })

  it('opens the recovery link and then takes the new password', async () => {
    const replaceState = vi.spyOn(window.history, 'replaceState')
    await renderPage()

    expect(auth.open).toHaveBeenCalledTimes(1)
    expect(document.querySelector('#reset-new-password')).not.toBeNull()
    // The single-use tokens must not stay in the address bar.
    expect(replaceState).toHaveBeenCalledWith(null, '', window.location.pathname)
  })

  it('refuses an expired link', async () => {
    auth.opened = false
    await renderPage()

    expect(document.body.textContent).toContain('اللينك ده مش صالح أو انتهت صلاحيته')
    expect(document.querySelector('#reset-new-password')).toBeNull()
  })

  it('does not send a short password or a mismatched confirmation', async () => {
    await renderPage()

    await type('#reset-new-password', 'short')
    await type('#reset-confirm-password', 'short')
    await submit()
    expect(document.body.textContent).toContain('كلمة المرور ٨ أحرف على الأقل')

    await type('#reset-new-password', 'StrongPass1!')
    await type('#reset-confirm-password', 'StrongPass2!')
    await submit()
    expect(document.body.textContent).toContain('تأكيد كلمة المرور غير مطابق')
    expect(auth.update).not.toHaveBeenCalled()
  })

  it('changes the password, signs out and sends the visitor to sign in again', async () => {
    await renderPage()

    await type('#reset-new-password', 'StrongPass1!')
    await type('#reset-confirm-password', 'StrongPass1!')
    await submit()

    expect(auth.update).toHaveBeenCalledWith('StrongPass1!')
    expect(auth.logout).toHaveBeenCalled()
    expect(auth.toast).toHaveBeenCalled()
    expect(auth.navigate).toHaveBeenCalledWith('/login', { replace: true })
  })

  it('shows the server message when the password cannot be changed', async () => {
    auth.update.mockRejectedValue(new Error('كلمة المرور ضعيفة'))
    await renderPage()

    await type('#reset-new-password', 'StrongPass1!')
    await type('#reset-confirm-password', 'StrongPass1!')
    await submit()

    expect(document.body.textContent).toContain('كلمة المرور ضعيفة')
    expect(auth.navigate).not.toHaveBeenCalled()
  })
})
