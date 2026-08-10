// ============================================================================
//  POST /api/auth/login
//  Authenticates user with username & password, sets session cookie.
// ============================================================================

import { NextRequest, NextResponse } from 'next/server'
import { findUserByUsername, verifyPassword, createSession } from '@/lib/auth'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { username, password } = body

    if (!username || !password) {
      return NextResponse.json(
        { error: 'نام کاربری و رمز عبور الزامی است' },
        { status: 400 }
      )
    }

    const user = await findUserByUsername(username)

    if (!user || !user.passwordHash) {
      return NextResponse.json(
        { error: 'نام کاربری یا رمز عبور اشتباه است' },
        { status: 401 }
      )
    }

    if (!user.isActive) {
      return NextResponse.json(
        { error: 'حساب کاربری غیرفعال است' },
        { status: 403 }
      )
    }

    const valid = await verifyPassword(password, user.passwordHash)
    if (!valid) {
      return NextResponse.json(
        { error: 'نام کاربری یا رمز عبور اشتباه است' },
        { status: 401 }
      )
    }

    const token = await createSession(user.userId, user.username, user.role)

    const response = NextResponse.json({
      userId: user.userId,
      username: user.username,
      fullName: user.fullName,
      role: user.role,
      organizationId: user.organizationId,
      organization: user.organization,
    })

    response.cookies.set('session', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 86400, // 24 hours
      path: '/',
    })

    return response
  } catch (error) {
    console.error('Login error:', error)
    return NextResponse.json(
      { error: 'خطا در ورود به سیستم' },
      { status: 500 }
    )
  }
}
