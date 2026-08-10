'use client'

import React, { useState, useCallback, useRef } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useAppStore } from '@/lib/store'
import {
  Card, CardContent, CardDescription, CardHeader, CardTitle,
} from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Progress } from '@/components/ui/progress'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table'
import {
  Upload, FileSpreadsheet, CheckCircle2, AlertTriangle, XCircle,
  ArrowLeft, ArrowRight, Download, FileText, Loader2, FolderOpen,
  Check, ChevronLeft, ChevronRight,
} from 'lucide-react'

// ============================================================================
//  Types
// ============================================================================

type ImportStep = 'upload' | 'preview' | 'validate' | 'mapping' | 'confirm' | 'result' | 'error'

interface UploadResult {
  batchId: number
  sheets: {
    sheetName: string
    headerRows: number
    activityRows: number
    rawHeaders: { rawId: number; rawProgramTitle: string | null; rawManagerName: string | null; rowNumber: number }[]
  }[]
}

interface ValidationResult {
  valid: boolean
  warnings: { type: string; message: string; row: number; field: string; suggestion?: string }[]
  unmatchedOrgs: string[]
  duplicatePrograms: string[]
  invalidDates: number[]
  invalidWeights: number[]
  summary: {
    totalRows: number
    validRows: number
    warningRows: number
    errorRows: number
  }
}

interface ConfirmResult {
  imported: {
    programs: number
    activities: number
    timings: number
  }
}

// ============================================================================
//  Component
// ============================================================================

