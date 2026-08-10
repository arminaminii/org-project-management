'use client'

import React, { useState } from 'react'
import { Building2, LogIn, Loader2, AlertCircle } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface LoginViewProps {
  onSuccess: (user: LoginUserInfo) => void
}

export interface LoginUserInfo {
  userId: number
  username: string
  fullName: string | null
  role: string
  organizationId: number | null
  organization?: {
    organizationId: number
    organizationName: string
    hierarchyPath?: string | null
  } | null
}

// ---------------------------------------------------------------------------
// Login View Component
// ---------------------------------------------------------------------------

export default function LoginView({ onSuccess }: LoginViewProps) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)

    if (!username.trim() || !password.trim()) {
      setError('نام کاربری و رمز عبور الزامی است')
      return
    }

    setLoading(true)

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      })

      const data = await res.json()

      if (!res.ok) {
        setError(data.error || 'خطا در ورود به سیستم')
        return
      }

      onSuccess(data as LoginUserInfo)
    } catch {
      setError('خطا در اتصال به سرور')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div
      className="min-h-screen flex items-center justify-center bg-gradient-to-br from-background via-background to-primary/5 p-4"
      dir="rtl"
    >
      <Card className="w-full max-w-md shadow-xl border-border/50">
        <CardHeader className="text-center pb-2">
          {/* Logo Area */}
          <div className="mx-auto mb-4 w-16 h-16 rounded-2xl bg-primary flex items-center justify-center shadow-lg">
            <Building2 className="w-9 h-9 text-primary-foreground" />
          </div>
          <CardTitle className="text-2xl font-bold">
            سیستم مدیریت پروژه
          </CardTitle>
          <CardDescription className="text-base mt-1">
            سامانه بیمه ایران
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Error Message */}
            {error && (
              <div className="flex items-center gap-2 p-3 rounded-lg bg-destructive/10 text-destructive text-sm">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Username Field */}
            <div className="space-y-2">
              <Label htmlFor="username" className="text-sm font-medium">
                نام کاربری
              </Label>
              <Input
                id="username"
                type="text"
                placeholder="نام کاربری خود را وارد کنید"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                disabled={loading}
                autoComplete="username"
                className="text-base"
                dir="ltr"
              />
            </div>

            {/* Password Field */}
            <div className="space-y-2">
              <Label htmlFor="password" className="text-sm font-medium">
                رمز عبور
              </Label>
              <Input
                id="password"
                type="password"
                placeholder="رمز عبور خود را وارد کنید"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={loading}
                autoComplete="current-password"
                className="text-base"
                dir="ltr"
              />
            </div>

            {/* Submit Button */}
            <Button
              type="submit"
              className="w-full text-base h-11"
              disabled={loading}
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin ml-2" />
                  در حال ورود...
                </>
              ) : (
                <>
                  <LogIn className="w-4 h-4 ml-2" />
                  ورود به سیستم
                </>
              )}
            </Button>

            {/* Help Text */}
            <p className="text-xs text-center text-muted-foreground mt-3">
              در صورت فراموشی رمز عبور، با مدیر سیستم تماس بگیرید
            </p>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
