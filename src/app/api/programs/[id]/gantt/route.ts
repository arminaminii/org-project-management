import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'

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
        activities: {
          where: { isActive: true, deletedAt: null },
          include: {
            status: true,
            timings: {
              orderBy: { periodMonth: 'asc' },
            },
            predecessorDeps: {
              include: {
                predecessor: {
                  select: {
                    activityId: true,
                    activityName: true,
                    activityCode: true,
                  },
                },
              },
            },
          },
          orderBy: { sequenceNo: 'asc' },
        },
        progressHistory: {
          where: { programId },
          orderBy: { reportDate: 'asc' },
        },
      },
    })

    if (!program || !program.isActive || program.deletedAt) {
      return NextResponse.json({ error: 'Program not found' }, { status: 404 })
    }

    // Build activity hierarchy levels
    const activityLevelMap = new Map<number, number>()
    const parentMap = new Map<number, number | null>()
    for (const a of program.activities) {
      parentMap.set(a.activityId, a.parentActivityId)
    }

    // Resolve hierarchy levels
    const resolveLevel = (activityId: number, visited: Set<number> = new Set()): number => {
      if (visited.has(activityId)) return 0 // circular guard
      visited.add(activityId)
      const parentId = parentMap.get(activityId)
      if (!parentId) return 0
      return 1 + resolveLevel(parentId, visited)
    }
    for (const a of program.activities) {
      activityLevelMap.set(a.activityId, resolveLevel(a.activityId))
    }

    // Format activities for Gantt
    const activities = program.activities.map((a) => ({
      activityId: a.activityId,
      activityCode: a.activityCode,
      activityName: a.activityName,
      activityType: a.activityType,
      isMilestone: a.isMilestone,
      sequenceNo: a.sequenceNo,
      level: activityLevelMap.get(a.activityId) ?? 0,
      parentActivityId: a.parentActivityId,
      plannedStartDate: a.plannedStartDate?.toISOString() ?? null,
      plannedEndDate: a.plannedEndDate?.toISOString() ?? null,
      durationDays: a.durationDays,
      progressPercent: a.progressPercent,
      weight: a.weight,
      status: a.status
        ? { code: a.status.statusCode, name: a.status.statusName }
        : null,
      // Monthly timing marks
      monthlyTiming: a.timings.map((t) => ({
        month: t.periodMonth,
        fiscalYearId: t.fiscalYearId,
        planned: t.planned,
        actual: t.actual,
      })),
    }))

    // Dependencies
    const dependencies = program.activities.flatMap((a) =>
      a.predecessorDeps.map((d) => ({
        id: d.dependencyId,
        from: d.predecessorActivityId,
        to: a.activityId,
        type: d.dependencyType,
        lagDays: d.lagDays,
        fromName: d.predecessor.activityName,
        toName: a.activityName,
      }))
    )

    // Today line
    const today = new Date().toISOString()

    // Baseline (progress history as baseline S-curve)
    const baseline = program.progressHistory
      .filter((ph) => ph.plannedProgressPercent !== null)
      .map((ph) => ({
        date: ph.reportDate.toISOString(),
        plannedPercent: ph.plannedProgressPercent,
      }))

    return NextResponse.json({
      programId: program.programId,
      programName: program.programName,
      plannedStartDate: program.plannedStartDate?.toISOString() ?? null,
      plannedEndDate: program.plannedEndDate?.toISOString() ?? null,
      activities,
      dependencies,
      today,
      baseline,
    })
  } catch (error) {
    console.error('Gantt API error:', error)
    return NextResponse.json(
      { error: 'Failed to fetch Gantt data' },
      { status: 500 }
    )
  }
}
