// ============================================================================
//  Risk Analysis Utilities
//  Detects at-risk programs and activities based on various risk factors
// ============================================================================

export interface RiskFactor {
  type: 'LOW_PROGRESS' | 'SCHEDULE_DELAY' | 'MISSED_MILESTONE' | 'CRITICAL_DEPENDENCY' | 'HIGH_FLOAT_RISK'
  description: string // Persian
  severity: number  // 1-5
  weight: number
}

export interface RiskAssessment {
  entityId: number
  entityType: 'PROGRAM' | 'ACTIVITY'
  entityName: string
  riskLevel: 'HIGH' | 'MEDIUM' | 'LOW'
  riskFactors: RiskFactor[]
  overallScore: number  // 0-100
}

interface ProgramInput {
  programId: number
  programName: string
  progressPercent: number
  plannedStartDate: Date | null
  plannedEndDate: Date | null
  status: string
}

interface ActivityInput {
  activityId: number
  activityName: string
  progressPercent: number
  plannedStartDate: Date | null
  plannedEndDate: Date | null
  isMilestone: boolean
  status: string
}

interface DependencyInput {
  predecessorActivityId: number
  successorActivityId: number
}

// Risk factor weights
const WEIGHTS = {
  LOW_PROGRESS: 25,
  SCHEDULE_DELAY: 30,
  MISSED_MILESTONE: 20,
  CRITICAL_DEPENDENCY: 15,
  HIGH_FLOAT_RISK: 10,
} as const

/**
 * Assess risk for a program based on multiple risk factors.
 *
 * Risk factors:
 * 1. LOW_PROGRESS: progress < 50% and > 50% of time elapsed → severity based on gap
 * 2. SCHEDULE_DELAY: planned end date passed but not completed → severity based on days overdue
 * 3. MISSED_MILESTONE: milestone with end date past and not completed → severity 5
 * 4. CRITICAL_DEPENDENCY: on critical path and delayed → severity 4
 * 5. HIGH_FLOAT_RISK: very low float and in progress → severity 3
 *
 * overallScore = weighted sum of risk factors (normalized to 0-100)
 * riskLevel: HIGH if score > 60, MEDIUM if > 30, LOW otherwise
 */
