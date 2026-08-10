import { NextRequest, NextResponse } from 'next/server'
import * as XLSX from 'xlsx'
import { db } from '@/lib/db'

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData()
    const file = formData.get('file') as File | null

    if (!file) {
      return NextResponse.json({ error: 'فایل ارسال نشده است' }, { status: 400 })
    }

    // Validate file extension
    const fileName = file.name.toLowerCase()
    if (!fileName.endsWith('.xlsx') && !fileName.endsWith('.xls')) {
      return NextResponse.json({ error: 'فقط فایل‌های Excel (.xlsx, .xls) مجاز هستند' }, { status: 400 })
    }

    // Read file buffer
    const arrayBuffer = await file.arrayBuffer()
    const buffer = Buffer.from(arrayBuffer)

    // Parse the Excel workbook
    const workbook = XLSX.read(buffer, { type: 'buffer', cellDates: true })

    const sheets: {
      sheetName: string
      headerRows: number
      activityRows: number
      rawHeaders: { rawId: number; rawProgramTitle: string | null; rawManagerName: string | null; rowNumber: number }[]
    }[] = []

    // Process each sheet
    for (const sheetName of workbook.SheetNames) {
      const worksheet = workbook.Sheets[sheetName]
      if (!worksheet) continue

      // Convert sheet to JSON rows
      const jsonData = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, {
        defval: '',
        raw: false,
      })

      if (jsonData.length === 0) continue

      // Create import batch
      const batch = await db.importBatch.create({
        data: {
          sourceFileName: file.name,
          sheetName,
          status: 'PARSED',
          notes: `Sheet: ${sheetName}, Total rows: ${jsonData.length}`,
        },
      })

      // Separate header rows from activity rows
      const headerRowIndices: number[] = []
      const activityRowIndices: number[] = []

      for (let i = 0; i < jsonData.length; i++) {
        const row = jsonData[i]
        const keys = Object.keys(row)
        const values = Object.values(row).map(String)

        const hasProgramTitle = keys.some((k) =>
          /برنامه|پروژه|program|project|عنوان/i.test(k) && String(row[k]).trim() !== ''
        )
        const hasProgramNo = keys.some((k) =>
          /شماره|کد|number|code|no/i.test(k) && String(row[k]).trim() !== ''
        )
        const hasActivityDesc = keys.some((k) =>
          /فعالیت|عملیات|activity|task|اقدام|شرح/i.test(k) && String(row[k]).trim() !== ''
        )
        const hasSequenceNo = keys.some((k) =>
          /ردیف|س序|seq|row|شماره/i.test(k) && String(row[k]).trim() !== ''
        )
        const hasWeight = keys.some((k) =>
          /وزن|weight|درصد/i.test(k) && String(row[k]).trim() !== ''
        )
        const hasMonthMarks = values.some((v) => /^[✓√×●◆1X]+$/i.test(v.trim()))

        if ((hasProgramTitle || hasProgramNo) && !hasActivityDesc) {
          headerRowIndices.push(i)
        } else if (hasActivityDesc || (hasSequenceNo && hasWeight)) {
          activityRowIndices.push(i)
        } else if (hasMonthMarks || hasWeight) {
          activityRowIndices.push(i)
        } else {
          activityRowIndices.push(i)
        }
      }

      if (headerRowIndices.length === 0 && jsonData.length > 0) {
        headerRowIndices.push(0)
        const idx = activityRowIndices.indexOf(0)
        if (idx !== -1) activityRowIndices.splice(idx, 1)
      }

      // Create raw program header records
      const rawHeaders: { rawId: number; rawProgramTitle: string | null; rawManagerName: string | null; rowNumber: number }[] = []
      for (const rowIdx of headerRowIndices) {
        const row = jsonData[rowIdx]
        const rawProgramTitle = findFieldValue(row, ['برنامه', 'پروژه', 'program', 'project', 'عنوان برنامه', 'عنوان'])
        const rawManagerName = findFieldValue(row, ['مدیر', 'manager', 'متولی', 'مسئول', 'مدیریت متولی'])
        const rawProjectTitle = findFieldValue(row, ['پروژه', 'project', 'عنوان پروژه'])
        const rawProgramNo = findFieldValue(row, ['شماره', 'کد برنامه', 'program no', 'code'])
        const rawWeight = findFieldValue(row, ['وزن', 'weight', 'درصد وزن'])
        const rawStartDate = findFieldValue(row, ['شروع', 'start', 'تاریخ شروع', 'از'])
        const rawEndDate = findFieldValue(row, ['پایان', 'end', 'تاریخ پایان', 'تا'])
        const rawGoal = findFieldValue(row, ['هدف', 'goal', 'شرح هدف'])

        const rawHeader = await db.rawProgramHeader.create({
          data: {
            batchId: batch.batchId,
            rowNumber: rowIdx + 1,
            rawProgramTitle: rawProgramTitle || null,
            rawManagerName: rawManagerName || null,
            rawProjectTitle: rawProjectTitle || null,
            rawProgramNo: rawProgramNo || null,
            rawWeight: rawWeight || null,
            rawStartDate: rawStartDate || null,
            rawEndDate: rawEndDate || null,
            rawGoal: rawGoal || null,
            rawAllCells: JSON.stringify(row),
          },
        })

        rawHeaders.push({
          rawId: rawHeader.rawId,
          rawProgramTitle: rawHeader.rawProgramTitle,
          rawManagerName: rawHeader.rawManagerName,
          rowNumber: rawHeader.rowNumber,
        })
      }

      // Create raw activity row records
      for (const rowIdx of activityRowIndices) {
        const row = jsonData[rowIdx]
        const rawDescription = findFieldValue(row, ['فعالیت', 'activity', 'شرح', 'عملیات', 'اقدام', 'توضیحات'])
        const rawWeight = findFieldValue(row, ['وزن', 'weight', 'درصد'])
        const rawExecutingUnits = findFieldValue(row, ['واحد', 'unit', 'واحد اجرا', 'executing', 'مدیریت اجرا'])
        const rawObjective = findFieldValue(row, ['هدف', 'objective', 'شرح هدف'])
        const rawPrerequisite = findFieldValue(row, ['پیش‌نیاز', 'prerequisite', 'پیشنیاز'])
        const sequenceNo = findFieldValue(row, ['ردیف', 'seq', 'شماره', 'row'])

        const monthMarks: string[] = []
        for (const [key, value] of Object.entries(row)) {
          if (/^(فروردین|اردیبهشت|خرداد|تیر|مرداد|شهریور|مهر|آبان|آذر|دی|بهمن|اسفند|m1|m2|m3|m4|m5|m6|m7|m8|m9|m10|m11|m12|1|2|3|4|5|6|7|8|9|10|11|12)$/i.test(key.trim())) {
            monthMarks.push(`${key}:${value}`)
          }
        }

        await db.rawActivityRow.create({
          data: {
            batchId: batch.batchId,
            rowNumber: rowIdx + 1,
            sequenceNo: sequenceNo ? parseInt(sequenceNo, 10) || null : null,
            rawDescription: rawDescription || null,
            rawWeight: rawWeight || null,
            rawExecutingUnits: rawExecutingUnits || null,
            rawObjective: rawObjective || null,
            rawPrerequisite: rawPrerequisite || null,
            rawMonthMarks: monthMarks.length > 0 ? monthMarks.join(';') : null,
            rawNotes: null,
            rawAllCells: JSON.stringify(row),
          },
        })
      }

      sheets.push({
        sheetName,
        headerRows: headerRowIndices.length,
        activityRows: activityRowIndices.length,
        rawHeaders,
      })
    }

    if (sheets.length === 0) {
      return NextResponse.json({ error: 'هیچ داده‌ای در فایل یافت نشد' }, { status: 400 })
    }

    const firstBatch = await db.importBatch.findFirst({
      where: { sourceFileName: file.name },
      orderBy: { batchId: 'desc' },
    })

    return NextResponse.json({
      batchId: firstBatch?.batchId,
      sheets,
    })
  } catch (error) {
    console.error('Import upload error:', error)
    return NextResponse.json(
      { error: 'خطا در پردازش فایل Excel' },
      { status: 500 }
    )
  }
}

function findFieldValue(row: Record<string, unknown>, possibleKeys: string[]): string | null {
  const rowKeys = Object.keys(row)

  for (const possibleKey of possibleKeys) {
    const exactKey = rowKeys.find((k) => k.trim().toLowerCase() === possibleKey.toLowerCase())
    if (exactKey && String(row[exactKey]).trim() !== '') {
      return String(row[exactKey]).trim()
    }

    const partialKey = rowKeys.find((k) => {
      const kLower = k.trim().toLowerCase()
      const pLower = possibleKey.toLowerCase()
      return kLower.includes(pLower) || pLower.includes(kLower)
    })
    if (partialKey && String(row[partialKey]).trim() !== '') {
      return String(row[partialKey]).trim()
    }
  }

  return null
}
