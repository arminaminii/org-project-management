import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'

/**
 * GET /api/audit
 * Query audit log entries with optional filters.
 *
 * Query params:
 *  - tableName: filter by table name (e.g. "Program", "Activity")
 *  - action: filter by action type (I/U/D)
 *  - userId: filter by changedBy user
 *  - entityId: filter by rowPk (specific entity ID)
 *  - dateFrom: filter changedAt >= dateFrom (ISO string)
 *  - dateTo: filter changedAt <= dateTo (ISO string)
 *  - limit: page size (default 50, max 200)
 *  - offset: skip count (default 0)
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)

    const tableName = searchParams.get('tableName')
    const action = searchParams.get('action')
    const userId = searchParams.get('userId')
    const entityId = searchParams.get('entityId')
    const dateFrom = searchParams.get('dateFrom')
    const dateTo = searchParams.get('dateTo')
    const limit = Math.min(
      200,
      Math.max(1, parseInt(searchParams.get('limit') ?? '50', 10))
    )
    const offset = Math.max(0, parseInt(searchParams.get('offset') ?? '0', 10))

    // Build where clause
    const where: Record<string, unknown> = {}

    if (tableName) {
      where.tableName = tableName
    }

    if (action && ['I', 'U', 'D'].includes(action)) {
      where.action = action
    }

    if (userId) {
      where.changedBy = parseInt(userId, 10)
    }

    if (entityId) {
      where.rowPk = parseInt(entityId, 10)
    }

    if (dateFrom || dateTo) {
      where.changedAt = {}
      if (dateFrom) {
        where.changedAt.gte = new Date(dateFrom)
      }
      if (dateTo) {
        where.changedAt.lte = new Date(dateTo)
      }
    }

    const [entries, total] = await Promise.all([
      db.auditLog.findMany({
        where,
        include: {
          changer: {
            select: {
              userId: true,
              username: true,
              fullName: true,
            },
          },
        },
        orderBy: { changedAt: 'desc' },
        skip: offset,
        take: limit,
      }),
      db.auditLog.count({ where }),
    ])

    const items = entries.map((e) => ({
      auditId: e.auditId,
      tableName: e.tableName,
      rowPk: e.rowPk,
      action: e.action,
      oldData: e.oldData ? JSON.parse(e.oldData) : null,
      newData: e.newData ? JSON.parse(e.newData) : null,
      changedBy: e.changedBy,
      changedByName: e.changer?.fullName ?? e.changer?.username ?? null,
      changedAt: e.changedAt.toISOString(),
    }))

    return NextResponse.json({
      items,
      pagination: {
        offset,
        limit,
        total,
        hasMore: offset + limit < total,
      },
    })
  } catch (error) {
    console.error('Audit log API error:', error)
    return NextResponse.json(
      { error: 'Failed to fetch audit log' },
      { status: 500 }
    )
  }
}
