import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { canEdit, canDelete } from '@/lib/rbac'
import { assignableRoles, hasPermission, Role } from '@/lib/rbac'
import { logAudit, diffObjects } from '@/lib/audit'

// ============================================================================
// PATCH /api/users/[id] — Update a user
// ============================================================================
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const userId = parseInt(id, 10)
    if (isNaN(userId)) {
      return NextResponse.json({ error: 'Invalid user ID' }, { status: 400 })
    }

    const body = await request.json()

    // RBAC check
    const currentUserRole = body._role as string | undefined
    if (!canEdit(currentUserRole as any)) {
      return NextResponse.json({ error: 'شما اجازه ویرایش کاربر ندارید' }, { status: 403 })
    }

    // Check if user exists
    const existing = await db.user.findUnique({
      where: { userId },
    })
    if (!existing || existing.deletedAt) {
      return NextResponse.json({ error: 'کاربر یافت نشد' }, { status: 404 })
    }

    // Role assignment check: can only assign roles lower in hierarchy
    if (body.role && currentUserRole) {
      const assignable = assignableRoles(currentUserRole as Role)
      if (!assignable.includes(body.role as Role)) {
        return NextResponse.json(
          { error: `شما اجازه اختصاص نقش ${body.role} را ندارید` },
          { status: 403 }
        )
      }
    }

    // Check username uniqueness
    if (body.username && body.username !== existing.username) {
      const dup = await db.user.findUnique({ where: { username: body.username } })
      if (dup) {
        return NextResponse.json({ error: 'نام کاربری تکراری است' }, { status: 409 })
      }
    }

    // Check email uniqueness
    if (body.email && body.email !== existing.email) {
      const dup = await db.user.findUnique({ where: { email: body.email } })
      if (dup) {
        return NextResponse.json({ error: 'ایمیل تکراری است' }, { status: 409 })
      }
    }

    // Build update data
    const updateData: Record<string, unknown> = { updatedAt: new Date() }
    const updatableFields = ['username', 'fullName', 'email', 'passwordHash', 'role', 'organizationId', 'isActive']
    for (const field of updatableFields) {
      if (body[field] !== undefined) {
        updateData[field] = body[field]
      }
    }

    // Capture old values for audit
    const oldSnapshot: Record<string, unknown> = {}
    for (const key of Object.keys(updateData)) {
      if (key in existing) {
        oldSnapshot[key] = (existing as Record<string, unknown>)[key]
      }
    }

    // Update user
    const updated = await db.user.update({
      where: { userId },
      data: updateData,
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

    // Audit
    const { changed, oldData, newData } = diffObjects(oldSnapshot, updateData)
    if (changed) {
      await logAudit({
        tableName: 'User',
        rowPk: userId,
        action: 'U',
        oldData,
        newData,
        changedBy: body._userId ?? null,
      })
    }

    return NextResponse.json({
      userId: updated.userId,
      username: updated.username,
      fullName: updated.fullName,
      email: updated.email,
      role: updated.role,
      organizationId: updated.organizationId,
      organization: updated.organization,
      isActive: updated.isActive,
      updatedAt: updated.updatedAt?.toISOString() ?? null,
    })
  } catch (error) {
    console.error('User update API error:', error)
    return NextResponse.json({ error: 'Failed to update user' }, { status: 500 })
  }
}

// ============================================================================
// DELETE /api/users/[id] — Soft delete a user (deactivate)
// ============================================================================
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const userId = parseInt(id, 10)
    if (isNaN(userId)) {
      return NextResponse.json({ error: 'Invalid user ID' }, { status: 400 })
    }

    const { searchParams } = new URL(request.url)
    const currentUserRole = searchParams.get('role') ?? undefined
    if (!canDelete(currentUserRole as any)) {
      return NextResponse.json({ error: 'شما اجازه حذف کاربر ندارید' }, { status: 403 })
    }

    const existing = await db.user.findUnique({
      where: { userId },
    })
    if (!existing || existing.deletedAt) {
      return NextResponse.json({ error: 'کاربر یافت نشد' }, { status: 404 })
    }

    // Soft delete (deactivate)
    const deleted = await db.user.update({
      where: { userId },
      data: {
        deletedAt: new Date(),
        isActive: false,
        updatedAt: new Date(),
      },
    })

    // Audit
    const auditUserId = searchParams.get('userId') ? parseInt(searchParams.get('userId')!, 10) : null
    await logAudit({
      tableName: 'User',
      rowPk: userId,
      action: 'D',
      oldData: { username: existing.username, isActive: existing.isActive },
      newData: { deletedAt: deleted.deletedAt?.toISOString(), isActive: false },
      changedBy: auditUserId ?? null,
    })

    return NextResponse.json({
      userId: deleted.userId,
      deleted: true,
      deletedAt: deleted.deletedAt?.toISOString(),
    })
  } catch (error) {
    console.error('User delete API error:', error)
    return NextResponse.json({ error: 'Failed to delete user' }, { status: 500 })
  }
}
