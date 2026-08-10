// ============================================================================
//  Authentication Utilities
//  Simple session-based auth using cookies + SHA-256 password hashing
// ============================================================================

import { db } from '@/lib/db'
import { cookies } from 'next/headers'

// ---------------------------------------------------------------------------
// Password Hashing (Web Crypto API – available in Node 18+)
// ---------------------------------------------------------------------------

export async function hashPassword(password: string): Promise<string> {
  const encoder = new TextEncoder()
  const data = encoder.encode(password)
  const hashBuffer = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

export async function verifyPassword(
  password: string,
  hash: string
): Promise<boolean> {
  const passwordHash = await hashPassword(password)
  return passwordHash === hash
}

// ---------------------------------------------------------------------------
// Session Token Management
// ---------------------------------------------------------------------------

export interface SessionData {
  userId: number
  username: string
  role: string
  exp: number
}

export async function createSession(
  userId: number,
  username: string,
  role: string
): Promise<string> {
  const payload: SessionData = {
    userId,
    username,
    role,
    exp: Date.now() + 86400000, // 24 hours
  }
  const token = Buffer.from(JSON.stringify(payload)).toString('base64')
  return token
}

export async function getSession(): Promise<{
  userId: number
  username: string
  role: string
} | null> {
  try {
    const cookieStore = await cookies()
    const token = cookieStore.get('session')?.value
    if (!token) return null

    const data: SessionData = JSON.parse(
      Buffer.from(token, 'base64').toString()
    )
    if (data.exp < Date.now()) return null

    return { userId: data.userId, username: data.username, role: data.role }
  } catch {
    return null
  }
}

// ---------------------------------------------------------------------------
// User Lookup (for login)
// ---------------------------------------------------------------------------

export async function findUserByUsername(username: string) {
  return db.user.findUnique({
    where: { username },
    select: {
      userId: true,
      username: true,
      fullName: true,
      role: true,
      passwordHash: true,
      isActive: true,
      organizationId: true,
      organization: {
        select: {
          organizationId: true,
          organizationName: true,
          hierarchyPath: true,
        },
      },
    },
  })
}
