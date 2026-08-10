// ============================================================================
//  API Validation Utilities — Persian Error Messages
//  Persian/Farsi Project Management System
// ============================================================================

// ---------------------------------------------------------------------------
// Primitive Validators
// ---------------------------------------------------------------------------

/**
 * Validate that a date range is logically ordered (end after start).
 */
export function validateDateRange(
  startDate: Date | null,
  endDate: Date | null
): { valid: boolean; error?: string } {
  if (!startDate || !endDate) return { valid: true }
  if (endDate <= startDate) {
    return {
      valid: false,
      error: 'تاریخ پایان باید بعد از تاریخ شروع باشد',
    }
  }
  return { valid: true }
}

/**
 * Validate that progress is between 0 and 100.
 */
export function validateProgress(
  progress: number
): { valid: boolean; error?: string } {
  if (progress < 0 || progress > 100) {
    return {
      valid: false,
      error: 'پیشرفت باید بین ۰ و ۱۰۰ باشد',
    }
  }
  return { valid: true }
}

/**
 * Validate that a weight value is non-negative.
 */
export function validateWeight(
  weight: number | null
): { valid: boolean; error?: string } {
  if (weight !== null && weight < 0) {
    return {
      valid: false,
      error: 'وزن نمی‌تواند منفی باشد',
    }
  }
  return { valid: true }
}

/**
 * Validate that a required field is present (not null/undefined/empty string).
 */
export function validateRequired(
  value: unknown,
  fieldName: string
): { valid: boolean; error?: string } {
  if (
    value === null ||
    value === undefined ||
    (typeof value === 'string' && value.trim() === '')
  ) {
    return {
      valid: false,
      error: `فیلد ${fieldName} الزامی است`,
    }
  }
  return { valid: true }
}

// ---------------------------------------------------------------------------
// Jalali / Persian Date Validation
// ---------------------------------------------------------------------------

/**
 * Validate a Jalali (Persian/Shamsi) date string.
 * Accepts formats: "1403/01/15", "1403-01-15", "1403.01.15"
 *
 * Rules:
 *  - Year: 1300–1499 (reasonable range for Iranian calendar)
 *  - Month: 1–12
 *  - Day: 1–31 for months 1–6, 1–30 for months 7–11, 1–29 for month 12
 *    (month 12 can be 30 in leap years; we allow 30 for simplicity)
 */
export function validateJalaliDate(
  dateStr: string
): { valid: boolean; error?: string } {
  if (!dateStr || typeof dateStr !== 'string') {
    return { valid: false, error: 'تاریخ جلالی الزامی است' }
  }

  // Normalize separators
  const normalized = dateStr.trim().replace(/[-\.]/g, '/')
  const parts = normalized.split('/')

  if (parts.length !== 3) {
    return { valid: false, error: 'فرمت تاریخ جلالی نامعتبر است (مثال: 1403/01/15)' }
  }

  const [yearStr, monthStr, dayStr] = parts
  const year = parseInt(yearStr, 10)
  const month = parseInt(monthStr, 10)
  const day = parseInt(dayStr, 10)

  if (isNaN(year) || isNaN(month) || isNaN(day)) {
    return { valid: false, error: 'اجزای تاریخ جلالی باید عدد باشند' }
  }

  if (year < 1300 || year > 1499) {
    return { valid: false, error: `سال جلالی باید بین ۱۳۰۰ و ۱۴۹۹ باشد (${year} نامعتبر)` }
  }

  if (month < 1 || month > 12) {
    return { valid: false, error: `ماه جلالی باید بین ۱ و ۱۲ باشد (${month} نامعتبر)` }
  }

  // Day validation per month
  let maxDay: number
  if (month <= 6) {
    maxDay = 31
  } else if (month <= 11) {
    maxDay = 30
  } else {
    // Month 12: 29 days normally, 30 in leap years
    maxDay = 30
  }

  if (day < 1 || day > maxDay) {
    return { valid: false, error: `روز ماه ${month} جلالی باید بین ۱ و ${maxDay} باشد (${day} نامعتبر)` }
  }

  return { valid: true }
}

// ---------------------------------------------------------------------------
// Organization & Program Code Validation
// ---------------------------------------------------------------------------

/**
 * Validate an organization code.
 * Format: uppercase letters, digits, hyphens — 2–20 characters.
 * Example: "DEP-01", "MGT-IT-03"
 */
export function validateOrganizationCode(
  code: string
): { valid: boolean; error?: string } {
  if (!code || typeof code !== 'string') {
    return { valid: false, error: 'کد سازمان الزامی است' }
  }

  const trimmed = code.trim()

  if (trimmed.length < 2 || trimmed.length > 20) {
    return { valid: false, error: 'کد سازمان باید بین ۲ و ۲۰ کاراکتر باشد' }
  }

  if (!/^[A-Za-z0-9\-]+$/.test(trimmed)) {
    return { valid: false, error: 'کد سازمان فقط می‌تواند شامل حروف انگلیسی، اعداد و خط تیره باشد' }
  }

  return { valid: true }
}

/**
 * Validate a program code.
 * Format: letters, digits, hyphens, dots — 2–30 characters.
 * Example: "PRG-1403-001", "INFRA.2024.A"
 */
export function validateProgramCode(
  code: string
): { valid: boolean; error?: string } {
  if (!code || typeof code !== 'string') {
    return { valid: false, error: 'کد برنامه الزامی است' }
  }

  const trimmed = code.trim()

  if (trimmed.length < 2 || trimmed.length > 30) {
    return { valid: false, error: 'کد برنامه باید بین ۲ و ۳۰ کاراکتر باشد' }
  }

  if (!/^[A-Za-z0-9\-.]+$/.test(trimmed)) {
    return { valid: false, error: 'کد برنامه فقط می‌تواند شامل حروف انگلیسی، اعداد، خط تیره و نقطه باشد' }
  }

  return { valid: true }
}

