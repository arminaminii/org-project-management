import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { logAudit } from '@/lib/audit'
import { validateActivity } from '@/lib/validation'
import { canEdit } from '@/lib/rbac'

// ============================================================================
// GET /api/activities — List activities with pagination & filtering
// ============================================================================
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)

    const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10))
    const limit = Math.min(
      100,
      Math.max(1, parseInt(searchParams.get('limit') ?? '20', 10))
    )
    const programId = searchParams.get('programId')
    const status = searchParams.get('status')
    const search = searchParams.get('search')
    const activityType = searchParams.get('activityType')

    const where: Record<string, unknown> = {
      isActive: true,
      deletedAt: null,
    }

    if (programId) {
      where.programId = parseInt(programId, 10)
    }

    if (status) {
      where.status = { statusCode: status }
    }

    if (activityType) {
      where.activityType = activityType
    }

    if (search) {
      where.OR = [
        { activityName: { contains: search } },
        { activityCode: { contains: search } },
        { description: { contains: search } },
      ]
    }

    const [activities, total] = await Promise.all([
      db.activity.findMany({
        where,
        include: {
          program: {
            select: {
              programId: true,
              programName: true,
              programCode: true,
            },
          },
          status: true,
          creator: {
            select: { userId: true, username: true, fullName: true },
          },
        },
        orderBy: { sequenceNo: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      db.activity.count({ where }),
    ])

    const items = activities.map((a) => ({
      activityId: a.activityId,
      activityCode: a.activityCode,
      activityName: a.activityName,
      description: a.description,
      activityType: a.activityType,
      sequenceNo: a.sequenceNo,
      weight: a.weight,
      progressPercent: a.progressPercent,
      isMilestone: a.isMilestone,
      plannedStartDate: a.plannedStartDate?.toISOString() ?? null,
      plannedEndDate: a.plannedEndDate?.toISOString() ?? null,
      durationDays: a.durationDays,
      program: a.program,
      status: a.status
        ? { statusId: a.status.statusId, code: a.status.statusCode, name: a.status.statusName }
        : null,
      createdBy: a.creator?.fullName ?? a.creator?.username ?? null,
      createdAt: a.createdAt.toISOString(),
      updatedAt: a.updatedAt?.toISOString() ?? null,
    }))

    return NextResponse.json({
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    })
  } catch (error) {
    console.error('Activities API error:', error)
    return NextResponse.json(
      { error: 'Failed to fetch activities' },
      { status: 500 }
    )
  }
}

// ============================================================================
// POST /api/activities — Create a new activity with audit trail
// ============================================================================
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()

    // Validate
    const validation = validateActivity(body)
    if (!validation.valid) {
      return NextResponse.json({ error: 'Validation failed', errors: validation.errors }, { status: 400 })
    }

    // RBAC check
    const userRole = body._role as string | undefined
    if (!canEdit(userRole)) {
      return NextResponse.json({ error: 'شما اجازه ایجاد ندارید' }, { status: 403 })
    }

    const userId = body._userId as number | undefined

    if (!body.programId) {
      return NextResponse.json({ error: 'programId is required' }, { status: 400 })
    }

    if (!body.activityName) {
      return NextResponse.json({ error: 'activityName is required' }, { status: 400 })
    }

    // Create activity
    const activity = await db.activity.create({
      data: {
        programId: body.programId,
        activityName: body.activityName,
        activityCode: body.activityCode ?? null,
        description: body.description ?? null,
        activityType: body.activityType ?? 'TASK',
        sequenceNo: body.sequenceNo ?? null,
        objective: body.objective ?? null,
        prerequisiteNote: body.prerequisiteNote ?? null,
        weight: body.weight ?? null,
        weightIsPercent: body.weightIsPercent ?? false,
        plannedStartDate: body.plannedStartDate ? new Date(body.plannedStartDate) : null,
        plannedEndDate: body.plannedEndDate ? new Date(body.plannedEndDate) : null,
        durationDays: body.durationDays ?? null,
        progressPercent: body.progressPercent ?? 0,
        statusId: body.statusId ?? null,
        isMilestone: body.isMilestone ?? false,
        parentActivityId: body.parentActivityId ?? null,
        createdBy: userId ?? null,
      },
      include: {
        program: {
          select: { programId: true, programName: true },
        },
        status: true,
      },
    })

    // Log audit
    await logAudit({
      tableName: 'Activity',
      rowPk: activity.activityId,
      action: 'I',
      newData: {
        activityName: activity.activityName,
        activityCode: activity.activityCode,
        programId: activity.programId,
        activityType: activity.activityType,
      },
      changedBy: userId ?? null,
    })

    return NextResponse.json({
      activityId: activity.activityId,
      activityCode: activity.activityCode,
      activityName: activity.activityName,
      activityType: activity.activityType,
      program: activity.program,
      status: activity.status
        ? { statusId: activity.status.statusId, code: activity.status.statusCode, name: activity.status.statusName }
        : null,
      progressPercent: activity.progressPercent,
      createdAt: activity.createdAt.toISOString(),
    }, { status: 201 })
  } catch (error) {
    console.error('Activity create API error:', error)
    return NextResponse.json(
      { error: 'Failed to create activity' },
      { status: 500 }
    )
  }
}
