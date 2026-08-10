import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'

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
