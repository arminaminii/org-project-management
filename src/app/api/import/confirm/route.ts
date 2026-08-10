import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { batchId, mappings } = body as {
      batchId: number
      mappings?: Record<string, number> // rawOrgName -> canonicalOrgId
    }

    if (!batchId) {
      return NextResponse.json({ error: 'batchId الزامی است' }, { status: 400 })
    }

    // Fetch the batch with raw data
    const batch = await db.importBatch.findUnique({
      where: { batchId },
      include: {
        rawHeaders: true,
        rawActivities: true,
      },
    })

    if (!batch) {
      return NextResponse.json({ error: 'دسته وارد شده یافت نشد' }, { status: 404 })
    }

    // Fetch active fiscal year
    const fiscalYear = await db.fiscalYear.findFirst({
      where: { isActive: true },
      orderBy: { fiscalYearId: 'desc' },
    })

    if (!fiscalYear) {
      return NextResponse.json({ error: 'سال مالی فعال یافت نشد. لطفاً ابتدا سال مالی تعریف کنید.' }, { status: 400 })
    }

    // Fetch default program status (first active one)
    const defaultStatus = await db.statusDictionary.findFirst({
      where: { entityType: 'PROGRAM', isActive: true },
    })

    const defaultActivityStatus = await db.statusDictionary.findFirst({
      where: { entityType: 'ACTIVITY', isActive: true },
    })

    // Apply organization mappings if provided
    if (mappings) {
      for (const [rawOrgName, canonicalOrgId] of Object.entries(mappings)) {
        const matchingHeaders = batch.rawHeaders.filter(
          (h) => h.rawManagerName === rawOrgName
        )
        for (const header of matchingHeaders) {
          await db.rawProgramHeader.update({
            where: { rawId: header.rawId },
            data: { organizationId: canonicalOrgId },
          })
        }
      }
    }

    // Re-fetch batch after mappings
    const updatedBatch = await db.importBatch.findUnique({
      where: { batchId },
      include: {
        rawHeaders: true,
        rawActivities: true,
      },
    })

    if (!updatedBatch) {
      return NextResponse.json({ error: 'دسته یافت نشد بعد از اعمال نگاشت' }, { status: 404 })
    }

    let programsCreated = 0
    let activitiesCreated = 0
    let timingsCreated = 0

    // ============================================================================
    //  Process Raw Headers -> Programs
    // ============================================================================

    for (const header of updatedBatch.rawHeaders) {
      // Skip headers without matched organization
      if (!header.organizationId) continue
      // Skip headers without program title
      if (!header.rawProgramTitle && !header.rawProjectTitle) continue

      // Parse dates
      const startDate = parseDate(header.rawStartDate)
      const endDate = parseDate(header.rawEndDate)

      // Parse weight
      const weight = header.rawWeight ? parseFloat(header.rawWeight.replace(/,/g, '')) : null

      // Calculate duration
      let durationDays: number | null = null
      if (startDate && endDate) {
        durationDays = Math.ceil((endDate.getTime() - startDate.getTime()) / 86400000)
      }

      // Generate unique program code
      const programCode = `IMP-${batchId}-${header.rawId}-${Date.now()}`

      // Create the program
      const program = await db.program.create({
        data: {
          programCode,
          programName: header.rawProgramTitle || header.rawProjectTitle || 'بدون عنوان',
          projectTitle: header.rawProjectTitle,
          ownerUnitId: header.organizationId,
          fiscalYearId: fiscalYear.fiscalYearId,
          programNumber: header.rawProgramNo,
          goal: header.rawGoal,
          description: header.rawGoal,
          plannedStartDate: startDate,
          plannedEndDate: endDate,
          plannedDurationDays: durationDays,
          overallWeight: weight !== null && !isNaN(weight) ? weight : null,
          statusId: defaultStatus?.statusId || null,
          progressPercent: 0,
          rawHeaderId: header.rawId,
          isActive: true,
        },
      })

      programsCreated++

      // Create ProgramUnit link
      await db.programUnit.create({
        data: {
          programId: program.programId,
          unitId: header.organizationId,
          roleType: 'OWNER',
          isPrimary: true,
          rawHeaderId: header.rawId,
        },
      })

      // Process executing units from header if available
      if (header.rawAllCells) {
        try {
          const allCells = JSON.parse(header.rawAllCells) as Record<string, string>
          const executingUnitsField = findFieldValue(allCells, ['واحد اجرا', 'واحدهای اجرا', 'executing units'])
          if (executingUnitsField) {
            const unitNames = executingUnitsField.split(/[،,;/]/).map((u) => u.trim()).filter(Boolean)
            for (const unitName of unitNames) {
              const org = await db.organization.findFirst({
                where: {
                  isActive: true,
                  OR: [
                    { organizationName: unitName },
                    { aliases: { some: { aliasName: unitName, isActive: true } } },
                  ],
                },
              })
              if (org && org.organizationId !== header.organizationId) {
                await db.programUnit.create({
                  data: {
                    programId: program.programId,
                    unitId: org.organizationId,
                    roleType: 'COLLABORATOR',
                    isPrimary: false,
                    rawHeaderId: header.rawId,
                  },
                })
              }
            }
          }
        } catch {
          // Ignore JSON parse errors
        }
      }
    }

    // ============================================================================
    //  Process Raw Activities -> Activities
    // ============================================================================

    // Get programs created in this batch
    const createdPrograms = await db.program.findMany({
      where: { rawHeaderId: { in: updatedBatch.rawHeaders.map((h) => h.rawId) } },
    })

    for (const rawActivity of updatedBatch.rawActivities) {
      if (!rawActivity.rawDescription) continue

      // Find the closest program for this activity
      // Use the first program from the batch if no specific mapping
      const program = createdPrograms[0] // Assign to first program by default
      if (!program) continue

      // Parse weight
      const weight = rawActivity.rawWeight
        ? parseFloat(rawActivity.rawWeight.replace(/,/g, ''))
        : null

      // Generate activity code
      const activityCode = `ACT-${batchId}-${rawActivity.rawId}-${Date.now()}`

      // Create the activity
      const activity = await db.activity.create({
        data: {
          programId: program.programId,
          activityCode,
          activityName: rawActivity.rawDescription,
          description: rawActivity.rawObjective || rawActivity.rawDescription,
          activityType: 'TASK',
          sequenceNo: rawActivity.sequenceNo,
          objective: rawActivity.rawObjective,
          prerequisiteNote: rawActivity.rawPrerequisite,
          weight: weight !== null && !isNaN(weight) ? weight : null,
          weightIsPercent: true,
          progressPercent: 0,
          statusId: defaultActivityStatus?.statusId || null,
          isMilestone: false,
          rawRowId: rawActivity.rawId,
          isActive: true,
        },
      })

      activitiesCreated++

      // Process month marks -> ActivityTiming
      if (rawActivity.rawMonthMarks) {
        const marks = rawActivity.rawMonthMarks.split(';')
        for (const mark of marks) {
          const [monthStr, valueStr] = mark.split(':')
          if (!monthStr || !valueStr) continue

          // Extract month number
          const month = getMonthNumber(monthStr.trim())
          if (month === null) continue

          const isPlanned = /^[✓√1●◆]/i.test(valueStr.trim())

          try {
            await db.activityTiming.create({
              data: {
                activityId: activity.activityId,
                fiscalYearId: fiscalYear.fiscalYearId,
                periodMonth: month,
                planned: isPlanned || true,
                actual: /^[✓√1]/i.test(valueStr.trim()),
              },
            })
            timingsCreated++
          } catch {
            // Skip duplicate timing entries
          }
        }
      }

      // Process executing units
      if (rawActivity.rawExecutingUnits) {
        const unitNames = rawActivity.rawExecutingUnits
          .split(/[،,;/]/)
          .map((u) => u.trim())
          .filter(Boolean)

        for (const unitName of unitNames) {
          const org = await db.organization.findFirst({
            where: {
              isActive: true,
              OR: [
                { organizationName: unitName },
                { aliases: { some: { aliasName: unitName, isActive: true } } },
              ],
            },
          })

          if (org) {
            try {
              await db.activityUnit.create({
                data: {
                  activityId: activity.activityId,
                  unitId: org.organizationId,
                  roleType: 'EXECUTOR',
                  rawRowId: rawActivity.rawId,
                },
              })
            } catch {
              // Skip duplicate entries
            }
          }
        }
      }
    }

    // Update batch status to LOADED
    await db.importBatch.update({
      where: { batchId },
      data: { status: 'LOADED' },
    })

    return NextResponse.json({
      imported: {
        programs: programsCreated,
        activities: activitiesCreated,
        timings: timingsCreated,
      },
    })
  } catch (error) {
    console.error('Import confirm error:', error)
    return NextResponse.json(
      { error: 'خطا در ثبت نهایی داده‌ها' },
      { status: 500 }
    )
  }
}

