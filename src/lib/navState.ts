import { createContext } from 'react'

/** Shared navigation state, so a redirect can carry where the user came from. */
export interface NavState {
  from?: string
}

export interface NavStateValue {
  state: NavState | null
  setState: (state: NavState | null) => void
}

export const NavStateContext = createContext<NavStateValue>({
  state: null,
  setState: () => undefined,
})
