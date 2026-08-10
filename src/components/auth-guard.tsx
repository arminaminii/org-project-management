'use client'

import React, { useEffect, useState } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { useAuthStore, AuthUser } from '@/lib/auth-store'
import { Loader2 } from 'lucide-react'

// ---------------------------------------------------------------------------
// Auth Guard — wraps the app, checks authentication, redirects to /login
// ---------------------------------------------------------------------------

interface AuthGuardProps {
  children: React.ReactNode
}

export default function AuthGuard({ children }: AuthGuardProps) {
  const { user, isAuthenticated, setUser, clearUser } = useAuthStore()
  const router = useRouter()
  const pathname = usePathname()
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

  // Redirect logic
  useEffect(() => {
    if (checking) return

    // If not authenticated and not on login page, redirect to login
    if (!isAuthenticated && pathname !== '/login') {
      router.replace('/login')
    }

    // If authenticated and on login page, redirect to home
    if (isAuthenticated && pathname === '/login') {
      router.replace('/')
    }
  }, [checking, isAuthenticated, pathname, router])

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

  // Not authenticated — only show login page content
  if (!isAuthenticated) {
    // If we're on /login, show children (login page)
    if (pathname === '/login') {
      return <>{children}</>
    }
    // Otherwise, don't render anything (redirect is in progress)
    return null
  }

  // Authenticated — render children normally
  return <>{children}</>
}
