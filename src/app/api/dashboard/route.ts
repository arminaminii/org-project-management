import { db } from '@/lib/db'
import { NextResponse } from 'next/server'

export async function GET() {
  try {
    // --- Programs ---
    const programs = await db.program.findMany({
      where: { isActive: true, deletedAt: null },
      include: {
        status: true,
        activities: {
          where: { isActive: true, deletedAt: null },
          select: { progressPercent: true, weight: true },
        },
      },
    })

    const totalPrograms = programs.length
    const activePrograms = programs.filter(
      (p) => p.status?.statusCode === 'IN_PROGRESS_PROG'
    ).length
    const completedPrograms = programs.filter(
      (p) => p.status?.statusCode === 'COMPLETED_PROG'
    ).length
    const delayedPrograms = programs.filter(
      (p) => p.status?.statusCode === 'DELAYED_PROG'
    ).length

    // Weighted average progress across all programs
    let totalWeightedProgress = 0
    let totalWeight = 0
    for (const prog of programs) {
      const progWeight = prog.overallWeight ?? 1
      totalWeightedProgress += prog.progressPercent * progWeight
      totalWeight += progWeight
    }
    const averageProgress =
      totalWeight > 0 ? totalWeightedProgress / totalWeight : 0

    // --- Status breakdown ---
    const statusMap = new Map<string, number>()
    for (const p of programs) {
      const code = p.status?.statusCode ?? 'UNKNOWN'
      statusMap.set(code, (statusMap.get(code) ?? 0) + 1)
    }
    const programsByStatus = Object.fromEntries(statusMap)

    // --- Activities ---
    const allActivities = await db.activity.findMany({
      where: { isActive: true, deletedAt: null },
      include: { status: true },
    })
    const totalActivities = allActivities.length
    const delayedActivities = allActivities.filter(
      (a) => a.status?.statusCode === 'DELAYED_ACT'
    ).length

    // Upcoming milestones (future milestone activities)
    const now = new Date()
    const upcomingMilestones = await db.activity.count({
      where: {
        isActive: true,
        deletedAt: null,
        isMilestone: true,
        plannedEndDate: { gte: now },
      },
    })

    // --- Recent activities (last 5 updated) ---
    const recentActivities = await db.activity.findMany({
      where: { isActive: true, deletedAt: null },
      orderBy: { updatedAt: 'desc' },
      take: 5,
      include: {
        status: true,
        program: { select: { programId: true, programName: true } },
      },
    })

    // --- Monthly progress trend ---
    const progressHistory = await db.progressHistory.findMany({
      where: { programId: { not: null } },
      orderBy: { reportDate: 'asc' },
    })

    const monthlyTrendMap = new Map<
      string,
      { planned: number; actual: number; count: number }
    >()
    for (const ph of progressHistory) {
      const key = ph.reportDate.toISOString().slice(0, 7) // YYYY-MM
      const entry = monthlyTrendMap.get(key) ?? {
        planned: 0,
        actual: 0,
        count: 0,
      }
      entry.planned += ph.plannedProgressPercent ?? 0
      entry.actual += ph.actualProgressPercent ?? 0
      entry.count += 1
      monthlyTrendMap.set(key, entry)
    }
    const monthlyProgressTrend = Array.from(monthlyTrendMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, data]) => ({
        month,
        plannedAvg: data.count > 0 ? data.planned / data.count : 0,
        actualAvg: data.count > 0 ? data.actual / data.count : 0,
      }))

    const responseData = {
      totalPrograms,
      activePrograms,
      completedPrograms,
      delayedPrograms,
      averageProgress: Math.round(averageProgress * 100) / 100,
      totalActivities,
      delayedActivities,
      upcomingMilestones,
      programsByStatus,
      recentActivities: recentActivities.map((a) => ({
        activityId: a.activityId,
        activityName: a.activityName,
        progressPercent: a.progressPercent,
        status: a.status
          ? { code: a.status.statusCode, name: a.status.statusName }
          : null,
        program: a.program,
        updatedAt: a.updatedAt?.toISOString() ?? null,
      })),
      monthlyProgressTrend,
    }

    // Set cache headers — cache for 30 seconds
    const headers = new Headers()
    headers.set('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=300')
    return NextResponse.json(responseData, { headers })
  } catch (error) {
    console.error('Dashboard API error:', error)
    return NextResponse.json(
      { error: 'Failed to fetch dashboard data' },
      { status: 500 }
    )
  }
}
