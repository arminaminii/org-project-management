import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { scanForNotifications } from '@/lib/notifications'

export async function GET(request: NextRequest) {
  try {
    // Hardcoded userId = 1 for now
    const userId = 1
    const { searchParams } = new URL(request.url)
    const scan = searchParams.get('scan')

    // If scan=true, auto-generate notifications first
    if (scan === 'true') {
      await scanForNotifications()
    }

    const notifications = await db.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    })

    const unreadCount = notifications.filter((n) => !n.isRead).length

    return NextResponse.json({
      notifications: notifications.map((n) => ({
        notificationId: n.notificationId,
        title: n.title,
        message: n.message,
        type: n.type,
        isRead: n.isRead,
        entityType: n.entityType,
        entityId: n.entityId,
        createdAt: n.createdAt.toISOString(),
      })),
      unreadCount,
      total: notifications.length,
    })
  } catch (error) {
    console.error('Notifications API error:', error)
    return NextResponse.json(
      { error: 'Failed to fetch notifications' },
      { status: 500 }
    )
  }
}

// PATCH: Mark notifications as read
export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json()
    const { notificationId, markAllRead } = body as {
      notificationId?: number
      markAllRead?: boolean
    }
    const userId = 1

    if (markAllRead) {
      // Mark all notifications as read for this user
      await db.notification.updateMany({
        where: { userId, isRead: false },
        data: { isRead: true },
      })
      return NextResponse.json({ success: true, message: 'همه اعلان‌ها خوانده شد' })
    }

    if (notificationId) {
      // Mark a specific notification as read
      await db.notification.update({
        where: { notificationId },
        data: { isRead: true },
      })
      return NextResponse.json({ success: true, message: 'اعلان خوانده شد' })
    }

    return NextResponse.json(
      { error: 'Either notificationId or markAllRead must be provided' },
      { status: 400 }
    )
  } catch (error) {
    console.error('Notifications PATCH error:', error)
    return NextResponse.json(
      { error: 'Failed to update notification' },
      { status: 500 }
    )
  }
}

// DELETE: Clear notifications
export async function DELETE(request: NextRequest) {
  try {
    const body = await request.json()
    const { notificationId, clearAll, clearRead } = body as {
      notificationId?: number
      clearAll?: boolean
      clearRead?: boolean
    }
    const userId = 1

    if (clearAll) {
      // Delete all notifications for this user
      await db.notification.deleteMany({
        where: { userId },
      })
      return NextResponse.json({ success: true, message: 'همه اعلان‌ها حذف شد' })
    }

    if (clearRead) {
      // Delete only read notifications
      await db.notification.deleteMany({
        where: { userId, isRead: true },
      })
      return NextResponse.json({ success: true, message: 'اعلان‌های خوانده‌شده حذف شد' })
    }

    if (notificationId) {
      // Delete a specific notification
      await db.notification.delete({
        where: { notificationId },
      })
      return NextResponse.json({ success: true, message: 'اعلان حذف شد' })
    }

    return NextResponse.json(
      { error: 'Either notificationId, clearAll, or clearRead must be provided' },
      { status: 400 }
    )
  } catch (error) {
    console.error('Notifications DELETE error:', error)
    return NextResponse.json(
      { error: 'Failed to delete notification' },
      { status: 500 }
    )
  }
}
