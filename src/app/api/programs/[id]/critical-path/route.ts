import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { calculateCriticalPath } from '@/lib/critical-path'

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

    // Fetch program with activities and dependencies
    const program = await db.program.findUnique({
      where: { programId },
      include: {
        activities: {
          where: { isActive: true, deletedAt: null },
          include: {
            predecessorDeps: true,
            successorDeps: true,
          },
        },
      },
    })

    if (!program || !program.isActive || program.deletedAt) {
      return NextResponse.json({ error: 'Program not found' }, { status: 404 })
    }

    // Prepare activities for CPM
    const activities = program.activities.map((a) => ({
      activityId: a.activityId,
      activityName: a.activityName,
      durationDays: a.durationDays ?? 0,
      plannedStartDate: a.plannedStartDate,
      plannedEndDate: a.plannedEndDate,
    }))

    // Collect all unique dependencies
    const depMap = new Map<number, {
      predecessorActivityId: number
      successorActivityId: number
      dependencyType: string
      lagDays: number
    }>()

    for (const a of program.activities) {
      for (const d of a.predecessorDeps) {
        depMap.set(d.dependencyId, {
          predecessorActivityId: d.predecessorActivityId,
          successorActivityId: d.successorActivityId,
          dependencyType: d.dependencyType,
          lagDays: d.lagDays,
        })
      }
    }

    const dependencies = Array.from(depMap.values())

    // Calculate critical path
    const result = calculateCriticalPath({ activities, dependencies })

    return NextResponse.json({
      criticalPath: result.criticalPath,
      nodes: result.nodes,
      projectDuration: result.projectDuration,
    })
  } catch (error) {
    console.error('Critical Path API error:', error)
    return NextResponse.json(
      { error: 'Failed to calculate critical path' },
      { status: 500 }
    )
  }
}
