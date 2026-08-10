import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { logAudit, diffObjects } from '@/lib/audit'
import { validateProgram } from '@/lib/validation'
import { canEdit, canDelete } from '@/lib/rbac'

interface ActivityNode {
  activityId: number
  activityCode: string | null
  activityName: string
  description: string | null
  activityType: string
  sequenceNo: number | null
  objective: string | null
  prerequisiteNote: string | null
  weight: number | null
  progressPercent: number
  isMilestone: boolean
  plannedStartDate: string | null
  plannedEndDate: string | null
  durationDays: number | null
  status: { code: string; name: string } | null
  children: ActivityNode[]
}

function calculateWeightedProgress(
  activities: { progressPercent: number; weight: number | null }[]
): number {
  const withWeight = activities.filter((a) => a.weight !== null && a.weight > 0)
  if (withWeight.length > 0) {
    const totalW = withWeight.reduce((s, a) => s + (a.weight ?? 0), 0)
    const totalWP = withWeight.reduce(
      (s, a) => s + a.progressPercent * (a.weight ?? 0),
      0
    )
    return totalW > 0 ? totalWP / totalW : 0
  }
  if (activities.length === 0) return 0
  return activities.reduce((s, a) => s + a.progressPercent, 0) / activities.length
}

function buildActivityTree(
  activities: {
    activityId: number
    activityCode: string | null
    activityName: string
    description: string | null
    activityType: string
    sequenceNo: number | null
    objective: string | null
    prerequisiteNote: string | null
    weight: number | null
    progressPercent: number
    isMilestone: boolean
    plannedStartDate: Date | null
    plannedEndDate: Date | null
    durationDays: number | null
    parentActivityId: number | null
    status: { statusCode: string; statusName: string } | null
  }[]
): ActivityNode[] {
  const map = new Map<number, ActivityNode>()
  const roots: ActivityNode[] = []

  for (const a of activities) {
    map.set(a.activityId, {
      activityId: a.activityId,
      activityCode: a.activityCode,
      activityName: a.activityName,
      description: a.description,
      activityType: a.activityType,
      sequenceNo: a.sequenceNo,
      objective: a.objective,
      prerequisiteNote: a.prerequisiteNote,
      weight: a.weight,
      progressPercent: a.progressPercent,
      isMilestone: a.isMilestone,
      plannedStartDate: a.plannedStartDate?.toISOString() ?? null,
      plannedEndDate: a.plannedEndDate?.toISOString() ?? null,
      durationDays: a.durationDays,
      status: a.status
        ? { code: a.status.statusCode, name: a.status.statusName }
        : null,
      children: [],
    })
  }

  for (const a of activities) {
    if (a.parentActivityId && map.has(a.parentActivityId)) {
      map.get(a.parentActivityId)!.children.push(map.get(a.activityId)!)
    } else {
      roots.push(map.get(a.activityId)!)
    }
  }

  return roots
}

