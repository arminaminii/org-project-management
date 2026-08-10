import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { logAudit, diffObjects } from '@/lib/audit'
import { validateActivity } from '@/lib/validation'
import { canEdit, canDelete } from '@/lib/rbac'

// ============================================================================
// GET /api/activities/[id] — Get a single activity
// ============================================================================
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const activityId = parseInt(id, 10)
    if (isNaN(activityId)) {
      return NextResponse.json({ error: 'Invalid activity ID' }, { status: 400 })
    }

    const activity = await db.activity.findUnique({
      where: { activityId },
      include: {
        program: {
          select: {
            programId: true,
            programName: true,
            programCode: true,
          },
        },
        parentActivity: {
          select: {
            activityId: true,
            activityName: true,
          },
        },
        childActivities: {
          where: { isActive: true, deletedAt: null },
          select: {
            activityId: true,
            activityName: true,
            progressPercent: true,
          },
        },
        status: true,
        timings: true,
        predecessorDeps: {
          include: {
            predecessor: {
              select: { activityId: true, activityName: true },
            },
          },
        },
        successorDeps: {
          include: {
            successor: {
              select: { activityId: true, activityName: true },
            },
          },
        },
        activityUnits: {
          include: {
            unit: {
              select: { organizationId: true, organizationName: true },
            },
          },
        },
        creator: {
          select: { userId: true, username: true, fullName: true },
        },
        updater: {
          select: { userId: true, username: true, fullName: true },
        },
      },
    })

    if (!activity || !activity.isActive || activity.deletedAt) {
      return NextResponse.json({ error: 'Activity not found' }, { status: 404 })
    }

    return NextResponse.json({
      activityId: activity.activityId,
      activityCode: activity.activityCode,
      activityName: activity.activityName,
      description: activity.description,
      activityType: activity.activityType,
      sequenceNo: activity.sequenceNo,
      objective: activity.objective,
      prerequisiteNote: activity.prerequisiteNote,
      weight: activity.weight,
      weightIsPercent: activity.weightIsPercent,
      plannedStartDate: activity.plannedStartDate?.toISOString() ?? null,
      plannedEndDate: activity.plannedEndDate?.toISOString() ?? null,
      durationDays: activity.durationDays,
      progressPercent: activity.progressPercent,
      isMilestone: activity.isMilestone,
      program: activity.program,
      parentActivity: activity.parentActivity,
      childActivities: activity.childActivities,
      status: activity.status
        ? { statusId: activity.status.statusId, code: activity.status.statusCode, name: activity.status.statusName }
        : null,
      timings: activity.timings.map((t) => ({
        activityTimingId: t.activityTimingId,
        periodMonth: t.periodMonth,
        fiscalYearId: t.fiscalYearId,
        planned: t.planned,
        actual: t.actual,
      })),
      dependencies: {
        predecessors: activity.predecessorDeps.map((d) => ({
          dependencyId: d.dependencyId,
          predecessorActivityId: d.predecessorActivityId,
          predecessorName: d.predecessor.activityName,
          dependencyType: d.dependencyType,
          lagDays: d.lagDays,
        })),
        successors: activity.successorDeps.map((d) => ({
          dependencyId: d.dependencyId,
          successorActivityId: d.successorActivityId,
          successorName: d.successor.activityName,
          dependencyType: d.dependencyType,
          lagDays: d.lagDays,
        })),
      },
      units: activity.activityUnits.map((au) => ({
        activityUnitId: au.activityUnitId,
        unit: au.unit,
        roleType: au.roleType,
      })),
      createdBy: activity.creator?.fullName ?? activity.creator?.username ?? null,
      updatedBy: activity.updater?.fullName ?? activity.updater?.username ?? null,
      createdAt: activity.createdAt.toISOString(),
      updatedAt: activity.updatedAt?.toISOString() ?? null,
    })
  } catch (error) {
    console.error('Activity detail API error:', error)
    return NextResponse.json(
      { error: 'Failed to fetch activity' },
      { status: 500 }
    )
  }
}

