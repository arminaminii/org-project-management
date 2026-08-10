import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { canCreate, canView, hasPermission, type Role } from '@/lib/rbac'
import { validateProgram } from '@/lib/validation'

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

// ---------------------------------------------------------------------------
// GET /api/programs — List programs (auth + RBAC required)
// ---------------------------------------------------------------------------

export async function GET(request: NextRequest) {
  try {
    // Auth check
    const session = await getSession()
    if (!session) {
      return NextResponse.json(
        { error: 'دسترسی غیرمجاز' },
        { status: 401 }
      )
    }

    // RBAC: everyone can view
    if (!canView(session.role as Role)) {
      return NextResponse.json(
        { error: 'شما دسترسی مشاهده برنامه‌ها را ندارید' },
        { status: 403 }
      )
    }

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
    const progressMin = searchParams.get('progressMin')
    const progressMax = searchParams.get('progressMax')
    const dateFrom = searchParams.get('dateFrom')
    const dateTo = searchParams.get('dateTo')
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

    // Progress range filter
    if (progressMin || progressMax) {
      const progressFilter: Record<string, number> = {}
      if (progressMin) progressFilter.gte = parseFloat(progressMin)
      if (progressMax) progressFilter.lte = parseFloat(progressMax)
      where.progressPercent = progressFilter
    }

    // Date range filter (on plannedStartDate)
    if (dateFrom || dateTo) {
      const dateFilter: Record<string, Date> = {}
      if (dateFrom) dateFilter.gte = new Date(dateFrom)
      if (dateTo) dateFilter.lte = new Date(dateTo)
      where.plannedStartDate = dateFilter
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

    // Set cache headers — cache for 1 minute
    const headers = new Headers()
    headers.set('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300')
    return NextResponse.json({
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    }, { headers })
  } catch (error) {
    console.error('Programs API error:', error)
    return NextResponse.json(
      { error: 'Failed to fetch programs' },
      { status: 500 }
    )
  }
}

// ---------------------------------------------------------------------------
// POST /api/programs — Create a new program (auth + canCreate + validation)
// ---------------------------------------------------------------------------

export async function POST(request: NextRequest) {
  try {
    // Auth check
    const session = await getSession()
    if (!session) {
      return NextResponse.json(
        { error: 'دسترسی غیرمجاز' },
        { status: 401 }
      )
    }

    // RBAC: only PROJECT_MANAGER and above can create
    if (!canCreate(session.role as Role)) {
      return NextResponse.json(
        { error: 'شما دسترسی ایجاد برنامه را ندارید' },
        { status: 403 }
      )
    }

    const body = await request.json()

    // Validation
    const validation = validateProgram(body)
    if (!validation.valid) {
      return NextResponse.json(
        { error: 'خطا در اعتبارسنجی', errors: validation.errors },
        { status: 400 }
      )
    }

    // Create the program
    const program = await db.program.create({
      data: {
        programCode: body.programCode,
        programName: body.programName,
        projectTitle: body.projectTitle ?? null,
        ownerUnitId: body.ownerUnitId,
        fiscalYearId: body.fiscalYearId,
        programNumber: body.programNumber ?? null,
        goal: body.goal ?? null,
        description: body.description ?? null,
        plannedStartDate: body.plannedStartDate
          ? new Date(body.plannedStartDate)
          : null,
        plannedEndDate: body.plannedEndDate
          ? new Date(body.plannedEndDate)
          : null,
        overallWeight: body.overallWeight ?? null,
        priority: body.priority ?? null,
        statusId: body.statusId ?? null,
        progressPercent: body.progressPercent ?? 0,
        parentProgramId: body.parentProgramId ?? null,
        createdBy: session.userId,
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
      },
    })

    // Audit log
    await db.auditLog.create({
      data: {
        tableName: 'Program',
        rowPk: program.programId,
        action: 'I',
        newData: JSON.stringify(program),
        changedBy: session.userId,
      },
    })

    return NextResponse.json(program, { status: 201 })
  } catch (error) {
    console.error('Create program error:', error)
    return NextResponse.json(
      { error: 'خطا در ایجاد برنامه' },
      { status: 500 }
    )
  }
}
