import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { assessProgramRisk } from '@/lib/risk-analysis'
import { calculateCriticalPath } from '@/lib/critical-path'

// ============================================================================
// GET /api/reports/at-risk — At-Risk Programs & Activities
//
// A program/activity is "at risk" if:
//   (actual progress / expected progress by date) < 0.7
//
// Also uses the existing multi-factor risk analysis from risk-analysis.ts
// ============================================================================

/**
 * Calculate expected progress percentage based on time elapsed.
 * If startDate is in the future, expected is 0.
 * If endDate is in the past, expected is 100.
 * Otherwise: (now - start) / (end - start) * 100
 */
function expectedProgressByDate(
  startDate: Date | null,
  endDate: Date | null,
  now: Date
): number {
  if (!startDate || !endDate) return 0
  const totalDuration = endDate.getTime() - startDate.getTime()
  if (totalDuration <= 0) return 100
  const elapsed = now.getTime() - startDate.getTime()
  if (elapsed <= 0) return 0
  if (elapsed >= totalDuration) return 100
  return (elapsed / totalDuration) * 100
}

export async function GET(_request: NextRequest) {
  try {
    // Fetch all active programs with their activities
    const programs = await db.program.findMany({
      where: {
        isActive: true,
        deletedAt: null,
        statusId: { not: null },
      },
      include: {
        status: {
          select: { statusCode: true, statusName: true },
        },
        activities: {
          where: { isActive: true, deletedAt: null },
          include: {
            status: {
              select: { statusCode: true, statusName: true },
            },
            predecessorDeps: true,
          },
          orderBy: { sequenceNo: 'asc' },
        },
      },
    })

    const now = new Date()
    const AT_RISK_THRESHOLD = 0.7

    const programAssessments: Array<{
      programId: number
      programName: string
      programCode: string
      progressPercent: number
      expectedProgress: number
      progressRatio: number
      isAtRisk: boolean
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

    const activityAssessments: Array<{
      activityId: number
      activityName: string
      programId: number
      programName: string
      progressPercent: number
      expectedProgress: number
      progressRatio: number
      isAtRisk: boolean
    }> = []

    for (const program of programs) {
      const statusCode = program.status?.statusCode?.toUpperCase() ?? ''

      // Calculate expected progress for program
      const progExpected = expectedProgressByDate(
        program.plannedStartDate,
        program.plannedEndDate,
        now
      )
      const progRatio = progExpected > 0 ? program.progressPercent / progExpected : 1
      const progIsAtRisk = progExpected > 0 && progRatio < AT_RISK_THRESHOLD

      // Skip completed programs from detailed risk analysis
      if (statusCode !== 'COMPLETED_PROG' && program.progressPercent < 100) {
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

        // Calculate critical path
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

        programAssessments.push({
          programId: assessment.entityId,
          programName: assessment.entityName,
          programCode: program.programCode,
          progressPercent: program.progressPercent,
          expectedProgress: Math.round(progExpected * 10) / 10,
          progressRatio: Math.round(progRatio * 100) / 100,
          isAtRisk: progIsAtRisk,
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

      // Check individual activities for at-risk
      for (const activity of program.activities) {
        if (activity.progressPercent >= 100) continue
        const actExpected = expectedProgressByDate(
          activity.plannedStartDate,
          activity.plannedEndDate,
          now
        )
        if (actExpected <= 0) continue
        const actRatio = activity.progressPercent / actExpected
        const actIsAtRisk = actRatio < AT_RISK_THRESHOLD

        if (actIsAtRisk) {
          activityAssessments.push({
            activityId: activity.activityId,
            activityName: activity.activityName,
            programId: program.programId,
            programName: program.programName,
            progressPercent: activity.progressPercent,
            expectedProgress: Math.round(actExpected * 10) / 10,
            progressRatio: Math.round(actRatio * 100) / 100,
            isAtRisk: true,
          })
        }
      }
    }

    // Sort programs by risk score (highest first)
    programAssessments.sort((a, b) => b.riskScore - a.riskScore)

    const atRiskPrograms = programAssessments.filter((a) => a.isAtRisk)

    return NextResponse.json({
      programs: programAssessments,
      atRiskActivities: activityAssessments,
      summary: {
        totalAssessed: programAssessments.length,
        atRiskCount: atRiskPrograms.length + activityAssessments.length,
        atRiskPrograms: atRiskPrograms.length,
        atRiskActivities: activityAssessments.length,
        highRisk: programAssessments.filter((a) => a.riskLevel === 'HIGH').length,
        mediumRisk: programAssessments.filter((a) => a.riskLevel === 'MEDIUM').length,
        lowRisk: programAssessments.filter((a) => a.riskLevel === 'LOW').length,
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