// ============================================================================
// PATCH /api/activities/[id] — Update activity with audit trail
// ============================================================================
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const activityId = parseInt(id, 10)
    if (isNaN(activityId)) {
      return NextResponse.json({ error: 'Invalid activity ID' }, { status: 400 })
    }

    const body = await request.json()

    // Validate
    const validation = validateActivity(body)
    if (!validation.valid) {
      return NextResponse.json({ error: 'Validation failed', errors: validation.errors }, { status: 400 })
    }

    // RBAC check
    const userRole = body._role as string | undefined
    if (!canEdit(userRole)) {
      return NextResponse.json({ error: 'شما اجازه ویرایش ندارید' }, { status: 403 })
    }

    const userId = body._userId as number | undefined

    // Fetch existing
    const existing = await db.activity.findUnique({
      where: { activityId },
    })
    if (!existing || !existing.isActive || existing.deletedAt) {
      return NextResponse.json({ error: 'Activity not found' }, { status: 404 })
    }

    // Build update data
    const updateData: Record<string, unknown> = { updatedAt: new Date() }
    if (userId) updateData.updatedBy = userId

    const updatableFields = [
      'activityName', 'description', 'activityType', 'sequenceNo',
      'objective', 'prerequisiteNote', 'weight', 'weightIsPercent',
      'progressPercent', 'statusId', 'isMilestone', 'parentActivityId',
      'programId', 'activityCode', 'isActive',
    ]
    for (const field of updatableFields) {
      if (body[field] !== undefined) {
        updateData[field] = body[field]
      }
    }

    // Date fields
    if (body.plannedStartDate !== undefined) {
      updateData.plannedStartDate = body.plannedStartDate ? new Date(body.plannedStartDate) : null
    }
    if (body.plannedEndDate !== undefined) {
      updateData.plannedEndDate = body.plannedEndDate ? new Date(body.plannedEndDate) : null
    }
    if (body.durationDays !== undefined) {
      updateData.durationDays = body.durationDays
    }

    // Capture old values for audit
    const oldSnapshot: Record<string, unknown> = {}
    for (const key of Object.keys(updateData)) {
      if (key in existing) {
        oldSnapshot[key] = (existing as Record<string, unknown>)[key]
      }
    }

    // Update
    const updated = await db.activity.update({
      where: { activityId },
      data: updateData,
      include: {
        program: {
          select: { programId: true, programName: true },
        },
        status: true,
      },
    })

    // Audit diff
    const { changed, oldData, newData } = diffObjects(oldSnapshot, updateData)
    if (changed) {
      await logAudit({
        tableName: 'Activity',
        rowPk: activityId,
        action: 'U',
        oldData,
        newData,
        changedBy: userId ?? null,
      })
    }

    return NextResponse.json({
      activityId: updated.activityId,
      activityCode: updated.activityCode,
      activityName: updated.activityName,
      activityType: updated.activityType,
      program: updated.program,
      status: updated.status
        ? { statusId: updated.status.statusId, code: updated.status.statusCode, name: updated.status.statusName }
        : null,
      progressPercent: updated.progressPercent,
      updatedAt: updated.updatedAt?.toISOString() ?? null,
    })
  } catch (error) {
    console.error('Activity update API error:', error)
    return NextResponse.json(
      { error: 'Failed to update activity' },
      { status: 500 }
    )
  }
}

// ============================================================================
// DELETE /api/activities/[id] — Soft delete with audit trail
// ============================================================================
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const activityId = parseInt(id, 10)
    if (isNaN(activityId)) {
      return NextResponse.json({ error: 'Invalid activity ID' }, { status: 400 })
    }

    const { searchParams } = new URL(request.url)
    const userRole = searchParams.get('role') ?? undefined
    if (!canDelete(userRole)) {
      return NextResponse.json({ error: 'شما اجازه حذف ندارید' }, { status: 403 })
    }

    const userId = searchParams.get('userId') ? parseInt(searchParams.get('userId')!, 10) : undefined

    // Check existence
    const existing = await db.activity.findUnique({
      where: { activityId },
    })
    if (!existing || !existing.isActive || existing.deletedAt) {
      return NextResponse.json({ error: 'Activity not found' }, { status: 404 })
    }

    // Soft delete
    const deleted = await db.activity.update({
      where: { activityId },
      data: {
        deletedAt: new Date(),
        isActive: false,
        updatedBy: userId ?? null,
        updatedAt: new Date(),
      },
    })

    // Audit
    await logAudit({
      tableName: 'Activity',
      rowPk: activityId,
      action: 'D',
      oldData: {
        activityName: existing.activityName,
        activityCode: existing.activityCode,
        isActive: existing.isActive,
      },
      newData: { deletedAt: deleted.deletedAt?.toISOString(), isActive: false },
      changedBy: userId ?? null,
    })

    return NextResponse.json({
      activityId: deleted.activityId,
      deleted: true,
      deletedAt: deleted.deletedAt?.toISOString(),
    })
  } catch (error) {
    console.error('Activity delete API error:', error)
    return NextResponse.json(
      { error: 'Failed to delete activity' },
      { status: 500 }
    )
  }
}
