// ============================================================================
//  GET /api/auth/me
//  Returns current session user info from the session cookie.
// ============================================================================

import { NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { db } from '@/lib/db'

export async function GET() {
  try {
    const session = await getSession()
    if (!session) {
      return NextResponse.json(
        { error: 'دسترسی غیرمجاز' },
        { status: 401 }
      )
    }

    const user = await db.user.findUnique({
      where: { userId: session.userId },
      select: {
        userId: true,
        username: true,
        fullName: true,
        role: true,
        organizationId: true,
        isActive: true,
        organization: {
          select: {
            organizationId: true,
            organizationName: true,
            organizationCode: true,
            hierarchyPath: true,
          },
        },
      },
    })

    if (!user || !user.isActive) {
      return NextResponse.json(
        { error: 'حساب کاربری غیرفعال است' },
        { status: 403 }
      )
    }

    return NextResponse.json({
      userId: user.userId,
      username: user.username,
      fullName: user.fullName,
      role: user.role,
      organizationId: user.organizationId,
      organization: user.organization,
    })
  } catch (error) {
    console.error('Auth me error:', error)
    return NextResponse.json(
      { error: 'خطا در دریافت اطلاعات کاربر' },
      { status: 500 }
    )
  }
}
