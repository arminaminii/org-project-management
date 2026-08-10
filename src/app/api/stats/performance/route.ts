import { db } from '@/lib/db'
import { NextResponse } from 'next/server'

export async function GET() {
  try {
    // Get all managements
    const managements = await db.organization.findMany({
      where: {
        organizationType: 'MANAGEMENT',
        isActive: true,
        deletedAt: null,
      },
      select: {
        organizationId: true,
        organizationName: true,
        organizationCode: true,
      },
      orderBy: { sortOrder: 'asc' },
    })

    // Get progress history grouped by program for all programs under these managements
    const managementIds = managements.map((m) => m.organizationId)

    const programs = await db.program.findMany({
      where: {
        ownerUnitId: { in: managementIds },
        isActive: true,
        deletedAt: null,
      },
      select: {
        programId: true,
        ownerUnitId: true,
        progressHistory: {
          orderBy: { reportDate: 'asc' },
        },
      },
    })

    // Build matrix: managementId -> month -> average actual progress
    const matrix = new Map<
      number,
      Map<string, { total: number; count: number }>
    >()

    for (const prog of programs) {
      const mgmtId = prog.ownerUnitId
      if (!matrix.has(mgmtId)) {
        matrix.set(mgmtId, new Map())
      }
      const mgmtData = matrix.get(mgmtId)!

      for (const ph of prog.progressHistory) {
        const month = ph.reportDate.toISOString().slice(0, 7) // YYYY-MM
        const entry = mgmtData.get(month) ?? { total: 0, count: 0 }
        entry.total += ph.actualProgressPercent ?? 0
        entry.count += 1
        mgmtData.set(month, entry)
      }
    }

    // Collect all months
    const allMonths = new Set<string>()
    for (const [, monthData] of matrix) {
      for (const month of monthData.keys()) {
        allMonths.add(month)
      }
    }
    const sortedMonths = Array.from(allMonths).sort()

    // Build heatmap data
    const heatmap = managements.map((m) => {
      const mgmtData = matrix.get(m.organizationId)
      const monthValues: Record<string, number | null> = {}

      for (const month of sortedMonths) {
        const entry = mgmtData?.get(month)
        monthValues[month] = entry && entry.count > 0
          ? Math.round((entry.total / entry.count) * 100) / 100
          : null
      }

      return {
        managementId: m.organizationId,
        managementName: m.organizationName,
        managementCode: m.organizationCode,
        values: monthValues,
      }
    })

    return NextResponse.json({
      months: sortedMonths,
      managements: managements.map((m) => ({
        id: m.organizationId,
        name: m.organizationName,
        code: m.organizationCode,
      })),
      heatmap,
    })
  } catch (error) {
    console.error('Performance stats API error:', error)
    return NextResponse.json(
      { error: 'Failed to fetch performance data' },
      { status: 500 }
    )
  }
}
