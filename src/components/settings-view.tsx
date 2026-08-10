'use client'

import React from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Settings,
  Users,
  ListChecks,
  Info,
  Loader2,
  AlertCircle,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

// ============================================================================
// Types
// ============================================================================
interface StatusItem {
  statusId: number
  statusCode: string
  statusName: string
  entityType: string
  description: string | null
  isActive: boolean
}

// ============================================================================
// Settings View Component
// ============================================================================
export default function SettingsView() {
  // Fetch statuses from the programs API or a dedicated endpoint
  // Since there's no direct /api/statuses endpoint, we can fetch programs
  // and extract unique statuses. Alternatively, we can create a mock.
  // For the settings view, let's try to fetch from a reasonable endpoint.
  const {
    data: statusData,
    isLoading: statusLoading,
    error: statusError,
  } = useQuery({
    queryKey: ['statuses'],
    queryFn: async () => {
      const res = await fetch('/api/programs?limit=1')
      if (!res.ok) throw new Error('خطا')
      // We don't actually have a statuses endpoint, so return empty for now
      // The real implementation would fetch from /api/statuses
      return { statuses: [] as StatusItem[] }
    },
  })

  // For demonstration, provide a static list of known statuses from the schema
  const knownStatuses: StatusItem[] = [
    { statusId: 1, statusCode: 'NOT_STARTED', statusName: 'شروع نشده', entityType: 'PROGRAM', description: 'پروژه هنوز شروع نشده است', isActive: true },
    { statusId: 2, statusCode: 'IN_PROGRESS', statusName: 'در حال اجرا', entityType: 'PROGRAM', description: 'پروژه در حال اجرا است', isActive: true },
    { statusId: 3, statusCode: 'COMPLETED', statusName: 'تکمیل شده', entityType: 'PROGRAM', description: 'پروژه تکمیل شده است', isActive: true },
    { statusId: 4, statusCode: 'DELAYED', statusName: 'تأخیر داشته', entityType: 'PROGRAM', description: 'پروژه تأخیر داشته است', isActive: true },
    { statusId: 5, statusCode: 'ON_HOLD', statusName: 'متوقف', entityType: 'PROGRAM', description: 'پروژه متوقف شده است', isActive: true },
    { statusId: 6, statusCode: 'CANCELLED', statusName: 'لغو شده', entityType: 'PROGRAM', description: 'پروژه لغو شده است', isActive: true },
  ]

  const statuses = statusData?.statuses?.length ? statusData.statuses : knownStatuses

  if (statusLoading) {
    return (
      <div className="flex items-center justify-center h-64 gap-2 text-muted-foreground" dir="rtl">
        <Loader2 className="w-5 h-5 animate-spin" />
        <span>در حال بارگذاری...</span>
      </div>
    )
  }

  return (
    <div className="space-y-6 p-4" dir="rtl">
      {/* تنظیمات عمومی */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Settings className="w-5 h-5 text-primary" />
            تنظیمات عمومی
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* نام سازمان */}
            <div className="space-y-2">
              <Label htmlFor="org-name">نام سازمان</Label>
              <Input
                id="org-name"
                placeholder="نام سازمان را وارد کنید"
                defaultValue="سازمان نمونه"
                className="text-right"
              />
            </div>

            {/* سال مالی */}
            <div className="space-y-2">
              <Label htmlFor="fiscal-year">سال مالی</Label>
              <Select defaultValue="1403">
                <SelectTrigger id="fiscal-year" className="w-full">
                  <SelectValue placeholder="سال مالی را انتخاب کنید" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1403">۱۴۰۳</SelectItem>
                  <SelectItem value="1404">۱۴۰۴</SelectItem>
                  <SelectItem value="1402">۱۴۰۲</SelectItem>
                  <SelectItem value="1401">۱۴۰۱</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* زبان پیش‌فرض */}
            <div className="space-y-2">
              <Label htmlFor="default-lang">زبان پیش‌فرض</Label>
              <Select defaultValue="fa">
                <SelectTrigger id="default-lang" className="w-full">
                  <SelectValue placeholder="زبان پیش‌فرض را انتخاب کنید" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="fa">فارسی</SelectItem>
                  <SelectItem value="en">انگلیسی</SelectItem>
                  <SelectItem value="ar">عربی</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      <Separator />

      {/* مدیریت کاربران */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="w-5 h-5 text-primary" />
            مدیریت کاربران
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
            <Users className="w-12 h-12 mb-3 opacity-30" />
            <p className="text-sm">مدیریت کاربران به زودی فعال خواهد شد</p>
            <p className="text-xs mt-1">امکان افزودن، ویرایش و حذف کاربران</p>
          </div>
        </CardContent>
      </Card>

      <Separator />

      {/* مدیریت وضعیت‌ها */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <ListChecks className="w-5 h-5 text-primary" />
            مدیریت وضعیت‌ها
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {statuses.map((status) => (
              <div
                key={status.statusId}
                className="flex items-center justify-between border border-border rounded-lg px-4 py-3"
              >
                <div className="flex items-center gap-3">
                  <Badge
                    variant={
                      status.statusCode === 'COMPLETED'
                        ? 'default'
                        : status.statusCode === 'DELAYED'
                          ? 'destructive'
                          : status.statusCode === 'IN_PROGRESS'
                            ? 'secondary'
                            : 'outline'
                    }
                  >
                    {status.statusName}
                  </Badge>
                  <span className="text-xs text-muted-foreground font-mono">
                    {status.statusCode}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="text-[10px]">
                    {status.entityType === 'PROGRAM' ? 'برنامه' : status.entityType === 'ACTIVITY' ? 'فعالیت' : status.entityType}
                  </Badge>
                  {status.isActive ? (
                    <Badge variant="secondary" className="text-[10px] bg-emerald-500/10 text-emerald-600">
                      فعال
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="text-[10px]">
                      غیرفعال
                    </Badge>
                  )}
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Separator />

      {/* درباره سامانه */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Info className="w-5 h-5 text-primary" />
            درباره سامانه
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="text-muted-foreground">نام سامانه</div>
              <div className="font-medium">سامانه مدیریت پروژه سازمانی</div>

              <div className="text-muted-foreground">نسخه</div>
              <div className="font-medium font-mono">1.0.0</div>

              <div className="text-muted-foreground">چارچوب</div>
              <div className="font-medium">Next.js 16</div>

              <div className="text-muted-foreground">پایگاه داده</div>
              <div className="font-medium">SQLite (Prisma)</div>

              <div className="text-muted-foreground">آخرین بروزرسانی</div>
              <div className="font-medium">
                {new Date().toLocaleDateString('fa-IR')}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