// ============================================================================
//  Helpers
// ============================================================================

function parseDate(dateStr: string | null | undefined): Date | null {
  if (!dateStr) return null

  // Try ISO format
  const isoDate = new Date(dateStr)
  if (!isNaN(isoDate.getTime())) return isoDate

  // Try Excel serial date
  const serial = Number(dateStr)
  if (!isNaN(serial) && serial > 30000 && serial < 60000) {
    const excelEpoch = new Date(1899, 11, 30)
    return new Date(excelEpoch.getTime() + serial * 86400000)
  }

  return null
}

function getMonthNumber(monthStr: string): number | null {
  const jalaliMonths: Record<string, number> = {
    'فروردین': 1, 'اردیبهشت': 2, 'خرداد': 3,
    'تیر': 4, 'مرداد': 5, 'شهریور': 6,
    'مهر': 7, 'آبان': 8, 'آذر': 9,
    'دی': 10, 'بهمن': 11, 'اسفند': 12,
  }

  // Check Jalali month name
  const lower = monthStr.toLowerCase()
  for (const [name, num] of Object.entries(jalaliMonths)) {
    if (lower.includes(name.toLowerCase())) return num
  }

  // Check numeric format (m1-m12 or 1-12)
  const mMatch = monthStr.match(/^m?(\d+)$/i)
  if (mMatch) {
    const num = parseInt(mMatch[1], 10)
    if (num >= 1 && num <= 12) return num
  }

  return null
}

function findFieldValue(row: Record<string, string>, possibleKeys: string[]): string | null {
  const rowKeys = Object.keys(row)

  for (const possibleKey of possibleKeys) {
    const exactKey = rowKeys.find((k) => k.trim().toLowerCase() === possibleKey.toLowerCase())
    if (exactKey && row[exactKey]?.trim() !== '') {
      return row[exactKey].trim()
    }

    const partialKey = rowKeys.find((k) => {
      const kLower = k.trim().toLowerCase()
      const pLower = possibleKey.toLowerCase()
      return kLower.includes(pLower) || pLower.includes(kLower)
    })
    if (partialKey && row[partialKey]?.trim() !== '') {
      return row[partialKey].trim()
    }
  }

  return null
}