export function assessProgramRisk(params: {
  program: ProgramInput
  activities: ActivityInput[]
  dependencies: DependencyInput[]
  criticalPathActivityIds: number[]
  now?: Date
}): RiskAssessment {
  const { program, activities, dependencies, criticalPathActivityIds, now: nowInput } = params
  const now = nowInput ?? new Date()
  const riskFactors: RiskFactor[] = []

  // ---- 1. LOW_PROGRESS ----
  // Check if the program has low progress relative to time elapsed
  if (program.plannedStartDate && program.plannedEndDate) {
    const totalDuration = program.plannedEndDate.getTime() - program.plannedStartDate.getTime()
    const elapsed = now.getTime() - program.plannedStartDate.getTime()
    const timeElapsedPercent = Math.max(0, Math.min(100, (elapsed / totalDuration) * 100))

    if (timeElapsedPercent > 50 && program.progressPercent < 50) {
      const gap = timeElapsedPercent - program.progressPercent
      const severity = gap > 40 ? 5 : gap > 25 ? 4 : gap > 15 ? 3 : 2
      riskFactors.push({
        type: 'LOW_PROGRESS',
        description: `پیشرفت پروژه (${Math.round(program.progressPercent)}%) کمتر از زمان سپری‌شده (${Math.round(timeElapsedPercent)}%) است`,
        severity,
        weight: WEIGHTS.LOW_PROGRESS,
      })
    }
  }

  // ---- 2. SCHEDULE_DELAY ----
  // Program end date has passed but progress < 100
  if (program.plannedEndDate && program.progressPercent < 100) {
    const daysOverdue = Math.floor(
      (now.getTime() - program.plannedEndDate.getTime()) / (1000 * 60 * 60 * 24)
    )
    if (daysOverdue > 0) {
      const severity = daysOverdue > 60 ? 5 : daysOverdue > 30 ? 4 : daysOverdue > 14 ? 3 : 2
      riskFactors.push({
        type: 'SCHEDULE_DELAY',
        description: `پروژه با ${daysOverdue} روز تأخیر مواجه شده و هنوز تکمیل نشده است`,
        severity,
        weight: WEIGHTS.SCHEDULE_DELAY,
      })
    }
  }

  // ---- 3. MISSED_MILESTONE ----
  // Check for milestones with end date past and not completed
  for (const activity of activities) {
    if (activity.isMilestone && activity.plannedEndDate && activity.progressPercent < 100) {
      const daysPast = Math.floor(
        (now.getTime() - activity.plannedEndDate.getTime()) / (1000 * 60 * 60 * 24)
      )
      if (daysPast > 0) {
        riskFactors.push({
          type: 'MISSED_MILESTONE',
          description: `نقطه عطف «${activity.activityName}» با ${daysPast} روز تأخیر مواجه شده`,
          severity: 5,
          weight: WEIGHTS.MISSED_MILESTONE,
        })
      }
    }
  }

  // ---- 4. CRITICAL_DEPENDENCY ----
  // Activities on critical path that are delayed
  const criticalSet = new Set(criticalPathActivityIds)
  for (const activity of activities) {
    if (
      criticalSet.has(activity.activityId) &&
      activity.plannedEndDate &&
      activity.progressPercent < 100
    ) {
      const daysOverdue = Math.floor(
        (now.getTime() - activity.plannedEndDate.getTime()) / (1000 * 60 * 60 * 24)
      )
      if (daysOverdue > 0) {
        riskFactors.push({
          type: 'CRITICAL_DEPENDENCY',
          description: `فعالیت بحرانی «${activity.activityName}» با ${daysOverdue} روز تأخیر مواجه شده`,
          severity: 4,
          weight: WEIGHTS.CRITICAL_DEPENDENCY,
        })
      }
    }
  }

  // ---- 5. HIGH_FLOAT_RISK ----
  // Activities on critical path that are in progress (float risk)
  for (const activity of activities) {
    if (
      criticalSet.has(activity.activityId) &&
      (activity.status === 'IN_PROGRESS_PROG' || activity.status === 'IN_PROGRESS_ACT') &&
      activity.progressPercent > 0 &&
      activity.progressPercent < 100
    ) {
      riskFactors.push({
        type: 'HIGH_FLOAT_RISK',
        description: `فعالیت «${activity.activityName}» در مسیر بحرانی و در حال اجراست - هر تأخیری کل پروژه را تحت تأثیر قرار می‌دهد`,
        severity: 3,
        weight: WEIGHTS.HIGH_FLOAT_RISK,
      })
    }
  }

  // ---- Calculate overall score ----
  // Weighted sum: each factor contributes (severity * weight) / max_possible
  // Max possible per factor = 5 (max severity) * weight
  // Normalize to 0-100
  let weightedSum = 0
  let maxPossible = 0

  // We use unique factor types to avoid double-counting
  const uniqueTypes = new Set<string>()
  for (const factor of riskFactors) {
    const key = factor.type
    if (!uniqueTypes.has(key) || factor.type === 'MISSED_MILESTONE' || factor.type === 'CRITICAL_DEPENDENCY' || factor.type === 'HIGH_FLOAT_RISK') {
      // Milestone, critical dep, and float risk can have multiple instances
      weightedSum += factor.severity * factor.weight
    }
    uniqueTypes.add(key)
    maxPossible += 5 * factor.weight
  }

  // Add base weights for all possible factor types
  const allMaxPossible = Object.values(WEIGHTS).reduce((sum, w) => sum + 5 * w, 0)
  const overallScore = maxPossible > 0
    ? Math.min(100, Math.round((weightedSum / allMaxPossible) * 100))
    : 0

  // ---- Determine risk level ----
  let riskLevel: 'HIGH' | 'MEDIUM' | 'LOW'
  if (overallScore > 60) {
    riskLevel = 'HIGH'
  } else if (overallScore > 30) {
    riskLevel = 'MEDIUM'
  } else {
    riskLevel = 'LOW'
  }

  return {
    entityId: program.programId,
    entityType: 'PROGRAM',
    entityName: program.programName,
    riskLevel,
    riskFactors,
    overallScore,
  }
}

