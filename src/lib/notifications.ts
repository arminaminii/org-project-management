// ============================================================================
//  Notification Generation Utilities
//  Auto-generates notifications based on system events
// ============================================================================

import { db } from '@/lib/db'

// Default user ID for system notifications (can be overridden)
const DEFAULT_USER_ID = 1

/**
 * Generate a delay notification when a program is delayed.
 * "پروژه «{programName}» با {daysDelayed} روز تأخیر مواجه شد"
 */
export async function generateDelayNotification(
  programId: number,
  programName: string,
  daysDelayed: number,
  userId?: number
): Promise<void> {
  await db.notification.create({
    data: {
      userId: userId ?? DEFAULT_USER_ID,
      title: 'تأخیر پروژه',
      message: `پروژه «${programName}» با ${daysDelayed} روز تأخیر مواجه شد`,
      type: 'WARNING',
      entityType: 'PROGRAM',
      entityId: programId,
    },
  })
}

/**
 * Generate a milestone notification when a milestone is approaching.
 * "نقطه عطف «{activityName}» در {daysUntil} روز آینده است"
 */
export async function generateMilestoneNotification(
  activityId: number,
  activityName: string,
  daysUntil: number,
  assigneeId?: number
): Promise<void> {
  await db.notification.create({
    data: {
      userId: assigneeId ?? DEFAULT_USER_ID,
      title: 'نزدیک به نقطه عطف',
      message: `نقطه عطف «${activityName}» در ${daysUntil} روز آینده است`,
      type: daysUntil <= 1 ? 'ERROR' : 'WARNING',
      entityType: 'ACTIVITY',
      entityId: activityId,
    },
  })
}

/**
 * Generate a progress notification when a program reaches a threshold.
 * "پیشرفت پروژه «{programName}» به {progress}% رسید"
 */
export async function generateProgressNotification(
  programId: number,
  programName: string,
  progress: number,
  userId?: number
): Promise<void> {
  await db.notification.create({
    data: {
      userId: userId ?? DEFAULT_USER_ID,
      title: 'به‌روزرسانی پیشرفت',
      message: `پیشرفت پروژه «${programName}» به ${progress}% رسید`,
      type: progress >= 100 ? 'SUCCESS' : progress >= 75 ? 'INFO' : 'INFO',
      entityType: 'PROGRAM',
      entityId: programId,
    },
  })
}

/**
 * Scan the system for notifications that should be auto-generated.
 * Returns the count of notifications generated.
 *
 * Scans for:
 * 1. Programs with end date past and progress < 100 (delay)
 * 2. Programs with progress significantly behind expected (at-risk)
 * 3. Milestones within 7 days of end date and not completed
 * 4. Programs that crossed 25/50/75/100% thresholds
 */
