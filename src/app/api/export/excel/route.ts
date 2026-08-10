import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import {
  createExcelBuffer,
  formatDateJalali,
  getColumnsForType,
  getSheetNameForType,
  type ExportType,
} from '@/lib/export-utils'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const type = (searchParams.get('type') || 'programs') as ExportType

    // Fetch data based on export type
    const rows = await fetchExportData(type)
    const columns = getColumnsForType(type)
    const sheetName = getSheetNameForType(type)

    // Create Excel buffer
    const buffer = createExcelBuffer([{ sheetName, columns, rows }])

    // Generate filename
    const persianTypeNames: Record<ExportType, string> = {
      programs: 'برنامه‌ها',
      activities: 'فعالیت‌ها',
      delayed: 'تأخیرها',
      performance: 'عملکرد',
    }

    const fileName = `${persianTypeNames[type]}_${new Date().toISOString().split('T')[0]}.xlsx`

    return new NextResponse(buffer, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      },
    })
  } catch (error) {
    console.error('Export Excel error:', error)
    return NextResponse.json({ error: 'خطا در تولید فایل Excel' }, { status: 500 })
  }
}

// ============================================================================
//  Data Fetcher
// ============================================================================

async function fetchExportData(type: ExportType): Promise<Record<string, unknown>[]> {
  switch (type) {
    case 'programs': {
      const programs = await db.program.findMany({
        where: { isActive: true },
        include: {
          ownerUnit: true,
          status: true,
        },
        orderBy: { programCode: 'asc' },
      })

      return programs.map((p) => ({
        programCode: p.programCode,
        programName: p.programName,
        ownerUnitName: p.ownerUnit?.organizationName || '-',
        statusName: p.status?.statusName || '-',
        progressPercent: p.progressPercent,
        overallWeight: p.overallWeight,
        plannedStartDate: formatDateJalali(p.plannedStartDate),
        plannedEndDate: formatDateJalali(p.plannedEndDate),
      }))
    }

    case 'activities': {
      const activities = await db.activity.findMany({
        where: { isActive: true },
        include: {
          program: true,
          status: true,
        },
        orderBy: { activityCode: 'asc' },
      })

      return activities.map((a) => ({
        activityCode: a.activityCode || '-',
        activityName: a.activityName,
        activityType: a.activityType,
        programName: a.program?.programName || '-',
        weight: a.weight,
        progressPercent: a.progressPercent,
        statusName: a.status?.statusName || '-',
      }))
    }

    case 'delayed': {
      // Find activities that are delayed (end date passed but not completed)
      const now = new Date()
      const delayedActivities = await db.activity.findMany({
        where: {
          isActive: true,
          plannedEndDate: { lt: now },
          progressPercent: { lt: 100 },
        },
        include: {
          status: true,
        },
        orderBy: { plannedEndDate: 'asc' },
      })

      return delayedActivities.map((a) => {
        const delayDays = a.plannedEndDate
          ? Math.ceil((now.getTime() - new Date(a.plannedEndDate).getTime()) / 86400000)
          : 0

        return {
          activityName: a.activityName,
          activityType: a.activityType,
          delayDays,
          progressPercent: a.progressPercent,
          statusName: a.status?.statusName || '-',
        }
      })
    }

    case 'performance': {
      const programs = await db.program.findMany({
        where: { isActive: true },
        include: {
          status: true,
          progressHistory: {
            orderBy: { reportDate: 'desc' },
            take: 1,
          },
        },
        orderBy: { programCode: 'asc' },
      })

      return programs.map((p) => {
        const latestProgress = p.progressHistory[0]
        const plannedProgress = latestProgress?.plannedProgressPercent || 0
        const actualProgress = latestProgress?.actualProgressPercent || p.progressPercent
        const deviation = actualProgress - plannedProgress

        return {
          programName: p.programName,
          plannedProgress: Math.round(plannedProgress * 100) / 100,
          actualProgress: Math.round(actualProgress * 100) / 100,
          deviation: Math.round(deviation * 100) / 100,
          statusName: p.status?.statusName || '-',
        }
      })
    }

    default:
      return []
  }
}