/**
 * Assess risk for a single activity
 */
export function assessActivityRisk(params: {
  activity: ActivityInput
  isOnCriticalPath: boolean
  now?: Date
}): RiskAssessment {
  const { activity, isOnCriticalPath, now: nowInput } = params
  const now = nowInput ?? new Date()
  const riskFactors: RiskFactor[] = []

  // LOW_PROGRESS check for activity
  if (activity.plannedStartDate && activity.plannedEndDate) {
    const totalDuration = activity.plannedEndDate.getTime() - activity.plannedStartDate.getTime()
    if (totalDuration > 0) {
      const elapsed = now.getTime() - activity.plannedStartDate.getTime()
      const timeElapsedPercent = Math.max(0, Math.min(100, (elapsed / totalDuration) * 100))

      if (timeElapsedPercent > 50 && activity.progressPercent < 50) {
        const gap = timeElapsedPercent - activity.progressPercent
        const severity = gap > 40 ? 5 : gap > 25 ? 4 : gap > 15 ? 3 : 2
        riskFactors.push({
          type: 'LOW_PROGRESS',
          description: `پیشرفت فعالیت (${Math.round(activity.progressPercent)}%) کمتر از زمان سپری‌شده (${Math.round(timeElapsedPercent)}%) است`,
          severity,
          weight: WEIGHTS.LOW_PROGRESS,
        })
      }
    }
  }

  // SCHEDULE_DELAY
  if (activity.plannedEndDate && activity.progressPercent < 100) {
    const daysOverdue = Math.floor(
      (now.getTime() - activity.plannedEndDate.getTime()) / (1000 * 60 * 60 * 24)
    )
    if (daysOverdue > 0) {
      const severity = daysOverdue > 30 ? 5 : daysOverdue > 14 ? 4 : daysOverdue > 7 ? 3 : 2
      riskFactors.push({
        type: 'SCHEDULE_DELAY',
        description: `فعالیت با ${daysOverdue} روز تأخیر مواجه شده`,
        severity,
        weight: WEIGHTS.SCHEDULE_DELAY,
      })
    }
  }

  // MISSED_MILESTONE
  if (activity.isMilestone && activity.plannedEndDate && activity.progressPercent < 100) {
    const daysPast = Math.floor(
      (now.getTime() - activity.plannedEndDate.getTime()) / (1000 * 60 * 60 * 24)
    )
    if (daysPast > 0) {
      riskFactors.push({
        type: 'MISSED_MILESTONE',
        description: `نقطه عطف با ${daysPast} روز تأخیر مواجه شده`,
        severity: 5,
        weight: WEIGHTS.MISSED_MILESTONE,
      })
    }
  }

  // CRITICAL_DEPENDENCY
  if (isOnCriticalPath && activity.plannedEndDate && activity.progressPercent < 100) {
    const daysOverdue = Math.floor(
      (now.getTime() - activity.plannedEndDate.getTime()) / (1000 * 60 * 60 * 24)
    )
    if (daysOverdue > 0) {
      riskFactors.push({
        type: 'CRITICAL_DEPENDENCY',
        description: 'فعالیت در مسیر بحرانی و دارای تأخیر است',
        severity: 4,
        weight: WEIGHTS.CRITICAL_DEPENDENCY,
      })
    }
  }

  // Calculate score
  let weightedSum = 0
  for (const factor of riskFactors) {
    weightedSum += factor.severity * factor.weight
  }
  const allMaxPossible = Object.values(WEIGHTS).reduce((sum, w) => sum + 5 * w, 0)
  const overallScore = riskFactors.length > 0
    ? Math.min(100, Math.round((weightedSum / allMaxPossible) * 100))
    : 0

  const riskLevel: 'HIGH' | 'MEDIUM' | 'LOW' =
    overallScore > 60 ? 'HIGH' : overallScore > 30 ? 'MEDIUM' : 'LOW'

  return {
    entityId: activity.activityId,
    entityType: 'ACTIVITY',
    entityName: activity.activityName,
    riskLevel,
    riskFactors,
    overallScore,
  }
}
