'use client'

import React, { useEffect, useState } from 'react'
import { useAuthStore, AuthUser } from '@/lib/auth-store'
import LoginView, { LoginUserInfo } from '@/components/login-view'
import { Loader2 } from 'lucide-react'

// ---------------------------------------------------------------------------
// Auth Guard Component
// Checks if user is authenticated; shows LoginView or children.
// ---------------------------------------------------------------------------

interface AuthGuardProps {
  children: React.ReactNode
}

export default function AuthGuard({ children }: AuthGuardProps) {
  const { user, isAuthenticated, setUser, clearUser } = useAuthStore()
  const [checking, setChecking] = useState(true)

  // On mount, try to restore session from cookie
  useEffect(() => {
    async function checkSession() {
      try {
        const res = await fetch('/api/auth/me')
        if (res.ok) {
          const data = await res.json()
          setUser(data as AuthUser)
        } else {
          clearUser()
        }
      } catch {
        clearUser()
      } finally {
        setChecking(false)
      }
    }

    checkSession()
  }, [setUser, clearUser])

  // Handle successful login
  function handleLoginSuccess(userInfo: LoginUserInfo) {
    setUser(userInfo as AuthUser)
  }

  // Loading state while checking session
  if (checking) {
    return (
      <div
        className="min-h-screen flex items-center justify-center bg-background"
        dir="rtl"
      >
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
          <span className="text-sm text-muted-foreground">
            در حال بارگذاری...
          </span>
        </div>
      </div>
    )
  }

  // Not authenticated — show login
  if (!isAuthenticated || !user) {
    return <LoginView onSuccess={handleLoginSuccess} />
  }

  // Authenticated — render children
  return <>{children}</>
}
