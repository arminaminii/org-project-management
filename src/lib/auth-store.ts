import { create } from 'zustand'

// ---------------------------------------------------------------------------
// Auth Store — manages client-side authentication state
// ---------------------------------------------------------------------------

export interface AuthUser {
  userId: number
  username: string
  fullName: string | null
  role: string
  organizationId: number | null
  organization?: {
    organizationId: number
    organizationName: string
    organizationCode?: string
    hierarchyPath?: string | null
  } | null
}

interface AuthState {
  user: AuthUser | null
  isAuthenticated: boolean
  setUser: (user: AuthUser) => void
  clearUser: () => void
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isAuthenticated: false,
  setUser: (user) => set({ user, isAuthenticated: true }),
  clearUser: () => set({ user: null, isAuthenticated: false }),
}))
