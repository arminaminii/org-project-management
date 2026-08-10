'use client'

import React, { useState, useCallback } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import {
  Info, AlertTriangle, AlertCircle, CheckCircle2,
  Bell, BellOff, Trash2, CheckCheck, RefreshCw,
} from 'lucide-react'

// ============================================================================
// Types
// ============================================================================
interface Notification {
  notificationId: number
  title: string
  message: string
  type: string  // INFO / WARNING / ERROR / SUCCESS
  isRead: boolean
  entityType: string | null
  entityId: number | null
  createdAt: string
}

interface NotificationsData {
  notifications: Notification[]
  unreadCount: number
  total: number
}

// ============================================================================
// Persian Time Ago formatter
// ============================================================================
function formatTimeAgo(dateStr: string): string {
  const d = new Date(dateStr)
  const now = new Date()
  const diffMs = now.getTime() - d.getTime()
  const diffSeconds = Math.floor(diffMs / 1000)
  const diffMinutes = Math.floor(diffSeconds / 60)
  const diffHours = Math.floor(diffMinutes / 60)
  const diffDays = Math.floor(diffHours / 24)
  const diffWeeks = Math.floor(diffDays / 7)
  const diffMonths = Math.floor(diffDays / 30)

  const toPersianDigits = (n: number): string => {
    const persianDigits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹']
    return n.toString().replace(/\d/g, (d) => persianDigits[parseInt(d)])
  }

  if (diffSeconds < 60) return `${toPersianDigits(Math.max(1, diffSeconds))} ثانیه پیش`
  if (diffMinutes < 60) return `${toPersianDigits(diffMinutes)} دقیقه پیش`
  if (diffHours < 24) return `${toPersianDigits(diffHours)} ساعت پیش`
  if (diffDays < 7) return `${toPersianDigits(diffDays)} روز پیش`
  if (diffWeeks < 4) return `${toPersianDigits(diffWeeks)} هفته پیش`
  return `${toPersianDigits(diffMonths)} ماه پیش`
}

// ============================================================================
// Notification type icon and color
// ============================================================================
function getNotificationIcon(type: string) {
  switch (type.toUpperCase()) {
    case 'INFO':
      return <Info className="w-4 h-4 text-sky-500" />
    case 'WARNING':
      return <AlertTriangle className="w-4 h-4 text-amber-500" />
    case 'ERROR':
      return <AlertCircle className="w-4 h-4 text-red-500" />
    case 'SUCCESS':
      return <CheckCircle2 className="w-4 h-4 text-emerald-500" />
    default:
      return <Info className="w-4 h-4 text-sky-500" />
  }
}

function getNotificationBg(type: string): string {
  switch (type.toUpperCase()) {
    case 'INFO':
      return 'bg-sky-50/50'
    case 'WARNING':
      return 'bg-amber-50/50'
    case 'ERROR':
      return 'bg-red-50/50'
    case 'SUCCESS':
      return 'bg-emerald-50/50'
    default:
      return 'bg-sky-50/50'
  }
}

