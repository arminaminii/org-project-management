import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { batchId } = body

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

    // Fetch all organizations and aliases for matching
    const organizations = await db.organization.findMany({
      where: { isActive: true },
      include: { aliases: true },
    })

    // Fetch dictionary terms for unit matching
    const dictionaryTerms = await db.dictionaryTerm.findMany({
      where: { isActive: true, entityType: 'UNIT' },
    })

    // Fetch existing programs for duplicate checking
    const existingPrograms = await db.program.findMany({
      where: { isActive: true },
      include: { ownerUnit: true },
    })

    // Validation results
    const warnings: { type: string; message: string; row: number; field: string; suggestion?: string }[] = []
    const unmatchedOrgs: string[] = []
    const duplicatePrograms: string[] = []
    const invalidDates: number[] = []
    const invalidWeights: number[] = []

    let validRows = 0
    let warningRows = 0
    let errorRows = 0

    // ============================================================================
    //  Validate Raw Headers
    // ============================================================================

    for (const header of batch.rawHeaders) {
      let hasError = false
      let hasWarning = false

      // --- Organization matching ---
      if (header.rawManagerName) {
        const matchedOrg = matchOrganization(header.rawManagerName, organizations)
        if (matchedOrg) {
          // Update the raw header with the matched organization
          await db.rawProgramHeader.update({
            where: { rawId: header.rawId },
            data: { organizationId: matchedOrg.organizationId },
          })
        } else {
          hasWarning = true
          if (!unmatchedOrgs.includes(header.rawManagerName)) {
            unmatchedOrgs.push(header.rawManagerName)
          }
          warnings.push({
            type: 'UNMATCHED_ORG',
            message: `سازمان «${header.rawManagerName}» یافت نشد`,
            row: header.rowNumber,
            field: 'rawManagerName',
            suggestion: findClosestMatch(header.rawManagerName, organizations),
          })
        }
      }

      // --- Date validation ---
      if (header.rawStartDate) {
        const parsedDate = parsePersianDate(header.rawStartDate)
        if (!parsedDate) {
          hasError = true
          invalidDates.push(header.rowNumber)
          warnings.push({
            type: 'INVALID_DATE',
            message: `تاریخ شروع نامعتبر: «${header.rawStartDate}»`,
            row: header.rowNumber,
            field: 'rawStartDate',
          })
        } else {
          // Check reasonable range (1400-1420 Jalali = 2021-2041 Gregorian approximately)
          const year = parsedDate.getFullYear()
          if (year < 2020 || year > 2045) {
            hasWarning = true
            warnings.push({
              type: 'DATE_RANGE',
              message: `تاریخ شروع خارج از محدوده معقول: ${header.rawStartDate}`,
              row: header.rowNumber,
              field: 'rawStartDate',
            })
          }
        }
      }

      if (header.rawEndDate) {
        const parsedDate = parsePersianDate(header.rawEndDate)
        if (!parsedDate) {
          hasError = true
          invalidDates.push(header.rowNumber)
          warnings.push({
            type: 'INVALID_DATE',
            message: `تاریخ پایان نامعتبر: «${header.rawEndDate}»`,
            row: header.rowNumber,
            field: 'rawEndDate',
          })
        }
      }

      // --- Weight validation ---
      if (header.rawWeight) {
        const weight = parseFloat(header.rawWeight.replace(/,/g, ''))
        if (isNaN(weight) || weight < 0) {
          hasError = true
          invalidWeights.push(header.rowNumber)
          warnings.push({
            type: 'INVALID_WEIGHT',
            message: `وزن نامعتبر: «${header.rawWeight}»`,
            row: header.rowNumber,
            field: 'rawWeight',
          })
        }
      }

      // --- Duplicate program check ---
      if (header.rawProgramTitle) {
        const duplicate = existingPrograms.find(
          (p) =>
            p.programName.trim() === header.rawProgramTitle!.trim()
        )
        if (duplicate) {
          hasWarning = true
          const dupKey = `${header.rawProgramTitle} (ردیف ${header.rowNumber})`
          if (!duplicatePrograms.includes(dupKey)) {
            duplicatePrograms.push(dupKey)
          }
          warnings.push({
            type: 'DUPLICATE_PROGRAM',
            message: `برنامه تکراری: «${header.rawProgramTitle}»`,
            row: header.rowNumber,
            field: 'rawProgramTitle',
            suggestion: `برنامه موجود با کد ${duplicate.programCode}`,
          })
        }
      }

      if (hasError) {
        errorRows++
      } else if (hasWarning) {
        warningRows++
      } else {
        validRows++
      }
    }

    // ============================================================================
    //  Validate Raw Activities
    // ============================================================================

    for (const activity of batch.rawActivities) {
      let hasError = false
      let hasWarning = false

      // --- Weight validation ---
      if (activity.rawWeight) {
        const weight = parseFloat(activity.rawWeight.replace(/,/g, ''))
        if (isNaN(weight) || weight < 0) {
          hasError = true
          invalidWeights.push(activity.rowNumber)
          warnings.push({
            type: 'INVALID_WEIGHT',
            message: `وزن نامعتبر فعالیت: «${activity.rawWeight}»`,
            row: activity.rowNumber,
            field: 'rawWeight',
          })
        }
      }

      // --- Month marks validation ---
      if (activity.rawMonthMarks) {
        const marks = activity.rawMonthMarks.split(';')
        for (const mark of marks) {
          const [monthStr, valueStr] = mark.split(':')
          if (!monthStr || !valueStr) {
            hasWarning = true
            warnings.push({
              type: 'INVALID_MONTH_MARK',
              message: `فرمت نامعتبر نشان ماه: «${mark}»`,
              row: activity.rowNumber,
              field: 'rawMonthMarks',
            })
            break
          }
        }
      }

      // --- Executing units validation ---
      if (activity.rawExecutingUnits) {
        const units = activity.rawExecutingUnits.split(/[،,;/]/).map((u) => u.trim())
        for (const unit of units) {
          if (unit === '') continue
          const matched = matchOrganization(unit, organizations) || dictionaryTerms.some((t) => t.originalTerm === unit)
          if (!matched) {
            hasWarning = true
            warnings.push({
              type: 'UNMATCHED_UNIT',
              message: `واحد اجرا یافت نشد: «${unit}»`,
              row: activity.rowNumber,
              field: 'rawExecutingUnits',
            })
          }
        }
      }

      if (hasError) {
        errorRows++
      } else if (hasWarning) {
        warningRows++
      } else {
        validRows++
      }
    }

    const totalRows = batch.rawHeaders.length + batch.rawActivities.length
    const isValid = errorRows === 0

    // Update batch status
    await db.importBatch.update({
      where: { batchId },
      data: { status: isValid ? 'VALIDATED' : 'FAILED' },
    })

    return NextResponse.json({
      valid: isValid,
      warnings,
      unmatchedOrgs,
      duplicatePrograms,
      invalidDates,
      invalidWeights,
      summary: {
        totalRows,
        validRows,
        warningRows,
        errorRows,
      },
    })
  } catch (error) {
    console.error('Import validate error:', error)
    return NextResponse.json(
      { error: 'خطا در اعتبارسنجی داده‌ها' },
      { status: 500 }
    )
  }
}

