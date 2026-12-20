/**
 * Session lifetime helpers.
 *
 * A real account's identity is cached in local storage so a reload does not
 * flash the login screen, but that cache is not a session: the Supabase session
 * is what lets the server answer. When the two disagree the app has to sign the
 * visitor out and say so in plain words, never echo a server error.
 */

/** Fired when a server call comes back unauthenticated while the tab is open. */
export const SESSION_LOST_EVENT = 'vynk:session-lost'

const EXPIRED_KEY = 'vynk:session-expired'

/** Remembers that the visitor was signed in and the session is now gone. */
export function markSessionExpired(): void {
  try {
    window.sessionStorage.setItem(EXPIRED_KEY, '1')
  } catch {
    // Private mode without storage: the login page simply stays quiet.
  }
}

/** Reads the flag once, so the line shows on arrival and not on every render. */
export function consumeSessionExpired(): boolean {
  try {
    const flagged = window.sessionStorage.getItem(EXPIRED_KEY) === '1'
    if (flagged) window.sessionStorage.removeItem(EXPIRED_KEY)
    return flagged
  } catch {
    return false
  }
}

/** Tells the app shell to drop the cached account and go to the login page. */
export function announceSessionLost(): void {
  markSessionExpired()
  try {
    window.dispatchEvent(new Event(SESSION_LOST_EVENT))
  } catch {
    // No window (prerender): nothing to notify.
  }
}
