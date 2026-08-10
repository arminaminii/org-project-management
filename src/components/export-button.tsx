'use client'

import React, { useState } from 'react'
import {
  Download, FileSpreadsheet, FileText, File, Loader2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from '@/components/ui/dropdown-menu'

// ============================================================================
// Types
// ============================================================================
export type ExportFormat = 'csv' | 'excel' | 'pdf'
export type ExportDataType = 'programs' | 'activities' | 'delayed' | 'performance'

interface ExportButtonProps {
  /** What data to export */
  dataType?: ExportDataType
  /** Optional label override */
  label?: string
  /** Variant of the trigger button */
  variant?: 'default' | 'outline' | 'ghost' | 'secondary' | 'destructive' | 'link'
  /** Size of the trigger button */
  size?: 'default' | 'sm' | 'lg' | 'icon'
  /** Which formats to offer (default: all three) */
  formats?: ExportFormat[]
  /** Callback after successful download */
  onSuccess?: (format: ExportFormat) => void
  /** Callback on error */
  onError?: (error: string) => void
}

// ============================================================================
// API Paths
// ============================================================================
const API_PATHS: Record<ExportFormat, string> = {
  csv: '/api/export/csv',
  excel: '/api/export/excel',
  pdf: '/api/export/pdf',
}

const FORMAT_LABELS: Record<ExportFormat, string> = {
  csv: 'CSV',
  excel: 'Excel',
  pdf: 'PDF',
}

const FORMAT_ICONS: Record<ExportFormat, React.ElementType> = {
  csv: FileText,
  excel: FileSpreadsheet,
  pdf: File,
}

// ============================================================================
// Export Button Component
// ============================================================================
export function ExportButton({
  dataType = 'programs',
  label = 'خروجی',
  variant = 'outline',
  size = 'sm',
  formats = ['csv', 'excel', 'pdf'],
  onSuccess,
  onError,
}: ExportButtonProps) {
  const [isExporting, setIsExporting] = useState<ExportFormat | null>(null)

  const handleExport = async (format: ExportFormat) => {
    setIsExporting(format)
    try {
      const apiPath = `${API_PATHS[format]}?type=${dataType}`
      const response = await fetch(apiPath)

      if (!response.ok) {
        // Try to parse error message
        let errorMsg = 'خطا در تولید فایل'
        try {
          const errData = await response.json()
          // If PDF stub returns JSON with message, show it
          if (errData.message) {
            errorMsg = errData.message
          } else if (errData.error) {
            errorMsg = errData.error
          }
        } catch {
          // Ignore JSON parse error
        }
        throw new Error(errorMsg)
      }

      // Check content type
      const contentType = response.headers.get('content-type') || ''

      // If the response is JSON (PDF stub), don't try to download as file
      if (contentType.includes('application/json')) {
        const jsonData = await response.json()
        throw new Error(jsonData.message || 'فرمت PDF هنوز پیاده‌سازی نشده است')
      }

      // Download the file
      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url

      // Extract filename from Content-Disposition header
      const contentDisposition = response.headers.get('content-disposition')
      let filename = `${dataType}_${new Date().toISOString().split('T')[0]}`

      if (contentDisposition) {
        // Try to extract filename*=UTF-8''encoded_name
        const utf8Match = contentDisposition.match(/filename\*=UTF-8''(.+)/i)
        if (utf8Match) {
          filename = decodeURIComponent(utf8Match[1])
        } else {
          // Try regular filename="name"
          const match = contentDisposition.match(/filename="?([^";\n]+)"?/i)
          if (match) {
            filename = match[1]
          }
        }
      }

      // Add extension if missing
      if (format === 'csv' && !filename.endsWith('.csv')) filename += '.csv'
      if (format === 'excel' && !filename.endsWith('.xlsx')) filename += '.xlsx'
      if (format === 'pdf' && !filename.endsWith('.pdf')) filename += '.pdf'

      a.download = filename
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)

      onSuccess?.(format)
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'خطا در خروجی‌گیری'
      onError?.(errorMsg)
    } finally {
      setIsExporting(null)
    }
  }

  // If only one format, render a single button
  if (formats.length === 1) {
    const fmt = formats[0]
    const Icon = FORMAT_ICONS[fmt]
    return (
      <Button
        variant={variant}
        size={size}
        className="gap-1.5"
        disabled={isExporting !== null}
        onClick={() => handleExport(fmt)}
      >
        {isExporting === fmt ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <Icon className="w-4 h-4" />
        )}
        {label}
      </Button>
    )
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant={variant}
          size={size}
          className="gap-1.5"
          disabled={isExporting !== null}
        >
          {isExporting ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Download className="w-4 h-4" />
          )}
          {label}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-40">
        <DropdownMenuLabel className="text-xs">فرمت خروجی</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {formats.map((format) => {
          const Icon = FORMAT_ICONS[format]
          return (
            <DropdownMenuItem
              key={format}
              className="gap-2 cursor-pointer"
              disabled={isExporting !== null}
              onClick={() => handleExport(format)}
            >
              <Icon className="w-4 h-4" />
              <span>{FORMAT_LABELS[format]}</span>
              {isExporting === format && (
                <Loader2 className="w-3 h-3 animate-spin mr-auto" />
              )}
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