export default function ImportExcelView() {
  const [step, setStep] = useState<ImportStep>('upload')
  const [file, setFile] = useState<File | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [uploadResult, setUploadResult] = useState<UploadResult | null>(null)
  const [validationResult, setValidationResult] = useState<ValidationResult | null>(null)
  const [confirmResult, setConfirmResult] = useState<ConfirmResult | null>(null)
  const [orgMappings, setOrgMappings] = useState<Record<string, string>>({})
  const [isProcessing, setIsProcessing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [progressValue, setProgressValue] = useState(0)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Fetch organizations for mapping dropdown
  const { data: orgsData } = useQuery({
    queryKey: ['organizations-for-mapping'],
    queryFn: () => fetch('/api/organization').then((r) => r.json()),
    enabled: step === 'mapping',
  })

  const organizations = orgsData?.organizations || orgsData || []

  // ============================================================================
  //  File handling
  // ============================================================================

  const handleFileSelect = useCallback((selectedFile: File) => {
    const name = selectedFile.name.toLowerCase()
    if (name.endsWith('.xlsx') || name.endsWith('.xls')) {
      setFile(selectedFile)
      setError(null)
    } else {
      setError('فقط فایل‌های Excel (.xlsx, .xls) مجاز هستند')
    }
  }, [])

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(true)
  }, [])

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
  }, [])

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
    const droppedFile = e.dataTransfer.files[0]
    if (droppedFile) handleFileSelect(droppedFile)
  }, [handleFileSelect])

  const handleInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0]
    if (selectedFile) handleFileSelect(selectedFile)
  }, [handleFileSelect])

  // ============================================================================
  //  Upload
  // ============================================================================

  const handleUpload = async () => {
    if (!file) return
    setIsProcessing(true)
    setError(null)
    setProgressValue(20)

    try {
      const formData = new FormData()
      formData.append('file', file)

      const response = await fetch('/api/import/upload', {
        method: 'POST',
        body: formData,
      })

      setProgressValue(60)

      if (!response.ok) {
        const errData = await response.json()
        throw new Error(errData.error || 'خطا در بارگذاری فایل')
      }

      const data: UploadResult = await response.json()
      setUploadResult(data)
      setProgressValue(100)
      setStep('preview')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در بارگذاری')
      setStep('error')
    } finally {
      setIsProcessing(false)
      setProgressValue(0)
    }
  }

  // ============================================================================
  //  Validate
  // ============================================================================

  const handleValidate = async () => {
    if (!uploadResult) return
    setIsProcessing(true)
    setError(null)
    setProgressValue(30)

    try {
      const response = await fetch('/api/import/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ batchId: uploadResult.batchId }),
      })

      setProgressValue(70)

      if (!response.ok) {
        const errData = await response.json()
        throw new Error(errData.error || 'خطا در اعتبارسنجی')
      }

      const data: ValidationResult = await response.json()
      setValidationResult(data)
      setProgressValue(100)

      // If there are unmatched orgs, go to mapping step
      if (data.unmatchedOrgs.length > 0) {
        setStep('mapping')
      } else if (data.valid) {
        setStep('confirm')
      } else {
        setStep('validate')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در اعتبارسنجی')
      setStep('error')
    } finally {
      setIsProcessing(false)
      setProgressValue(0)
    }
  }

  // ============================================================================
  //  Confirm Import
  // ============================================================================

  const handleConfirm = async () => {
    if (!uploadResult) return
    setIsProcessing(true)
    setError(null)
    setProgressValue(10)

    try {
      // Convert orgMappings from string values to number
      const numericMappings: Record<string, number> = {}
      for (const [key, value] of Object.entries(orgMappings)) {
        if (value) numericMappings[key] = parseInt(value, 10)
      }

      setProgressValue(30)

      const response = await fetch('/api/import/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          batchId: uploadResult.batchId,
          mappings: numericMappings,
        }),
      })

      setProgressValue(70)

      if (!response.ok) {
        const errData = await response.json()
        throw new Error(errData.error || 'خطا در ثبت نهایی')
      }

      const data: ConfirmResult = await response.json()
      setConfirmResult(data)
      setProgressValue(100)
      setStep('result')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ثبت نهایی')
      setStep('error')
    } finally {
      setIsProcessing(false)
      setProgressValue(0)
    }
  }

  // ============================================================================
  //  Export handlers
  // ============================================================================

  const handleExport = (type: string, format: string) => {
    window.open(`/api/export/${format}?type=${type}`, '_blank')
  }

  // ============================================================================
  //  Reset
  // ============================================================================

  const handleReset = () => {
    setStep('upload')
    setFile(null)
    setUploadResult(null)
    setValidationResult(null)
    setConfirmResult(null)
    setOrgMappings({})
    setError(null)
    setIsProcessing(false)
    setProgressValue(0)
  }

  // ============================================================================
  //  Step indicator
  // ============================================================================

  const steps: { key: ImportStep; label: string }[] = [
    { key: 'upload', label: 'بارگذاری' },
    { key: 'preview', label: 'پیش‌نمایش' },
    { key: 'validate', label: 'اعتبارسنجی' },
    { key: 'mapping', label: 'نگاشت' },
    { key: 'confirm', label: 'تأیید' },
    { key: 'result', label: 'نتیجه' },
  ]

  const currentStepIndex = steps.findIndex((s) => s.key === step)

  // ============================================================================
  //  Render
  // ============================================================================

  return (
    <div className="space-y-6" dir="rtl">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">ورود و خروج Excel</h2>
          <p className="text-muted-foreground mt-1">
            وارد کردن داده‌ها از فایل Excel و خروج گرفتن گزارش‌ها
          </p>
        </div>
        <Button variant="outline" onClick={handleReset} className="gap-2">
          <ArrowLeft className="w-4 h-4" />
          شروع مجدد
        </Button>
      </div>

      {/* Two-column layout: Import + Export */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Import Section - 2 cols */}
        <div className="lg:col-span-2 space-y-4">
          {/* Step Indicator */}
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                {steps.map((s, i) => (
                  <div key={s.key} className="flex items-center">
                    <div
                      className={`flex items-center justify-center w-8 h-8 rounded-full text-sm font-medium transition-colors
                        ${i < currentStepIndex ? 'bg-emerald-500 text-white' : ''}
                        ${i === currentStepIndex ? 'bg-primary text-primary-foreground' : ''}
                        ${i > currentStepIndex ? 'bg-muted text-muted-foreground' : ''}
                      `}
                    >
                      {i < currentStepIndex ? <Check className="w-4 h-4" /> : i + 1}
                    </div>
                    <span className="text-xs mr-2 hidden sm:inline">{s.label}</span>
                    {i < steps.length - 1 && (
                      <div className={`w-8 h-0.5 mx-2 ${i < currentStepIndex ? 'bg-emerald-500' : 'bg-muted'}`} />
                    )}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Progress bar */}
          {isProcessing && (
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center gap-3">
                  <Loader2 className="w-5 h-5 animate-spin text-primary" />
                  <div className="flex-1">
                    <Progress value={progressValue} className="h-2" />
                  </div>
                  <span className="text-sm text-muted-foreground">{progressValue}%</span>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Error State */}
          {step === 'error' && error && (
            <Alert variant="destructive">
              <XCircle className="w-4 h-4" />
              <AlertTitle>خطا</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {/* ===== Step 1: Upload ===== */}
          {step === 'upload' && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Upload className="w-5 h-5" />
                  بارگذاری فایل Excel
                </CardTitle>
                <CardDescription>
                  فایل Excel شامل داده‌های برنامه‌ها و فعالیت‌ها را بارگذاری کنید
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div
                  className={`border-2 border-dashed rounded-lg p-8 text-center transition-colors cursor-pointer
                    ${isDragging ? 'border-primary bg-primary/5' : 'border-muted-foreground/25 hover:border-primary/50'}
                  `}
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.xls"
                    className="hidden"
                    onChange={handleInputChange}
                  />
                  <FileSpreadsheet className="w-12 h-12 mx-auto text-muted-foreground mb-3" />
                  <p className="text-sm text-muted-foreground">
                    فایل Excel را اینجا بکشید و رها کنید یا کلیک کنید
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    فرمت‌های مجاز: .xlsx, .xls
                  </p>
                </div>

                {file && (
                  <div className="mt-4 flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                    <div className="flex items-center gap-3">
                      <FileSpreadsheet className="w-5 h-5 text-primary" />
                      <div>
                        <p className="text-sm font-medium">{file.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {(file.size / 1024).toFixed(1)} کیلوبایت
                        </p>
                      </div>
                    </div>
                    <Button onClick={handleUpload} disabled={isProcessing} className="gap-2">
                      {isProcessing ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          در حال بارگذاری...
                        </>
                      ) : (
                        <>
                          <Upload className="w-4 h-4" />
                          بارگذاری
                        </>
                      )}
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* ===== Step 2: Preview ===== */}
          {step === 'preview' && uploadResult && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <FolderOpen className="w-5 h-5" />
                  پیش‌نمایش داده‌ها
                </CardTitle>
                <CardDescription>
                  مرور داده‌های استخراج‌شده قبل از اعتبارسنجی
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>نام شیت</TableHead>
                      <TableHead className="text-center">ردیف‌های هدر</TableHead>
                      <TableHead className="text-center">ردیف‌های فعالیت</TableHead>
                      <TableHead className="text-center">مجموع</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {uploadResult.sheets.map((sheet) => (
                      <TableRow key={sheet.sheetName}>
                        <TableCell className="font-medium">{sheet.sheetName}</TableCell>
                        <TableCell className="text-center">
                          <Badge variant="secondary">{sheet.headerRows}</Badge>
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge variant="secondary">{sheet.activityRows}</Badge>
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge>{sheet.headerRows + sheet.activityRows}</Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>

                {/* Raw headers preview */}
                {uploadResult.sheets.some((s) => s.rawHeaders.length > 0) && (
                  <div className="mt-4">
                    <h4 className="text-sm font-medium mb-2">برنامه‌های شناسایی‌شده:</h4>
                    <div className="max-h-48 overflow-y-auto space-y-1">
                      {uploadResult.sheets.flatMap((s) => s.rawHeaders).map((h) => (
                        <div key={h.rawId} className="flex items-center gap-2 text-sm p-2 bg-muted/30 rounded">
                          <span className="text-muted-foreground">ردیف {h.rowNumber}:</span>
                          <span className="font-medium">{h.rawProgramTitle || 'بدون عنوان'}</span>
                          {h.rawManagerName && (
                            <Badge variant="outline" className="text-xs">{h.rawManagerName}</Badge>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between pt-4">
                  <Button variant="outline" onClick={() => setStep('upload')} className="gap-2">
                    <ChevronRight className="w-4 h-4" />
                    بازگشت
                  </Button>
                  <Button onClick={handleValidate} disabled={isProcessing} className="gap-2">
                    {isProcessing ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        در حال اعتبارسنجی...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        اعتبارسنجی
                      </>
                    )}
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* ===== Step 3: Validate Results ===== */}
          {step === 'validate' && validationResult && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  {validationResult.valid ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                  ) : (
                    <XCircle className="w-5 h-5 text-destructive" />
                  )}
                  نتیجه اعتبارسنجی
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Summary */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 bg-muted/50 rounded-lg text-center">
                    <div className="text-lg font-bold">{validationResult.summary.totalRows}</div>
                    <div className="text-xs text-muted-foreground">مجموع ردیف‌ها</div>
                  </div>
                  <div className="p-3 bg-emerald-50 dark:bg-emerald-500/10 rounded-lg text-center">
                    <div className="text-lg font-bold text-emerald-600">✅ {validationResult.summary.validRows}</div>
                    <div className="text-xs text-muted-foreground">ردیف‌های معتبر</div>
                  </div>
                  <div className="p-3 bg-amber-50 dark:bg-amber-500/10 rounded-lg text-center">
                    <div className="text-lg font-bold text-amber-600">⚠️ {validationResult.summary.warningRows}</div>
                    <div className="text-xs text-muted-foreground">هشدارها</div>
                  </div>
                  <div className="p-3 bg-red-50 dark:bg-red-500/10 rounded-lg text-center">
                    <div className="text-lg font-bold text-red-600">❌ {validationResult.summary.errorRows}</div>
                    <div className="text-xs text-muted-foreground">خطاها</div>
                  </div>
                </div>

                {/* Warnings list */}
                {validationResult.warnings.length > 0 && (
                  <div className="max-h-64 overflow-y-auto space-y-2">
                    <h4 className="text-sm font-medium">هشدارها و خطاها:</h4>
                    {validationResult.warnings.map((w, i) => (
                      <div
                        key={i}
                        className={`flex items-start gap-2 p-2 rounded text-sm ${
                          w.type.includes('INVALID') ? 'bg-red-50 dark:bg-red-500/10' : 'bg-amber-50 dark:bg-amber-500/10'
                        }`}
                      >
                        {w.type.includes('INVALID') ? (
                          <XCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                        )}
                        <div>
                          <span className="text-muted-foreground ml-1">[ردیف {w.row}]</span>
                          {w.message}
                          {w.suggestion && (
                            <span className="text-emerald-600 mr-1">→ پیشنهاد: {w.suggestion}</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-between pt-4">
                  <Button variant="outline" onClick={() => setStep('preview')} className="gap-2">
                    <ChevronRight className="w-4 h-4" />
                    بازگشت
                  </Button>
                  {!validationResult.valid && validationResult.summary.errorRows > 0 ? (
                    <p className="text-sm text-destructive">
                      لطفاً خطاهای بالا را اصلاح کنید و مجدداً بارگذاری کنید
                    </p>
                  ) : (
                    <Button onClick={() => setStep('confirm')} className="gap-2">
                      <ChevronLeft className="w-4 h-4" />
                      ادامه با هشدارها
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          {/* ===== Step 4: Mapping ===== */}
          {step === 'mapping' && validationResult && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 text-amber-500" />
                  نگاشت سازمان‌ها
                </CardTitle>
                <CardDescription>
                  سازمان‌های شناسایی‌نشده را به سازمان‌های موجود نگاشت دهید
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {validationResult.unmatchedOrgs.length > 0 ? (
                  <div className="space-y-3">
                    {validationResult.unmatchedOrgs.map((orgName) => (
                      <div key={orgName} className="flex items-center gap-3 p-3 bg-muted/30 rounded-lg">
                        <div className="flex-1">
                          <p className="text-sm font-medium">{orgName}</p>
                          <p className="text-xs text-muted-foreground">
                            در سیستم یافت نشد
                            {validationResult.warnings.find((w) => w.message.includes(orgName))?.suggestion && (
                              <span className="text-emerald-600">
                                {' '}← پیشنهاد: {validationResult.warnings.find((w) => w.message.includes(orgName))?.suggestion}
                              </span>
                            )}
                          </p>
                        </div>
                        <Select
                          value={orgMappings[orgName] || ''}
                          onValueChange={(value) =>
                            setOrgMappings((prev) => ({ ...prev, [orgName]: value }))
                          }
                        >
                          <SelectTrigger className="w-64">
                            <SelectValue placeholder="انتخاب سازمان..." />
                          </SelectTrigger>
                          <SelectContent>
                            {Array.isArray(organizations) && organizations.map((org: { organizationId: number; organizationName: string }) => (
                              <SelectItem key={org.organizationId} value={String(org.organizationId)}>
                                {org.organizationName}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">همه سازمان‌ها شناسایی شدند</p>
                )}

                {/* Also show duplicate warnings */}
                {validationResult.duplicatePrograms.length > 0 && (
                  <div className="mt-4">
                    <h4 className="text-sm font-medium mb-2 flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-500" />
                      برنامه‌های تکراری:
                    </h4>
                    <div className="space-y-1">
                      {validationResult.duplicatePrograms.map((dup) => (
                        <div key={dup} className="text-sm p-2 bg-amber-50 dark:bg-amber-500/10 rounded">
                          {dup}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between pt-4">
                  <Button variant="outline" onClick={() => setStep('preview')} className="gap-2">
                    <ChevronRight className="w-4 h-4" />
                    بازگشت
                  </Button>
                  <Button onClick={() => setStep('confirm')} className="gap-2">
                    <ChevronLeft className="w-4 h-4" />
                    ادامه
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* ===== Step 5: Confirm ===== */}
          {step === 'confirm' && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                  تأیید ورود داده‌ها
                </CardTitle>
                <CardDescription>
                  مرور خلاصه و تأیید نهایی ورود داده‌ها
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="p-4 bg-muted/30 rounded-lg space-y-2">
                  <h4 className="text-sm font-medium mb-3">خلاصه ورود:</h4>
                  {uploadResult && (
                    <div className="grid grid-cols-2 gap-2 text-sm">
                      <span className="text-muted-foreground">فایل:</span>
                      <span className="font-medium">{file?.name}</span>
                      <span className="text-muted-foreground">تعداد شیت‌ها:</span>
                      <span className="font-medium">{uploadResult.sheets.length}</span>
                      <span className="text-muted-foreground">مجموع ردیف‌ها:</span>
                      <span className="font-medium">
                        {uploadResult.sheets.reduce(
                          (acc, s) => acc + s.headerRows + s.activityRows,
                          0
                        )}
                      </span>
                    </div>
                  )}
                  {validationResult && (
                    <div className="grid grid-cols-2 gap-2 text-sm mt-2">
                      <span className="text-muted-foreground">ردیف‌های معتبر:</span>
                      <span className="font-medium text-emerald-600">{validationResult.summary.validRows}</span>
                      <span className="text-muted-foreground">هشدارها:</span>
                      <span className="font-medium text-amber-600">{validationResult.summary.warningRows}</span>
                      <span className="text-muted-foreground">نگاشت سازمان‌ها:</span>
                      <span className="font-medium">{Object.keys(orgMappings).length}</span>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between pt-4">
                  <Button
                    variant="outline"
                    onClick={() =>
                      validationResult?.unmatchedOrgs.length
                        ? setStep('mapping')
                        : setStep('preview')
                    }
                    className="gap-2"
                  >
                    <ChevronRight className="w-4 h-4" />
                    بازگشت
                  </Button>
                  <Button
                    onClick={handleConfirm}
                    disabled={isProcessing}
                    className="gap-2"
                  >
                    {isProcessing ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        در حال ورود داده‌ها...
                      </>
                    ) : (
                      <>
                        <Check className="w-4 h-4" />
                        تأیید و ورود
                      </>
                    )}
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* ===== Step 6: Result ===== */}
          {step === 'result' && confirmResult && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                  ورود داده‌ها با موفقیت انجام شد
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-3 gap-4">
                  <div className="p-4 bg-emerald-50 dark:bg-emerald-500/10 rounded-lg text-center">
                    <div className="text-2xl font-bold text-emerald-600">
                      {confirmResult.imported.programs}
                    </div>
                    <div className="text-sm text-muted-foreground mt-1">برنامه ایجاد شد</div>
                  </div>
                  <div className="p-4 bg-sky-50 dark:bg-sky-500/10 rounded-lg text-center">
                    <div className="text-2xl font-bold text-sky-600">
                      {confirmResult.imported.activities}
                    </div>
                    <div className="text-sm text-muted-foreground mt-1">فعالیت ایجاد شد</div>
                  </div>
                  <div className="p-4 bg-violet-50 dark:bg-violet-500/10 rounded-lg text-center">
                    <div className="text-2xl font-bold text-violet-600">
                      {confirmResult.imported.timings}
                    </div>
                    <div className="text-sm text-muted-foreground mt-1">زمان‌بندی ایجاد شد</div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-4">
                  <Button variant="outline" onClick={handleReset} className="gap-2">
                    <Upload className="w-4 h-4" />
                    ورود فایل جدید
                  </Button>
                  <Button
                    onClick={() => {
                      // Navigate to programs view via store
                      useAppStore.getState().setCurrentView('programs')
                    }}
                    className="gap-2"
                  >
                    <FolderOpen className="w-4 h-4" />
                    مشاهده برنامه‌ها
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Export Section - 1 col */}
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Download className="w-5 h-5" />
                خروج گرفتن
              </CardTitle>
              <CardDescription>
                خروج گرفتن داده‌ها در فرمت‌های مختلف
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {/* Programs Export */}
              <div className="space-y-2">
                <h4 className="text-sm font-medium">برنامه‌ها</h4>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1 gap-1"
                    onClick={() => handleExport('programs', 'excel')}
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    Excel
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1 gap-1"
                    onClick={() => handleExport('programs', 'csv')}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    CSV
                  </Button>
                </div>
              </div>

              {/* Activities Export */}
              <div className="space-y-2">
                <h4 className="text-sm font-medium">فعالیت‌ها</h4>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1 gap-1"
                    onClick={() => handleExport('activities', 'excel')}
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    Excel
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1 gap-1"
                    onClick={() => handleExport('activities', 'csv')}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    CSV
                  </Button>
                </div>
              </div>

              {/* Delayed Export */}
              <div className="space-y-2">
                <h4 className="text-sm font-medium">تأخیرها</h4>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1 gap-1"
                    onClick={() => handleExport('delayed', 'excel')}
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    Excel
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1 gap-1"
                    onClick={() => handleExport('delayed', 'csv')}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    CSV
                  </Button>
                </div>
              </div>

              {/* Performance Export */}
              <div className="space-y-2">
                <h4 className="text-sm font-medium">عملکرد</h4>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1 gap-1"
                    onClick={() => handleExport('performance', 'excel')}
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    Excel
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1 gap-1"
                    onClick={() => handleExport('performance', 'csv')}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    CSV
                  </Button>
                </div>
              </div>

              {/* PDF Export (stub) */}
              <div className="pt-2 border-t border-border">
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full gap-2"
                  onClick={() => handleExport('programs', 'pdf')}
                >
                  <FileText className="w-4 h-4" />
                  خروج PDF (به‌زودی)
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Quick Stats */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">آخرین ورودها</CardTitle>
            </CardHeader>
            <CardContent>
              <ImportHistory />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}

// ============================================================================
//  Import History Component
// ============================================================================

function ImportHistory() {
  const { data, isLoading } = useQuery({
    queryKey: ['import-batches'],
    queryFn: () => fetch('/api/import/upload').then(() => null).catch(() => null),
    // Since we don't have a GET endpoint, just show a placeholder
    enabled: false,
  })

  void data
  void isLoading

  return (
    <div className="text-sm text-muted-foreground space-y-2">
      <p className="text-xs">تاریخچه ورود در اینجا نمایش داده خواهد شد</p>
      <div className="flex items-center gap-2 p-2 bg-muted/30 rounded">
        <FileSpreadsheet className="w-4 h-4 text-muted-foreground" />
        <span className="text-xs">هنوز ورودی ثبت نشده است</span>
      </div>
    </div>
  )
}
