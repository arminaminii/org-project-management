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
