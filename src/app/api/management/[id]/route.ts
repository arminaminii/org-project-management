import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'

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

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const managementId = parseInt(id, 10)
    if (isNaN(managementId)) {
      return NextResponse.json({ error: 'Invalid management ID' }, { status: 400 })
    }

    // Get management info
    const management = await db.organization.findUnique({
      where: { organizationId: managementId },
      include: {
        aliases: { where: { isActive: true } },
        parent: {
          select: {
            organizationId: true,
            organizationName: true,
            organizationCode: true,
          },
        },
      },
    })

    if (
      !management ||
      management.organizationType !== 'MANAGEMENT' ||
      !management.isActive
    ) {
      return NextResponse.json({ error: 'Management not found' }, { status: 404 })
    }

    // Programs list with progress
    const programs = await db.program.findMany({
      where: {
        ownerUnitId: managementId,
        isActive: true,
        deletedAt: null,
      },
      include: {
        status: true,
        activities: {
          where: { isActive: true, deletedAt: null },
          select: {
            activityId: true,
            activityName: true,
            progressPercent: true,
            weight: true,
            isMilestone: true,
            plannedEndDate: true,
            status: true,
            parentActivityId: true,
          },
        },
      },
      orderBy: { programName: 'asc' },
    })

    const programsList = programs.map((p) => ({
      programId: p.programId,
      programCode: p.programCode,
      programName: p.programName,
      projectTitle: p.projectTitle,
      progressPercent: p.progressPercent,
      weightedProgress: Math.round(calculateWeightedProgress(p.activities) * 100) / 100,
      plannedStartDate: p.plannedStartDate?.toISOString() ?? null,
      plannedEndDate: p.plannedEndDate?.toISOString() ?? null,
      status: p.status
        ? { code: p.status.statusCode, name: p.status.statusName }
        : null,
      activityCount: p.activities.length,
    }))

    // Activity summary
    const allActivities = programs.flatMap((p) => p.activities)
    const totalActivities = allActivities.length
    const completedActivities = allActivities.filter(
      (a) => a.status?.statusCode === 'COMPLETED_ACT' || a.progressPercent >= 100
    ).length
    const inProgressActivities = allActivities.filter(
      (a) => a.status?.statusCode === 'IN_PROGRESS_ACT'
    ).length

    // Delayed tasks
    const now = new Date()
    const delayedTasks = allActivities.filter(
      (a) =>
        (a.plannedEndDate && a.plannedEndDate < now && a.progressPercent < 100) ||
        a.status?.statusCode === 'DELAYED_ACT'
    )

    // Milestones
    const milestones = allActivities.filter((a) => a.isMilestone)

    return NextResponse.json({
      management: {
        organizationId: management.organizationId,
        organizationCode: management.organizationCode,
        organizationName: management.organizationName,
        hierarchyLevel: management.hierarchyLevel,
        parent: management.parent,
        aliases: management.aliases.map((a) => ({
          aliasId: a.aliasId,
          aliasName: a.aliasName,
          aliasType: a.aliasType,
        })),
      },
      programs: programsList,
      activitySummary: {
        total: totalActivities,
        completed: completedActivities,
        inProgress: inProgressActivities,
        delayed: delayedTasks.length,
      },
      delayedTasks: delayedTasks.map((a) => ({
        activityId: a.activityId,
        activityName: a.activityName,
        progressPercent: a.progressPercent,
        plannedEndDate: a.plannedEndDate?.toISOString() ?? null,
        status: a.status
          ? { code: a.status.statusCode, name: a.status.statusName }
          : null,
      })),
      milestones: milestones.map((m) => ({
        activityId: m.activityId,
        activityName: m.activityName,
        progressPercent: m.progressPercent,
        plannedEndDate: m.plannedEndDate?.toISOString() ?? null,
        status: m.status
          ? { code: m.status.statusCode, name: m.status.statusName }
          : null,
      })),
    })
  } catch (error) {
    console.error('Management API error:', error)
    return NextResponse.json(
      { error: 'Failed to fetch management data' },
      { status: 500 }
    )
  }
}