// ============================================================================
// GET /api/programs/[id]
// ============================================================================
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const programId = parseInt(id, 10)
    if (isNaN(programId)) {
      return NextResponse.json({ error: 'Invalid program ID' }, { status: 400 })
    }

    const program = await db.program.findUnique({
      where: { programId },
      include: {
        ownerUnit: {
          select: {
            organizationId: true,
            organizationName: true,
            organizationCode: true,
            organizationType: true,
            parent: {
              select: {
                organizationId: true,
                organizationName: true,
              },
            },
          },
        },
        status: true,
        fiscalYear: true,
        activities: {
          where: { isActive: true, deletedAt: null },
          include: {
            status: true,
            timings: true,
            predecessorDeps: {
              include: {
                predecessor: {
                  select: {
                    activityId: true,
                    activityName: true,
                  },
                },
              },
            },
            successorDeps: {
              include: {
                successor: {
                  select: {
                    activityId: true,
                    activityName: true,
                  },
                },
              },
            },
          },
          orderBy: { sequenceNo: 'asc' },
        },
        programUnits: {
          include: {
            unit: {
              select: {
                organizationId: true,
                organizationName: true,
                organizationCode: true,
              },
            },
          },
        },
        kpis: {
          include: {
            measurementPeriod: true,
          },
        },
        risks: true,
        resources: true,
        progressHistory: {
          orderBy: { reportDate: 'asc' },
        },
      },
    })

    if (!program || !program.isActive || program.deletedAt) {
      return NextResponse.json({ error: 'Program not found' }, { status: 404 })
    }

    // Weighted progress
    const weightedProgress = calculateWeightedProgress(program.activities)

    // Activity tree
    const activityTree = buildActivityTree(program.activities)

    // Dependencies
    const dependencies = program.activities.flatMap((a) =>
      a.predecessorDeps.map((d) => ({
        dependencyId: d.dependencyId,
        predecessorActivityId: d.predecessorActivityId,
        predecessorName: d.predecessor.activityName,
        successorActivityId: a.activityId,
        successorName: a.activityName,
        dependencyType: d.dependencyType,
        lagDays: d.lagDays,
      }))
    )

    // Activity timings for Gantt
    const activityTimings = program.activities.map((a) => ({
      activityId: a.activityId,
      activityName: a.activityName,
      timings: a.timings.map((t) => ({
        periodMonth: t.periodMonth,
        fiscalYearId: t.fiscalYearId,
        planned: t.planned,
        actual: t.actual,
      })),
    }))

    return NextResponse.json({
      programId: program.programId,
      programCode: program.programCode,
      programName: program.programName,
      projectTitle: program.projectTitle,
      goal: program.goal,
      description: program.description,
      ownerUnit: program.ownerUnit,
      status: program.status
        ? {
            statusId: program.status.statusId,
            code: program.status.statusCode,
            name: program.status.statusName,
          }
        : null,
      fiscalYear: program.fiscalYear
        ? {
            fiscalYearId: program.fiscalYear.fiscalYearId,
            yearCode: program.fiscalYear.yearCode,
            startDate: program.fiscalYear.startDate.toISOString(),
            endDate: program.fiscalYear.endDate.toISOString(),
          }
        : null,
      programNumber: program.programNumber,
      plannedStartDate: program.plannedStartDate?.toISOString() ?? null,
      plannedEndDate: program.plannedEndDate?.toISOString() ?? null,
      plannedDurationDays: program.plannedDurationDays,
      overallWeight: program.overallWeight,
      priority: program.priority,
      progressPercent: program.progressPercent,
      weightedProgress: Math.round(weightedProgress * 100) / 100,
      progressAsOf: program.progressAsOf?.toISOString() ?? null,
      activityTree,
      activityTimings,
      dependencies,
      programUnits: program.programUnits.map((pu) => ({
        programUnitId: pu.programUnitId,
        unit: pu.unit,
        roleType: pu.roleType,
        isPrimary: pu.isPrimary,
        participationPercent: pu.participationPercent,
      })),
      kpis: program.kpis.map((k) => ({
        programKpiId: k.programKpiId,
        indicatorName: k.indicatorName,
        idealTarget: k.idealTarget,
        sequenceNo: k.sequenceNo,
        measurementPeriod: k.measurementPeriod
          ? {
              measurementPeriodId: k.measurementPeriod.measurementPeriodId,
              periodName: k.measurementPeriod.periodName,
            }
          : null,
      })),
      risks: program.risks.map((r) => ({
        programRiskId: r.programRiskId,
        riskType: r.riskType,
        description: r.description,
      })),
      resources: program.resources.map((r) => ({
        programResourceId: r.programResourceId,
        resourceType: r.resourceType,
        amount: r.amount,
        quantity: r.quantity,
        description: r.description,
      })),
      progressHistory: program.progressHistory.map((ph) => ({
        progressId: ph.progressId,
        reportDate: ph.reportDate.toISOString(),
        plannedProgressPercent: ph.plannedProgressPercent,
        actualProgressPercent: ph.actualProgressPercent,
        comment: ph.comment,
      })),
      createdAt: program.createdAt.toISOString(),
      updatedAt: program.updatedAt?.toISOString() ?? null,
    })
  } catch (error) {
    console.error('Program detail API error:', error)
    return NextResponse.json(
      { error: 'Failed to fetch program' },
      { status: 500 }
    )
  }
}

