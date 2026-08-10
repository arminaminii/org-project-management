import * as XLSX from 'xlsx'

// ============================================================================
//  Persian Column Names for Export
// ============================================================================

export const programColumns: Record<string, string> = {
  programCode: 'کد',
  programName: 'نام',
  ownerUnitName: 'مدیریت متولی',
  statusName: 'وضعیت',
  progressPercent: 'پیشرفت',
  overallWeight: 'وزن',
  plannedStartDate: 'تاریخ شروع',
  plannedEndDate: 'تاریخ پایان',
}

export const activityColumns: Record<string, string> = {
  activityCode: 'کد',
  activityName: 'نام',
  activityType: 'نوع',
  programName: 'برنامه',
  weight: 'وزن',
  progressPercent: 'پیشرفت',
  statusName: 'وضعیت',
}

export const delayedColumns: Record<string, string> = {
  activityName: 'نام',
  activityType: 'نوع',
  delayDays: 'تأخیر (روز)',
  progressPercent: 'پیشرفت',
  statusName: 'وضعیت',
}

export const performanceColumns: Record<string, string> = {
  programName: 'نام برنامه',
  plannedProgress: 'پیشرفت برنامه‌ریزی‌شده',
  actualProgress: 'پیشرفت واقعی',
  deviation: 'انحراف',
  statusName: 'وضعیت',
}

// ============================================================================
//  Date Formatting (Gregorian to Jalali display)
// ============================================================================

/**
 * Simple Gregorian to Jalali (Shamsi) converter
 * Uses the algorithmic approach for converting dates
 */
export function gregorianToJalali(gy: number, gm: number, gd: number): [number, number, number] {
  const g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334]
  let jy: number
  if (gy > 1600) {
    jy = 979 + Math.floor((gy - 1600) / 33) * 8 + Math.floor(((gy - 1600) % 33 + 3) / 4)
  } else {
    jy = 0
  }
  const gy2 = (gm > 2) ? gy + 1 : gy
  let days = 365 * gy + Math.floor((gy2 + 3) / 4) - Math.floor((gy2 + 99) / 100) + Math.floor((gy2 + 399) / 400) - 80 + gd + g_d_m[gm - 1]
  jy += 33 * Math.floor(days / 12053)
  days %= 12053
  jy += 4 * Math.floor(days / 1461)
  days %= 1461
  if (days > 365) {
    jy += Math.floor((days - 1) / 365)
    days = (days - 1) % 365
  }
  const jm = (days < 186) ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30)
  const jd = 1 + ((days < 186) ? (days % 31) : ((days - 186) % 30))
  return [jy, jm, jd]
}

export function formatDateJalali(date: Date | string | null | undefined): string {
  if (!date) return '-'
  const d = typeof date === 'string' ? new Date(date) : date
  if (isNaN(d.getTime())) return '-'
  const [jy, jm, jd] = gregorianToJalali(d.getFullYear(), d.getMonth() + 1, d.getDate())
  return `${jy}/${String(jm).padStart(2, '0')}/${String(jd).padStart(2, '0')}`
}

// ============================================================================
//  Excel Buffer Generation
// ============================================================================

export interface ExportSheetData {
  sheetName: string
  columns: Record<string, string>
  rows: Record<string, unknown>[]
}

export function createExcelBuffer(sheets: ExportSheetData[]): Buffer {
  const wb = XLSX.utils.book_new()

  for (const sheet of sheets) {
    // Create header row using Persian column names
    const headers = Object.values(sheet.columns)
    const dataKeys = Object.keys(sheet.columns)

    // Build the data rows
    const aoaData: (string | number | null)[][] = [headers]
    for (const row of sheet.rows) {
      const dataRow = dataKeys.map((key) => {
        const val = row[key]
        if (val === null || val === undefined) return ''
        if (typeof val === 'number') return val
        return String(val)
      })
      aoaData.push(dataRow)
    }

    const ws = XLSX.utils.aoa_to_sheet(aoaData)

    // Set RTL for the sheet view
    if (!ws['!views']) ws['!views'] = []
    ws['!views'].push({ RTL: true })

    // Auto-size columns
    const colWidths = headers.map((h, i) => {
      const maxLen = Math.max(
        h.length,
        ...sheet.rows.map((r) => {
          const v = r[dataKeys[i]]
          return v !== null && v !== undefined ? String(v).length : 0
        })
      )
      return { wch: Math.min(maxLen + 2, 40) }
    })
    ws['!cols'] = colWidths

    XLSX.utils.book_append_sheet(wb, ws, sheet.sheetName)
  }

  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })
  return Buffer.from(buf)
}

// ============================================================================
//  CSV String Generation
// ============================================================================

export function createCsvString(columns: Record<string, string>, rows: Record<string, unknown>[]): string {
  const headers = Object.values(columns)
  const dataKeys = Object.keys(columns)

  const lines: string[] = []

  // Add BOM for proper Persian display in Excel
  lines.push('\uFEFF' + headers.map(escapeCsv).join(','))

  for (const row of rows) {
    const values = dataKeys.map((key) => {
      const val = row[key]
      if (val === null || val === undefined) return ''
      return escapeCsv(String(val))
    })
    lines.push(values.join(','))
  }

  return lines.join('\n')
}

function escapeCsv(value: string): string {
  if (value.includes(',') || value.includes('"') || value.includes('\n')) {
    return `"${value.replace(/"/g, '""')}"`
  }
  return value
}

// ============================================================================
//  Common Export Data Fetcher
// ============================================================================

export type ExportType = 'programs' | 'activities' | 'delayed' | 'performance'

export function getColumnsForType(type: ExportType): Record<string, string> {
  switch (type) {
    case 'programs':
      return programColumns
    case 'activities':
      return activityColumns
    case 'delayed':
      return delayedColumns
    case 'performance':
      return performanceColumns
    default:
      return programColumns
  }
}

export function getSheetNameForType(type: ExportType): string {
  switch (type) {
    case 'programs':
      return 'برنامه‌ها'
    case 'activities':
      return 'فعالیت‌ها'
    case 'delayed':
      return 'تأخیرها'
    case 'performance':
      return 'عملکرد'
    default:
      return 'داده'
  }
}