// ---------------------------------------------------------------------------
// Percentage & Weight Sum Validation
// ---------------------------------------------------------------------------

/**
 * Validate that a value is a valid percentage (0–100 inclusive).
 */
export function validatePercentage(
  value: number
): { valid: boolean; error?: string } {
  if (typeof value !== 'number' || isNaN(value)) {
    return { valid: false, error: 'درصد باید یک عدد باشد' }
  }

  if (value < 0 || value > 100) {
    return { valid: false, error: 'درصد باید بین ۰ و ۱۰۰ باشد' }
  }

  return { valid: true }
}

/**
 * Validate that the sum of activity weights in a program is approximately 100%.
 * Allows a tolerance of ±2 to account for rounding.
 *
 * @param weights  Array of weight values (null/undefined treated as 0)
 * @param tolerance  Allowed deviation from 100 (default: 2)
 */
export function validateWeightSum(
  weights: (number | null | undefined)[],
  tolerance: number = 2
): { valid: boolean; error?: string; sum: number } {
  const sum = weights.reduce((acc, w) => acc + (w ?? 0), 0)
  const deviation = Math.abs(sum - 100)

  if (deviation > tolerance) {
    return {
      valid: false,
      error: `مجموع وزن‌های فعالیت‌ها ${Math.round(sum * 100) / 100} است — باید تقریباً ۱۰۰ باشد ( toleranc ${tolerance})`,
      sum,
    }
  }

  return { valid: true, sum }
}

// ---------------------------------------------------------------------------
// Composite Validators
// ---------------------------------------------------------------------------

/**
 * Comprehensive program validation.
 */
export function validateProgram(data: {
  programName?: string
  programCode?: string
  ownerUnitId?: number
  fiscalYearId?: number
  plannedStartDate?: Date | string | null
  plannedEndDate?: Date | string | null
  overallWeight?: number | null
  progressPercent?: number
  [key: string]: unknown
}): { valid: boolean; errors: string[] } {
  const errors: string[] = []

  // Required fields
  const nameCheck = validateRequired(data.programName, 'نام برنامه')
  if (!nameCheck.valid && nameCheck.error) errors.push(nameCheck.error)

  const codeCheck = validateRequired(data.programCode, 'کد برنامه')
  if (!codeCheck.valid && codeCheck.error) errors.push(codeCheck.error)

  // Program code format
  if (data.programCode && typeof data.programCode === 'string') {
    const codeFormatCheck = validateProgramCode(data.programCode)
    if (!codeFormatCheck.valid && codeFormatCheck.error) errors.push(codeFormatCheck.error)
  }

  const ownerCheck = validateRequired(data.ownerUnitId, 'واحد مالک')
  if (!ownerCheck.valid && ownerCheck.error) errors.push(ownerCheck.error)

  const fyCheck = validateRequired(data.fiscalYearId, 'سال مالی')
  if (!fyCheck.valid && fyCheck.error) errors.push(fyCheck.error)

  // Date range
  const startDate =
    data.plannedStartDate instanceof Date
      ? data.plannedStartDate
      : data.plannedStartDate
        ? new Date(data.plannedStartDate)
        : null
  const endDate =
    data.plannedEndDate instanceof Date
      ? data.plannedEndDate
      : data.plannedEndDate
        ? new Date(data.plannedEndDate)
        : null
  const dateCheck = validateDateRange(startDate, endDate)
  if (!dateCheck.valid && dateCheck.error) errors.push(dateCheck.error)

  // Weight
  const weightCheck = validateWeight(data.overallWeight ?? null)
  if (!weightCheck.valid && weightCheck.error) errors.push(weightCheck.error)

  // Progress
  if (data.progressPercent !== undefined) {
    const progressCheck = validateProgress(data.progressPercent)
    if (!progressCheck.valid && progressCheck.error)
      errors.push(progressCheck.error)
  }

  return { valid: errors.length === 0, errors }
}

/**
 * Comprehensive activity validation.
 */
export function validateActivity(data: {
  activityName?: string
  programId?: number
  weight?: number | null
  progressPercent?: number
  plannedStartDate?: Date | string | null
  plannedEndDate?: Date | string | null
  [key: string]: unknown
}): { valid: boolean; errors: string[] } {
  const errors: string[] = []

  // Required fields
  const nameCheck = validateRequired(data.activityName, 'نام فعالیت')
  if (!nameCheck.valid && nameCheck.error) errors.push(nameCheck.error)

  const programCheck = validateRequired(data.programId, 'برنامه')
  if (!programCheck.valid && programCheck.error)
    errors.push(programCheck.error)

  // Date range
  const startDate =
    data.plannedStartDate instanceof Date
      ? data.plannedStartDate
      : data.plannedStartDate
        ? new Date(data.plannedStartDate)
        : null
  const endDate =
    data.plannedEndDate instanceof Date
      ? data.plannedEndDate
      : data.plannedEndDate
        ? new Date(data.plannedEndDate)
        : null
  const dateCheck = validateDateRange(startDate, endDate)
  if (!dateCheck.valid && dateCheck.error) errors.push(dateCheck.error)

  // Weight
  const weightCheck = validateWeight(data.weight ?? null)
  if (!weightCheck.valid && weightCheck.error) errors.push(weightCheck.error)

  // Progress
  if (data.progressPercent !== undefined) {
    const progressCheck = validateProgress(data.progressPercent)
    if (!progressCheck.valid && progressCheck.error)
      errors.push(progressCheck.error)
  }

  return { valid: errors.length === 0, errors }
}