// ============================================================================
// PATCH /api/programs/[id] — Update a program with audit trail
// ============================================================================
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const programId = parseInt(id, 10)
    if (isNaN(programId)) {
      return NextResponse.json({ error: 'Invalid program ID' }, { status: 400 })
    }

    // Parse body
    const body = await request.json()

    // Validate input
    const validation = validateProgram(body)
    if (!validation.valid) {
      return NextResponse.json({ error: 'Validation failed', errors: validation.errors }, { status: 400 })
    }

    // RBAC check — use provided role or default to VIEWER
    const userRole = body._role as string | undefined
    if (!canEdit(userRole)) {
      return NextResponse.json({ error: 'شما اجازه ویرایش ندارید' }, { status: 403 })
    }

    const userId = body._userId as number | undefined

    // Fetch existing program for audit diff
    const existing = await db.program.findUnique({
      where: { programId },
    })
    if (!existing || !existing.isActive || existing.deletedAt) {
      return NextResponse.json({ error: 'Program not found' }, { status: 404 })
    }

    // Build update data (only allow updatable fields)
    const updateData: Record<string, unknown> = { updatedAt: new Date() }
    if (userId) updateData.updatedBy = userId

    const updatableFields = [
      'programName', 'projectTitle', 'ownerUnitId', 'fiscalYearId',
      'programNumber', 'goal', 'description', 'overallWeight',
      'priority', 'statusId', 'progressPercent', 'isActive',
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
    if (body.plannedDurationDays !== undefined) {
      updateData.plannedDurationDays = body.plannedDurationDays
    }

    // Capture old values for audit
    const oldSnapshot: Record<string, unknown> = {}
    for (const key of Object.keys(updateData)) {
      if (key in existing) {
        oldSnapshot[key] = (existing as Record<string, unknown>)[key]
      }
    }

    // Update the program
    const updated = await db.program.update({
      where: { programId },
      data: updateData,
      include: {
        ownerUnit: {
          select: {
            organizationId: true,
            organizationName: true,
            organizationCode: true,
          },
        },
        status: true,
      },
    })

    // Compute diff and log audit
    const { changed, oldData, newData } = diffObjects(oldSnapshot, updateData)
    if (changed) {
      await logAudit({
        tableName: 'Program',
        rowPk: programId,
        action: 'U',
        oldData,
        newData,
        changedBy: userId ?? null,
      })
    }

    return NextResponse.json({
      programId: updated.programId,
      programCode: updated.programCode,
      programName: updated.programName,
      projectTitle: updated.projectTitle,
      ownerUnit: updated.ownerUnit,
      status: updated.status
        ? { statusId: updated.status.statusId, code: updated.status.statusCode, name: updated.status.statusName }
        : null,
      progressPercent: updated.progressPercent,
      updatedAt: updated.updatedAt?.toISOString() ?? null,
    })
  } catch (error) {
    console.error('Program update API error:', error)
    return NextResponse.json(
      { error: 'Failed to update program' },
      { status: 500 }
    )
  }
}

// ============================================================================
// DELETE /api/programs/[id] — Soft delete with audit trail
// ============================================================================
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const programId = parseInt(id, 10)
    if (isNaN(programId)) {
      return NextResponse.json({ error: 'Invalid program ID' }, { status: 400 })
    }

    // Get role from query param or header
    const { searchParams } = new URL(request.url)
    const userRole = searchParams.get('role') ?? undefined
    if (!canDelete(userRole)) {
      return NextResponse.json({ error: 'شما اجازه حذف ندارید' }, { status: 403 })
    }

    const userId = searchParams.get('userId') ? parseInt(searchParams.get('userId')!, 10) : undefined

    // Check existence
    const existing = await db.program.findUnique({
      where: { programId },
    })
    if (!existing || !existing.isActive || existing.deletedAt) {
      return NextResponse.json({ error: 'Program not found' }, { status: 404 })
    }

    // Soft delete
    const deleted = await db.program.update({
      where: { programId },
      data: {
        deletedAt: new Date(),
        isActive: false,
        updatedBy: userId ?? null,
        updatedAt: new Date(),
      },
    })

    // Log audit
    await logAudit({
      tableName: 'Program',
      rowPk: programId,
      action: 'D',
      oldData: {
        programName: existing.programName,
        programCode: existing.programCode,
        isActive: existing.isActive,
      },
      newData: { deletedAt: deleted.deletedAt?.toISOString(), isActive: false },
      changedBy: userId ?? null,
    })

    return NextResponse.json({
      programId: deleted.programId,
      deleted: true,
      deletedAt: deleted.deletedAt?.toISOString(),
    })
  } catch (error) {
    console.error('Program delete API error:', error)
    return NextResponse.json(
      { error: 'Failed to delete program' },
      { status: 500 }
    )
  }
}