// ============================================================================
//  Helper: Match organization name against org names and aliases
// ============================================================================

function matchOrganization(
  rawName: string,
  organizations: {
    organizationId: number
    organizationName: string
    aliases: { aliasName: string }[]
  }[]
): { organizationId: number; organizationName: string } | null {
  const normalized = rawName.trim().toLowerCase()

  // Exact match on name
  for (const org of organizations) {
    if (org.organizationName.trim().toLowerCase() === normalized) {
      return { organizationId: org.organizationId, organizationName: org.organizationName }
    }
  }

  // Exact match on alias
  for (const org of organizations) {
    for (const alias of org.aliases) {
      if (alias.aliasName.trim().toLowerCase() === normalized) {
        return { organizationId: org.organizationId, organizationName: org.organizationName }
      }
    }
  }

  // Fuzzy match (contains)
  for (const org of organizations) {
    if (
      org.organizationName.trim().toLowerCase().includes(normalized) ||
      normalized.includes(org.organizationName.trim().toLowerCase())
    ) {
      return { organizationId: org.organizationId, organizationName: org.organizationName }
    }
  }

  return null
}

// ============================================================================
//  Helper: Find closest match suggestion
// ============================================================================

function findClosestMatch(
  rawName: string,
  organizations: {
    organizationId: number
    organizationName: string
    aliases: { aliasName: string }[]
  }[]
): string | undefined {
  const normalized = rawName.trim().toLowerCase()
  let bestMatch: string | undefined
  let bestScore = 0

  for (const org of organizations) {
    const score = similarity(normalized, org.organizationName.trim().toLowerCase())
    if (score > bestScore && score > 0.4) {
      bestScore = score
      bestMatch = org.organizationName
    }

    for (const alias of org.aliases) {
      const aliasScore = similarity(normalized, alias.aliasName.trim().toLowerCase())
      if (aliasScore > bestScore && aliasScore > 0.4) {
        bestScore = aliasScore
        bestMatch = org.organizationName
      }
    }
  }

  return bestMatch
}

