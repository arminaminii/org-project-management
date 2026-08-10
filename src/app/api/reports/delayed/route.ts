import { db } from '@/lib/db'
import { NextResponse } from 'next/server'

export async function GET() {
  try {
    const now = new Date()

    // Delayed programs: planned end date past and progress < 100, or status = DELAYED
    const delayedPrograms = await db.program.findMany({
      where: {
        isActive: true,
        deletedAt: null,
        OR: [
          {
            plannedEndDate: { lt: now },
            progressPercent: { lt: 100 },
          },
          {
            status: { statusCode: 'DELAYED_PROG' },
          },
        ],
      },
      include: {
        status: true,
        ownerUnit: {
          select: {
            organizationId: true,
            organizationName: true,
            organizationCode: true,
            parent: {
              select: {
                organizationId: true,
                organizationName: true,
              },
            },
          },
        },
        activities: {
          where: { isActive: true, deletedAt: null },
          select: {
            activityId: true,
            progressPercent: true,
            weight: true,
          },
        },
      },
      orderBy: { plannedEndDate: 'asc' },
    })

    // Delayed activities
    const delayedActivities = await db.activity.findMany({
      where: {
        isActive: true,
        deletedAt: null,
        OR: [
          {
            plannedEndDate: { lt: now },
            progressPercent: { lt: 100 },
          },
          {
            status: { statusCode: 'DELAYED_ACT' },
          },
        ],
      },
      include: {
        status: true,
        program: {
          select: {
            programId: true,
            programName: true,
            programCode: true,
            plannedEndDate: true,
          },
        },
      },
      orderBy: { plannedEndDate: 'asc' },
    })

    // Schedule variance calculation
    const programVariances = delayedPrograms.map((p) => {
      const varianceDays = p.plannedEndDate
        ? Math.ceil(
            (now.getTime() - new Date(p.plannedEndDate).getTime()) /
              (1000 * 60 * 60 * 24)
          )
        : null
      return {
        programId: p.programId,
        programName: p.programName,
        programCode: p.programCode,
        ownerUnit: p.ownerUnit.organizationName,
        deputy: p.ownerUnit.parent?.organizationName ?? null,
        progressPercent: p.progressPercent,
        plannedEndDate: p.plannedEndDate?.toISOString() ?? null,
        varianceDays,
        status: p.status
          ? { code: p.status.statusCode, name: p.status.statusName }
          : null,
      }
    })

    const activityVariances = delayedActivities.map((a) => {
      const varianceDays = a.plannedEndDate
        ? Math.ceil(
            (now.getTime() - new Date(a.plannedEndDate).getTime()) /
              (1000 * 60 * 60 * 24)
          )
        : null
      return {
        activityId: a.activityId,
        activityName: a.activityName,
        activityCode: a.activityCode,
        program: a.program,
        progressPercent: a.progressPercent,
        plannedEndDate: a.plannedEndDate?.toISOString() ?? null,
        varianceDays,
        status: a.status
          ? { code: a.status.statusCode, name: a.status.statusName }
          : null,
      }
    })

    return NextResponse.json({
      delayedPrograms: programVariances,
      delayedActivities: activityVariances,
      summary: {
        totalDelayedPrograms: delayedPrograms.length,
        totalDelayedActivities: delayedActivities.length,
        averageProgramVariance:
          programVariances.length > 0
            ? Math.round(
                (programVariances.reduce((s, p) => s + (p.varianceDays ?? 0), 0) /
                  programVariances.length) *
                  100
              ) / 100
            : 0,
        averageActivityVariance:
          activityVariances.length > 0
            ? Math.round(
                (activityVariances.reduce((s, a) => s + (a.varianceDays ?? 0), 0) /
                  activityVariances.length) *
                  100
              ) / 100
            : 0,
      },
    })
  } catch (error) {
    console.error('Delayed report API error:', error)
    return NextResponse.json(
      { error: 'Failed to fetch delayed items' },
      { status: 500 }
    )
  }
}
