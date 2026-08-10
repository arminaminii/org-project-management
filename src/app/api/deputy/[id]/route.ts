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
    const deputyId = parseInt(id, 10)
    if (isNaN(deputyId)) {
      return NextResponse.json({ error: 'Invalid deputy ID' }, { status: 400 })
    }

    // Get deputy info
    const deputy = await db.organization.findUnique({
      where: { organizationId: deputyId },
      include: {
        aliases: { where: { isActive: true } },
        children: {
          where: { isActive: true, deletedAt: null, organizationType: 'MANAGEMENT' },
          orderBy: { sortOrder: 'asc' },
        },
      },
    })

    if (!deputy || deputy.organizationType !== 'DEPUTY' || !deputy.isActive) {
      return NextResponse.json({ error: 'Deputy not found' }, { status: 404 })
    }

    // Get all programs under this deputy (via child managements)
    const managementIds = deputy.children.map((c) => c.organizationId)

    const programs = await db.program.findMany({
      where: {
        ownerUnitId: { in: managementIds },
        isActive: true,
        deletedAt: null,
      },
      include: {
        ownerUnit: {
          select: {
            organizationId: true,
            organizationName: true,
            organizationCode: true,
          },
        },
        status: true,
        activities: {
          where: { isActive: true, deletedAt: null },
          select: { progressPercent: true, weight: true },
        },
      },
    })

    // Management list with progress
    const managementProgress = new Map<number, { total: number; progress: number[] }>()
    for (const mgmt of deputy.children) {
      managementProgress.set(mgmt.organizationId, { total: 0, progress: [] })
    }

    for (const prog of programs) {
      const wp = calculateWeightedProgress(prog.activities)
      const entry = managementProgress.get(prog.ownerUnit.organizationId)
      if (entry) {
        entry.total += 1
        entry.progress.push(wp)
      }
    }

    const managementList = deputy.children.map((c) => {
      const data = managementProgress.get(c.organizationId)
      const avgProgress =
        data && data.progress.length > 0
          ? data.progress.reduce((s, v) => s + v, 0) / data.progress.length
          : 0
      return {
        organizationId: c.organizationId,
        organizationCode: c.organizationCode,
        organizationName: c.organizationName,
        programCount: data?.total ?? 0,
        averageProgress: Math.round(avgProgress * 100) / 100,
      }
    })

    // Performance ranking
    const performanceRanking = [...managementList].sort(
      (a, b) => b.averageProgress - a.averageProgress
    )

    // Program summary
    const totalPrograms = programs.length
    const completedPrograms = programs.filter(
      (p) => p.status?.statusCode === 'COMPLETED_PROG'
    ).length
    const inProgressPrograms = programs.filter(
      (p) => p.status?.statusCode === 'IN_PROGRESS_PROG'
    ).length

    // Delayed projects
    const now = new Date()
    const delayedPrograms = programs.filter(
      (p) =>
        (p.plannedEndDate && p.plannedEndDate < now && p.progressPercent < 100) ||
        p.status?.statusCode === 'DELAYED_PROG'
    )

    return NextResponse.json({
      deputy: {
        organizationId: deputy.organizationId,
        organizationCode: deputy.organizationCode,
        organizationName: deputy.organizationName,
        hierarchyLevel: deputy.hierarchyLevel,
        aliases: deputy.aliases.map((a) => ({
          aliasId: a.aliasId,
          aliasName: a.aliasName,
          aliasType: a.aliasType,
        })),
      },
      managementList,
      performanceRanking,
      programSummary: {
        total: totalPrograms,
        completed: completedPrograms,
        inProgress: inProgressPrograms,
        delayed: delayedPrograms.length,
      },
      delayedPrograms: delayedPrograms.map((p) => ({
        programId: p.programId,
        programName: p.programName,
        programCode: p.programCode,
        ownerUnit: p.ownerUnit.organizationName,
        progressPercent: p.progressPercent,
        plannedEndDate: p.plannedEndDate?.toISOString() ?? null,
        status: p.status
          ? { code: p.status.statusCode, name: p.status.statusName }
          : null,
      })),
    })
  } catch (error) {
    console.error('Deputy API error:', error)
    return NextResponse.json(
      { error: 'Failed to fetch deputy data' },
      { status: 500 }
    )
  }
}