export async function scanForNotifications(): Promise<number> {
  let count = 0
  const now = new Date()
  const sevenDaysFromNow = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000)

  // ---- 1. Delayed Programs ----
  // Find programs where plannedEndDate < now and progressPercent < 100
  // and we haven't already notified about this delay recently
  const delayedPrograms = await db.program.findMany({
    where: {
      isActive: true,
      deletedAt: null,
      plannedEndDate: { lt: now },
      progressPercent: { lt: 100 },
    },
    include: {
      status: {
        select: { statusCode: true },
      },
    },
  })

  for (const program of delayedPrograms) {
    const statusCode = program.status?.statusCode?.toUpperCase() ?? ''
    if (statusCode === 'COMPLETED_PROG') continue

    const daysDelayed = Math.floor(
      (now.getTime() - program.plannedEndDate!.getTime()) / (1000 * 60 * 60 * 24)
    )

    // Check if we already sent a delay notification for this program recently (within 7 days)
    const existingNotification = await db.notification.findFirst({
      where: {
        entityType: 'PROGRAM',
        entityId: program.programId,
        type: 'WARNING',
        title: 'تأخیر پروژه',
        createdAt: {
          gte: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000),
        },
      },
    })

    if (!existingNotification && daysDelayed > 0) {
      await generateDelayNotification(
        program.programId,
        program.programName,
        daysDelayed
      )
      count++
    }
  }

  // ---- 2. At-Risk Programs ----
  // Programs where progress is significantly behind expected based on time elapsed
  // expectedProgress = (elapsed / total) * 100
  // atRisk if: actual progress < expected - 20%
  const inProgressPrograms = await db.program.findMany({
    where: {
      isActive: true,
      deletedAt: null,
      plannedStartDate: { not: null },
      plannedEndDate: { not: null, gt: now }, // not yet delayed
      progressPercent: { lt: 100 },
    },
  })

  for (const program of inProgressPrograms) {
    if (!program.plannedStartDate || !program.plannedEndDate) continue

    const totalDays = Math.ceil(
      (program.plannedEndDate.getTime() - program.plannedStartDate.getTime()) / (1000 * 60 * 60 * 24)
    )
    const elapsedDays = Math.ceil(
      (now.getTime() - program.plannedStartDate.getTime()) / (1000 * 60 * 60 * 24)
    )

    if (totalDays <= 0 || elapsedDays <= 0) continue

    const expectedProgress = Math.min(100, (elapsedDays / totalDays) * 100)
    const progressGap = expectedProgress - program.progressPercent

    // At risk if more than 20% behind expected progress
    if (progressGap > 20) {
      // Check if we already sent an at-risk notification recently
      const existingNotification = await db.notification.findFirst({
        where: {
          entityType: 'PROGRAM',
          entityId: program.programId,
          title: 'برنامه پرخطر',
          createdAt: {
            gte: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000),
          },
        },
      })

      if (!existingNotification) {
        await generateAtRiskNotification(
          program.programId,
          program.programName,
          program.progressPercent,
          expectedProgress
        )
        count++
      }
    }
  }

  // ---- 3. Upcoming Milestones (within 7 days) ----
  // Find milestones within 7 days of their planned end date that aren't completed
  const upcomingMilestones = await db.activity.findMany({
    where: {
      isActive: true,
      deletedAt: null,
      isMilestone: true,
      plannedEndDate: {
        gte: now,
        lte: sevenDaysFromNow,
      },
      progressPercent: { lt: 100 },
    },
  })

  for (const milestone of upcomingMilestones) {
    const daysUntil = Math.ceil(
      (milestone.plannedEndDate!.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)
    )

    // Check if we already notified about this milestone recently (within 2 days)
    const existingNotification = await db.notification.findFirst({
      where: {
        entityType: 'ACTIVITY',
        entityId: milestone.activityId,
        title: 'نزدیک به نقطه عطف',
        createdAt: {
          gte: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000),
        },
      },
    })

    if (!existingNotification) {
      await generateMilestoneNotification(
        milestone.activityId,
        milestone.activityName,
        daysUntil
      )
      count++
    }
  }

  // ---- 4. Progress Threshold Notifications ----
  // Check programs that crossed 25/50/75/100% thresholds
  const PROGRESS_THRESHOLDS = [25, 50, 75, 100]

  const activePrograms = await db.program.findMany({
    where: {
      isActive: true,
      deletedAt: null,
      progressPercent: { gt: 0 },
    },
  })

  for (const program of activePrograms) {
    for (const threshold of PROGRESS_THRESHOLDS) {
      // Check if program has crossed this threshold
      if (program.progressPercent >= threshold) {
        // Check if we already notified about this threshold
        const existingNotification = await db.notification.findFirst({
          where: {
            entityType: 'PROGRAM',
            entityId: program.programId,
            title: 'به‌روزرسانی پیشرفت',
            message: {
              contains: `${threshold}%`,
            },
          },
        })

        if (!existingNotification) {
          // Only notify for the highest threshold crossed
          // So we break after the highest
          const nextThreshold = PROGRESS_THRESHOLDS.find(t => t > threshold)
          if (nextThreshold && program.progressPercent >= nextThreshold) {
            continue // Skip this threshold, will be caught by next
          }

          await generateProgressNotification(
            program.programId,
            program.programName,
            threshold
          )
          count++
        }
      }
    }
  }

  return count
}

/**
 * Generate an at-risk notification when a program is significantly behind planned progress.
 * "برنامه «{programName}» در وضعیت پرخطر قرار دارد (پیشرفت: {progress}%، انتظار: {expectedProgress}%)"
 */
export async function generateAtRiskNotification(
  programId: number,
  programName: string,
  progress: number,
  expectedProgress: number,
  userId?: number
): Promise<void> {
  await db.notification.create({
    data: {
      userId: userId ?? DEFAULT_USER_ID,
      title: 'برنامه پرخطر',
      message: `برنامه «${programName}» در وضعیت پرخطر قرار دارد (پیشرفت: ${Math.round(progress)}%، انتظار: ${Math.round(expectedProgress)}%)`,
      type: 'ERROR',
      entityType: 'PROGRAM',
      entityId: programId,
    },
  })
}

/**
 * Helper: Format relative time in Persian
 * e.g., "۲ ساعت پیش", "۳ روز پیش", "۱ هفته پیش"
 */
export function formatTimeAgo(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date
  const now = new Date()
  const diffMs = now.getTime() - d.getTime()
  const diffSeconds = Math.floor(diffMs / 1000)
  const diffMinutes = Math.floor(diffSeconds / 60)
  const diffHours = Math.floor(diffMinutes / 60)
  const diffDays = Math.floor(diffHours / 24)
  const diffWeeks = Math.floor(diffDays / 7)
  const diffMonths = Math.floor(diffDays / 30)

  const toPersianDigits = (n: number): string => {
    const persianDigits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹']
    return n.toString().replace(/\d/g, (d) => persianDigits[parseInt(d)])
  }

  if (diffSeconds < 60) return `${toPersianDigits(diffSeconds)} ثانیه پیش`
  if (diffMinutes < 60) return `${toPersianDigits(diffMinutes)} دقیقه پیش`
  if (diffHours < 24) return `${toPersianDigits(diffHours)} ساعت پیش`
  if (diffDays < 7) return `${toPersianDigits(diffDays)} روز پیش`
  if (diffWeeks < 4) return `${toPersianDigits(diffWeeks)} هفته پیش`
  return `${toPersianDigits(diffMonths)} ماه پیش`
}
