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

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)

    const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10))
    const limit = Math.min(
      100,
      Math.max(1, parseInt(searchParams.get('limit') ?? '20', 10))
    )
    const status = searchParams.get('status')
    const deputyId = searchParams.get('deputyId')
    const managementId = searchParams.get('managementId')
    const search = searchParams.get('search')
    const sortBy = searchParams.get('sortBy') ?? 'programName'
    const sortOrder = searchParams.get('sortOrder') ?? 'asc'

    // Build where clause
    const where: Record<string, unknown> = {
      isActive: true,
      deletedAt: null,
    }

    if (status) {
      where.status = { statusCode: status }
    }

    if (managementId) {
      where.ownerUnitId = parseInt(managementId, 10)
    }

    if (deputyId) {
      where.ownerUnit = {
        parentOrganizationId: parseInt(deputyId, 10),
      }
    }

    if (search) {
      where.OR = [
        { programName: { contains: search } },
        { programCode: { contains: search } },
        { projectTitle: { contains: search } },
      ]
    }

    // Determine sort
    const sortFieldMap: Record<string, string> = {
      programName: 'programName',
      programCode: 'programCode',
      progressPercent: 'progressPercent',
      plannedStartDate: 'plannedStartDate',
      plannedEndDate: 'plannedEndDate',
      createdAt: 'createdAt',
      updatedAt: 'updatedAt',
    }
    const prismaSortField = sortFieldMap[sortBy] ?? 'programName'
    const order = sortOrder === 'desc' ? 'desc' : 'asc'

    const [programs, total] = await Promise.all([
      db.program.findMany({
        where,
        include: {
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
          status: true,
          activities: {
            where: { isActive: true, deletedAt: null },
            select: {
              activityId: true,
              progressPercent: true,
              weight: true,
              parentActivityId: true,
            },
          },
        },
        orderBy: { [prismaSortField]: order },
        skip: (page - 1) * limit,
        take: limit,
      }),
      db.program.count({ where }),
    ])

    const items = programs.map((p) => {
      // Count hierarchical activities (top-level + children)
      const topLevelActivities = p.activities.filter(
        (a) => a.parentActivityId === null
      )
      const totalActivities = p.activities.length
      const hierarchicalCount = topLevelActivities.length

      return {
        programId: p.programId,
        programCode: p.programCode,
        programName: p.programName,
        projectTitle: p.projectTitle,
        goal: p.goal,
        plannedStartDate: p.plannedStartDate?.toISOString() ?? null,
        plannedEndDate: p.plannedEndDate?.toISOString() ?? null,
        progressPercent: p.progressPercent,
        weightedProgress: Math.round(calculateWeightedProgress(p.activities) * 100) / 100,
        overallWeight: p.overallWeight,
        ownerUnit: p.ownerUnit,
        status: p.status
          ? {
              statusId: p.status.statusId,
              code: p.status.statusCode,
              name: p.status.statusName,
            }
          : null,
        activityCount: totalActivities,
        topLevelActivityCount: hierarchicalCount,
        fiscalYearId: p.fiscalYearId,
        priority: p.priority,
        updatedAt: p.updatedAt?.toISOString() ?? null,
      }
    })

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
    console.error('Programs API error:', error)
    return NextResponse.json(
      { error: 'Failed to fetch programs' },
      { status: 500 }
    )
  }
}
