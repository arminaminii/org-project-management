import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { canCreate, canEdit, canDelete, canView } from '@/lib/rbac'

// ============================================================================
// GET /api/users — List users with optional search/filter
// ============================================================================
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const search = searchParams.get('search') ?? ''
    const role = searchParams.get('role') ?? ''
    const isActive = searchParams.get('isActive')
    const page = parseInt(searchParams.get('page') ?? '1', 10)
    const limit = parseInt(searchParams.get('limit') ?? '20', 10)

    // RBAC check — must have view permission
    const userRole = searchParams.get('_role') ?? 'VIEWER'
    if (!canView(userRole as any)) {
      return NextResponse.json({ error: 'شما اجازه مشاهده کاربران را ندارید' }, { status: 403 })
    }

    // Build where clause
    const where: any = { deletedAt: null }
    if (search) {
      where.OR = [
        { username: { contains: search } },
        { fullName: { contains: search } },
        { email: { contains: search } },
      ]
    }
    if (role) {
      where.role = role
    }
    if (isActive !== null && isActive !== undefined && isActive !== '') {
      where.isActive = isActive === 'true'
    }

    const [users, total] = await Promise.all([
      db.user.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          organization: {
            select: {
              organizationId: true,
              organizationName: true,
              organizationCode: true,
            },
          },
        },
      }),
      db.user.count({ where }),
    ])

    return NextResponse.json({
      items: users.map((u) => ({
        userId: u.userId,
        username: u.username,
        fullName: u.fullName,
        email: u.email,
        role: u.role,
        organizationId: u.organizationId,
        organization: u.organization
          ? {
              organizationId: u.organization.organizationId,
              organizationName: u.organization.organizationName,
              organizationCode: u.organization.organizationCode,
            }
          : null,
        isActive: u.isActive,
        createdAt: u.createdAt.toISOString(),
        updatedAt: u.updatedAt?.toISOString() ?? null,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    })
  } catch (error) {
    console.error('Users list API error:', error)
    return NextResponse.json({ error: 'Failed to fetch users' }, { status: 500 })
  }
}

// ============================================================================
// POST /api/users — Create a new user
// ============================================================================
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()

    // RBAC check
    const userRole = body._role as string | undefined
    if (!canCreate(userRole as any)) {
      return NextResponse.json({ error: 'شما اجازه ایجاد کاربر ندارید' }, { status: 403 })
    }

    // Validate required fields
    if (!body.username) {
      return NextResponse.json({ error: 'نام کاربری الزامی است' }, { status: 400 })
    }

    // Check if username already exists
    const existing = await db.user.findUnique({
      where: { username: body.username },
    })
    if (existing) {
      return NextResponse.json({ error: 'نام کاربری تکراری است' }, { status: 409 })
    }

    // Check if email already exists
    if (body.email) {
      const existingEmail = await db.user.findUnique({
        where: { email: body.email },
      })
      if (existingEmail) {
        return NextResponse.json({ error: 'ایمیل تکراری است' }, { status: 409 })
      }
    }

    // Create user
    const user = await db.user.create({
      data: {
        username: body.username,
        fullName: body.fullName ?? null,
        email: body.email ?? null,
        passwordHash: body.passwordHash ?? null,
        role: body.role ?? 'VIEWER',
        organizationId: body.organizationId ?? null,
        isActive: body.isActive ?? true,
      },
      include: {
        organization: {
          select: {
            organizationId: true,
            organizationName: true,
            organizationCode: true,
          },
        },
      },
    })

    return NextResponse.json({
      userId: user.userId,
      username: user.username,
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      organizationId: user.organizationId,
      organization: user.organization,
      isActive: user.isActive,
      createdAt: user.createdAt.toISOString(),
    }, { status: 201 })
  } catch (error) {
    console.error('User create API error:', error)
    return NextResponse.json({ error: 'Failed to create user' }, { status: 500 })
  }
}