// ============================================================================
// Notification Panel Component
// ============================================================================
export default function NotificationPanel() {
  const queryClient = useQueryClient()
  const [isScanning, setIsScanning] = useState(false)

  // ---- Fetch Notifications ----
  const { data: notifData, isLoading, error } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => fetch('/api/notifications').then(r => {
      if (!r.ok) throw new Error('خطا در بارگذاری اعلان‌ها')
      return r.json()
    }),
    refetchInterval: 30000, // Refresh every 30 seconds
  })

  const data = notifData as NotificationsData | undefined
  const notifications = data?.notifications ?? []
  const unreadCount = data?.unreadCount ?? 0

  // ---- Mark as Read Mutation ----
  const markReadMutation = useMutation({
    mutationFn: async (notificationId: number) => {
      const res = await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notificationId }),
      })
      if (!res.ok) throw new Error('خطا در علامت‌گذاری')
      return res.json()
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] })
    },
  })

  // ---- Mark All Read Mutation ----
  const markAllReadMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ markAllRead: true }),
      })
      if (!res.ok) throw new Error('خطا در علامت‌گذاری')
      return res.json()
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] })
    },
  })

  // ---- Delete Notification Mutation ----
  const deleteMutation = useMutation({
    mutationFn: async (notificationId: number) => {
      const res = await fetch('/api/notifications', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notificationId }),
      })
      if (!res.ok) throw new Error('خطا در حذف اعلان')
      return res.json()
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] })
    },
  })

  // ---- Clear Read Notifications Mutation ----
  const clearReadMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch('/api/notifications', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clearRead: true }),
      })
      if (!res.ok) throw new Error('خطا در حذف اعلان‌ها')
      return res.json()
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] })
    },
  })

  // ---- Scan for New Notifications ----
  const handleScan = useCallback(async () => {
    setIsScanning(true)
    try {
      await fetch('/api/notifications?scan=true')
      queryClient.invalidateQueries({ queryKey: ['notifications'] })
    } finally {
      setIsScanning(false)
    }
  }, [queryClient])

  return (
    <Card className="w-full" dir="rtl">
      {/* Header */}
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-base">
            <Bell className="w-5 h-5 text-primary" />
            اعلان‌ها
            {unreadCount > 0 && (
              <Badge variant="destructive" className="text-[10px] h-5 px-1.5">
                {unreadCount}
              </Badge>
            )}
          </CardTitle>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={handleScan}
              disabled={isScanning}
              title="بررسی اعلان‌های جدید"
            >
              <RefreshCw className={`w-4 h-4 ${isScanning ? 'animate-spin' : ''}`} />
            </Button>
            {unreadCount > 0 && (
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => markAllReadMutation.mutate()}
                disabled={markAllReadMutation.isPending}
                title="خواندن همه"
              >
                <CheckCheck className="w-4 h-4" />
              </Button>
            )}
            {data && data.total > unreadCount && (
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => clearReadMutation.mutate()}
                disabled={clearReadMutation.isPending}
                title="حذف خوانده‌شده‌ها"
              >
                <Trash2 className="w-4 h-4" />
              </Button>
            )}
          </div>
        </div>
      </CardHeader>

      <Separator />

      {/* Body */}
      <CardContent className="p-0">
        {isLoading ? (
          <div className="flex items-center justify-center py-12 text-muted-foreground">
            <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin ml-2" />
            در حال بارگذاری...
          </div>
        ) : error ? (
          <div className="flex items-center justify-center py-12 text-red-500 text-sm">
            خطا در بارگذاری اعلان‌ها
          </div>
        ) : notifications.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
            <BellOff className="w-10 h-10 mb-2 opacity-30" />
            <span className="text-sm">اعلانی وجود ندارد</span>
          </div>
        ) : (
          <ScrollArea className="max-h-[400px]">
            <div className="divide-y divide-border">
              {notifications.map((notification) => (
                <div
                  key={notification.notificationId}
                  className={`flex items-start gap-3 p-3 transition-colors hover:bg-accent/50 ${
                    !notification.isRead ? 'bg-muted/30' : ''
                  } ${getNotificationBg(notification.type)}`}
                >
                  {/* Unread indicator */}
                  <div className="flex flex-col items-center gap-1 pt-0.5">
                    {!notification.isRead && (
                      <div className="w-2 h-2 rounded-full bg-primary shrink-0" />
                    )}
                    {getNotificationIcon(notification.type)}
                  </div>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <span className={`text-sm ${!notification.isRead ? 'font-medium' : 'text-muted-foreground'}`}>
                        {notification.title}
                      </span>
                      <span className="text-[10px] text-muted-foreground shrink-0 tabular-nums">
                        {formatTimeAgo(notification.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                      {notification.message}
                    </p>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-0.5 shrink-0">
                    {!notification.isRead && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6"
                        onClick={() => markReadMutation.mutate(notification.notificationId)}
                        disabled={markReadMutation.isPending}
                        title="خواندن"
                      >
                        <CheckCheck className="w-3 h-3" />
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6"
                      onClick={() => deleteMutation.mutate(notification.notificationId)}
                      disabled={deleteMutation.isPending}
                      title="حذف"
                    >
                      <Trash2 className="w-3 h-3" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </ScrollArea>
        )}
      </CardContent>
    </Card>
  )
}
