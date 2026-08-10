import { db } from '@/lib/db'
import { NextResponse } from 'next/server'
import { assessProgramRisk } from '@/lib/risk-analysis'
import { calculateCriticalPath } from '@/lib/critical-path'

export async function GET() {
  try {
    // Fetch all active programs
    const programs = await db.program.findMany({
      where: {
        isActive: true,
        deletedAt: null,
        statusId: { not: null },
      },
      include: {
        status: {
          select: { statusCode: true },
        },
        activities: {
          where: { isActive: true, deletedAt: null },
          include: {
            status: {
              select: { statusCode: true },
            },
            predecessorDeps: true,
          },
          orderBy: { sequenceNo: 'asc' },
        },
      },
    })

    const now = new Date()
    const assessments: Array<{
      programId: number
      programName: string
      programCode: string
      progressPercent: number
      riskLevel: string
      riskScore: number
      riskFactors: Array<{
        type: string
        description: string
        severity: number
        weight: number
      }>
      status: string | null
    }> = []

    for (const program of programs) {
      // Skip completed programs
      const statusCode = program.status?.statusCode?.toUpperCase() ?? ''
      if (statusCode === 'COMPLETED' || program.progressPercent >= 100) continue

      // Prepare activities for risk analysis
      const activities = program.activities.map((a) => ({
        activityId: a.activityId,
        activityName: a.activityName,
        progressPercent: a.progressPercent,
        plannedStartDate: a.plannedStartDate,
        plannedEndDate: a.plannedEndDate,
        isMilestone: a.isMilestone,
        status: a.status?.statusCode ?? '',
      }))

      // Prepare dependencies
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

      // Calculate critical path for this program
      const cpActivities = program.activities.map((a) => ({
        activityId: a.activityId,
        activityName: a.activityName,
        durationDays: a.durationDays ?? 0,
        plannedStartDate: a.plannedStartDate,
        plannedEndDate: a.plannedEndDate,
      }))

      const cpResult = calculateCriticalPath({
        activities: cpActivities,
        dependencies: Array.from(depMap.values()),
      })

      // Assess risk
      const assessment = assessProgramRisk({
        program: {
          programId: program.programId,
          programName: program.programName,
          progressPercent: program.progressPercent,
          plannedStartDate: program.plannedStartDate,
          plannedEndDate: program.plannedEndDate,
          status: statusCode,
        },
        activities,
        dependencies: Array.from(depMap.values()),
        criticalPathActivityIds: cpResult.criticalPath,
        now,
      })

      assessments.push({
        programId: assessment.entityId,
        programName: assessment.entityName,
        programCode: program.programCode,
        progressPercent: program.progressPercent,
        riskLevel: assessment.riskLevel,
        riskScore: assessment.overallScore,
        riskFactors: assessment.riskFactors.map((f) => ({
          type: f.type,
          description: f.description,
          severity: f.severity,
          weight: f.weight,
        })),
        status: statusCode,
      })
    }

    // Sort by risk score (highest first)
    assessments.sort((a, b) => b.riskScore - a.riskScore)

    return NextResponse.json({
      assessments,
      summary: {
        totalAssessed: assessments.length,
        highRisk: assessments.filter((a) => a.riskLevel === 'HIGH').length,
        mediumRisk: assessments.filter((a) => a.riskLevel === 'MEDIUM').length,
        lowRisk: assessments.filter((a) => a.riskLevel === 'LOW').length,
      },
    })
  } catch (error) {
    console.error('At Risk API error:', error)
    return NextResponse.json(
      { error: 'Failed to assess risk' },
      { status: 500 }
    )
  }
}