// Simple similarity score (Jaccard on bigrams)
function similarity(a: string, b: string): number {
  if (a === b) return 1
  if (a.length < 2 || b.length < 2) return 0

  const bigramsA = new Set<string>()
  const bigramsB = new Set<string>()

  for (let i = 0; i < a.length - 1; i++) bigramsA.add(a.slice(i, i + 2))
  for (let i = 0; i < b.length - 1; i++) bigramsB.add(b.slice(i, i + 2))

  let intersection = 0
  for (const bigram of bigramsA) {
    if (bigramsB.has(bigram)) intersection++
  }

  return intersection / (bigramsA.size + bigramsB.size - intersection)
}

// ============================================================================
//  Helper: Parse Persian/Jalali or Gregorian date
// ============================================================================

function parsePersianDate(dateStr: string): Date | null {
  // Try standard ISO/ Gregorian first
  const isoDate = new Date(dateStr)
  if (!isNaN(isoDate.getTime())) {
    return isoDate
  }

  // Try Jalali format: 1403/01/15 or 1403-01-15
  const jalaliMatch = dateStr.match(/^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})$/)
  if (jalaliMatch) {
    const [, jy, jm, jd] = jalaliMatch.map(Number)
    // Basic Jalali to Gregorian conversion
    const gregorian = jalaliToGregorian(jy, jm, jd)
    if (gregorian) return gregorian
  }

  // Try Excel serial date
  const serial = Number(dateStr)
  if (!isNaN(serial) && serial > 30000 && serial < 60000) {
    // Excel date: days since 1900-01-01
    const excelEpoch = new Date(1899, 11, 30)
    const date = new Date(excelEpoch.getTime() + serial * 86400000)
    if (!isNaN(date.getTime())) return date
  }

  return null
}

function jalaliToGregorian(jy: number, jm: number, jd: number): Date | null {
  // Validate Jalali date
  if (jy < 1 || jm < 1 || jm > 12 || jd < 1 || jd > 31) return null
  if (jm > 6 && jd > 30) return null
  if (jm === 12 && jd > 29) return null // Simplified leap year check

  const jalaliEpoch = 1948320
  let gy: number

  if (jy > 979) {
    gy = 1600 + Math.floor((jy - 980) / 33) * 33
  } else {
    gy = 0
  }

  let days = jalaliEpoch + 365 * jy + Math.floor((jy / 33)) * 8 + Math.floor(((jy % 33) + 3) / 4) + jd + (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186)

  // Convert to Gregorian
  gy += 400 * Math.floor((days / 146097))
  days %= 146097

  if (days > 36524) {
    gy += 100 * Math.floor(--days / 36524)
    days %= 36524
    if (days >= 365) days++
  }

  gy += 4 * Math.floor(days / 1461)
  days %= 1461

  if (days > 365) {
    gy += Math.floor((days - 1) / 365)
    days = (days - 1) % 365
  }

  let gd = days + 1
  const gmArr = [0, 31, (gy % 4 === 0 && !(gy % 100 === 0 && gy % 400 !== 0)) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  let gm = 0

  for (let i = 1; i <= 12; i++) {
    if (gd <= gmArr[i]) {
      gm = i
      break
    }
    gd -= gmArr[i]
  }

  if (gm === 0) return null

  return new Date(gy, gm - 1, gd)
}
