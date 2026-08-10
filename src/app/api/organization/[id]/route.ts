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
    const orgId = parseInt(id, 10)
    if (isNaN(orgId)) {
      return NextResponse.json({ error: 'Invalid organization ID' }, { status: 400 })
    }

    const org = await db.organization.findUnique({
      where: { organizationId: orgId },
      include: {
        aliases: { where: { isActive: true } },
        parent: true,
        children: {
          where: { isActive: true, deletedAt: null },
          orderBy: { sortOrder: 'asc' },
        },
        ownedPrograms: {
          where: { isActive: true, deletedAt: null },
          include: {
            status: true,
            activities: {
              where: { isActive: true, deletedAt: null },
              select: { progressPercent: true, weight: true },
            },
          },
        },
      },
    })

    if (!org || !org.isActive || org.deletedAt) {
      return NextResponse.json(
        { error: 'Organization not found' },
        { status: 404 }
      )
    }

    // Calculate aggregated progress for this node
    const progressValues: number[] = []
    for (const prog of org.ownedPrograms) {
      progressValues.push(calculateWeightedProgress(prog.activities))
    }
    const aggregatedProgress =
      progressValues.length > 0
        ? progressValues.reduce((s, v) => s + v, 0) / progressValues.length
        : 0

    const base = {
      organizationId: org.organizationId,
      organizationCode: org.organizationCode,
      organizationName: org.organizationName,
      organizationType: org.organizationType,
      hierarchyLevel: org.hierarchyLevel,
      hierarchyPath: org.hierarchyPath,
      sortOrder: org.sortOrder,
      parentOrganizationId: org.parentOrganizationId,
      parent: org.parent
        ? {
            organizationId: org.parent.organizationId,
            organizationName: org.parent.organizationName,
            organizationType: org.parent.organizationType,
          }
        : null,
      aliases: org.aliases.map((a) => ({
        aliasId: a.aliasId,
        aliasName: a.aliasName,
        aliasType: a.aliasType,
        source: a.source,
        confidenceScore: a.confidenceScore,
      })),
      children: org.children.map((c) => ({
        organizationId: c.organizationId,
        organizationCode: c.organizationCode,
        organizationName: c.organizationName,
        organizationType: c.organizationType,
        hierarchyLevel: c.hierarchyLevel,
      })),
      programs: org.ownedPrograms.map((p) => ({
        programId: p.programId,
        programName: p.programName,
        programCode: p.programCode,
        progressPercent: p.progressPercent,
        status: p.status
          ? { code: p.status.statusCode, name: p.status.statusName }
          : null,
        weightedProgress: Math.round(calculateWeightedProgress(p.activities) * 100) / 100,
      })),
      programCount: org.ownedPrograms.length,
      aggregatedProgress: Math.round(aggregatedProgress * 100) / 100,
    }

    // DEPUTY: include management performance comparison
    if (org.organizationType === 'DEPUTY') {
      const managements = org.children.filter(
        (c) => c.organizationType === 'MANAGEMENT'
      )
      const mgmtPerformance = []
      for (const mgmt of managements) {
        const mgmtPrograms = await db.program.findMany({
          where: {
            ownerUnitId: mgmt.organizationId,
            isActive: true,
            deletedAt: null,
          },
          include: {
            activities: {
              where: { isActive: true, deletedAt: null },
              select: { progressPercent: true, weight: true },
            },
          },
        })
        const progValues = mgmtPrograms.map((p) =>
          calculateWeightedProgress(p.activities)
        )
        const avg =
          progValues.length > 0
            ? progValues.reduce((s, v) => s + v, 0) / progValues.length
            : 0
        mgmtPerformance.push({
          organizationId: mgmt.organizationId,
          organizationName: mgmt.organizationName,
          programCount: mgmtPrograms.length,
          averageProgress: Math.round(avg * 100) / 100,
        })
      }

      return NextResponse.json({
        ...base,
        managementPerformance: mgmtPerformance.sort(
          (a, b) => b.averageProgress - a.averageProgress
        ),
      })
    }

    // MANAGEMENT: include project list with progress
    if (org.organizationType === 'MANAGEMENT') {
      const projectList = org.ownedPrograms.map((p) => ({
        programId: p.programId,
        programName: p.programName,
        programCode: p.programCode,
        projectTitle: p.projectTitle,
        progressPercent: p.progressPercent,
        weightedProgress: Math.round(calculateWeightedProgress(p.activities) * 100) / 100,
        status: p.status
          ? { code: p.status.statusCode, name: p.status.statusName }
          : null,
        plannedStartDate: p.plannedStartDate?.toISOString() ?? null,
        plannedEndDate: p.plannedEndDate?.toISOString() ?? null,
      }))

      return NextResponse.json({
        ...base,
        projectList,
      })
    }

    return NextResponse.json(base)
  } catch (error) {
    console.error('Organization detail API error:', error)
    return NextResponse.json(
      { error: 'Failed to fetch organization' },
      { status: 500 }
    )
  }
}
