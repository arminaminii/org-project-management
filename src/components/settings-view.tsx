'use client'

import React, { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Settings,
  Users,
  ListChecks,
  Info,
  Loader2,
  AlertCircle,
  Plus,
  Pencil,
  Trash2,
  Shield,
  Building2,
  Search,
  Power,
  PowerOff,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogTrigger,
} from '@/components/ui/dialog'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'
import { roleLabels, roleColors, assignableRoles, type Role } from '@/lib/rbac'
import { useAuthStore } from '@/lib/auth-store'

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

interface UserItem {
  userId: number
  username: string
  fullName: string | null
  email: string | null
  role: string
  organizationId: number | null
  organization: {
    organizationId: number
    organizationName: string
    organizationCode: string
  } | null
  isActive: boolean
  createdAt: string
  updatedAt: string | null
}

interface OrgItem {
  organizationId: number
  organizationName: string
  organizationCode: string
  organizationType: string
}

// ============================================================================
// Known statuses
// ============================================================================
const knownStatuses: StatusItem[] = [
  { statusId: 1, statusCode: 'NOT_STARTED_PROG', statusName: 'شروع نشده', entityType: 'PROGRAM', description: 'پروژه هنوز شروع نشده است', isActive: true },
  { statusId: 2, statusCode: 'IN_PROGRESS_PROG', statusName: 'در حال اجرا', entityType: 'PROGRAM', description: 'پروژه در حال اجرا است', isActive: true },
  { statusId: 3, statusCode: 'COMPLETED_PROG', statusName: 'تکمیل شده', entityType: 'PROGRAM', description: 'پروژه تکمیل شده است', isActive: true },
  { statusId: 4, statusCode: 'DELAYED_PROG', statusName: 'تأخیر داشته', entityType: 'PROGRAM', description: 'پروژه تأخیر داشته است', isActive: true },
  { statusId: 5, statusCode: 'ON_HOLD_PROG', statusName: 'متوقف', entityType: 'PROGRAM', description: 'پروژه متوقف شده است', isActive: true },
  { statusId: 6, statusCode: 'CANCELLED_PROG', statusName: 'لغو شده', entityType: 'PROGRAM', description: 'پروژه لغو شده است', isActive: true },
]

// ============================================================================
// User Dialog (Create/Edit)
// ============================================================================
function UserDialog({
  user,
  organizations,
  onClose,
}: {
  user: UserItem | null
  organizations: OrgItem[]
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const { user: currentUser } = useAuthStore()
  const isEdit = !!user

  const [form, setForm] = useState({
    username: user?.username ?? '',
    fullName: user?.fullName ?? '',
    email: user?.email ?? '',
    role: user?.role ?? 'VIEWER',
    organizationId: user?.organizationId?.toString() ?? '',
    isActive: user?.isActive ?? true,
  })

  // Get assignable roles based on current user's role
  const availableRoles = assignableRoles((currentUser?.role as Role) ?? 'VIEWER')

  const saveMutation = useMutation({
    mutationFn: async () => {
      const body = {
        ...form,
        organizationId: form.organizationId ? parseInt(form.organizationId, 10) : null,
        _role: currentUser?.role,
        _userId: currentUser?.userId,
      }

      if (isEdit) {
        const res = await fetch(`/api/users/${user!.userId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        })
        if (!res.ok) {
          const data = await res.json()
          throw new Error(data.error || 'خطا در ویرایش کاربر')
        }
        return res.json()
      } else {
        const res = await fetch('/api/users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        })
        if (!res.ok) {
          const data = await res.json()
          throw new Error(data.error || 'خطا در ایجاد کاربر')
        }
        return res.json()
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] })
      onClose()
    },
  })

  return (
    <div className="space-y-4 p-2" dir="rtl">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Username */}
        <div className="space-y-2">
          <Label>نام کاربری</Label>
          <Input
            value={form.username}
            onChange={(e) => setForm({ ...form, username: e.target.value })}
            placeholder="نام کاربری"
          />
        </div>

        {/* Full Name */}
        <div className="space-y-2">
          <Label>نام کامل</Label>
          <Input
            value={form.fullName}
            onChange={(e) => setForm({ ...form, fullName: e.target.value })}
            placeholder="نام و نام خانوادگی"
          />
        </div>

        {/* Email */}
        <div className="space-y-2">
          <Label>ایمیل</Label>
          <Input
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            placeholder="email@example.com"
            dir="ltr"
          />
        </div>

        {/* Role */}
        <div className="space-y-2">
          <Label>نقش</Label>
          <Select
            value={form.role}
            onValueChange={(v) => setForm({ ...form, role: v })}
          >
            <SelectTrigger>
              <SelectValue placeholder="انتخاب نقش" />
            </SelectTrigger>
            <SelectContent>
              {availableRoles.map((role) => (
                <SelectItem key={role} value={role}>
                  {roleLabels[role]}
                </SelectItem>
              ))}
              {/* Include current role if editing */}
              {isEdit && !availableRoles.includes(user!.role as Role) && (
                <SelectItem value={user!.role}>
                  {roleLabels[user!.role as Role] ?? user!.role} (فعلی)
                </SelectItem>
              )}
            </SelectContent>
          </Select>
        </div>

        {/* Organization */}
        <div className="space-y-2 md:col-span-2">
          <Label>سازمان</Label>
          <Select
            value={form.organizationId}
            onValueChange={(v) => setForm({ ...form, organizationId: v })}
          >
            <SelectTrigger>
              <SelectValue placeholder="انتخاب سازمان" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">بدون سازمان</SelectItem>
              {organizations.map((org) => (
                <SelectItem key={org.organizationId} value={org.organizationId.toString()}>
                  {org.organizationName} ({org.organizationCode})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Active Status */}
        {isEdit && (
          <div className="flex items-center gap-3 md:col-span-2">
            <Label>وضعیت فعال</Label>
            <Button
              variant={form.isActive ? 'default' : 'outline'}
              size="sm"
              onClick={() => setForm({ ...form, isActive: !form.isActive })}
              className="gap-1.5"
            >
              {form.isActive ? (
                <><Power className="w-3.5 h-3.5" /> فعال</>
              ) : (
                <><PowerOff className="w-3.5 h-3.5" /> غیرفعال</>
              )}
            </Button>
          </div>
        )}
      </div>

      {/* Error */}
      {saveMutation.isError && (
        <p className="text-sm text-destructive">{(saveMutation.error as Error)?.message}</p>
      )}

      {/* Actions */}
      <div className="flex items-center justify-end gap-2">
        <Button variant="outline" onClick={onClose}>
          انصراف
        </Button>
        <Button
          onClick={() => saveMutation.mutate()}
          disabled={saveMutation.isPending || !form.username}
          className="gap-1.5"
        >
          {saveMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
          {isEdit ? 'بروزرسانی' : 'ایجاد'}
        </Button>
      </div>
    </div>
  )
}

// ============================================================================
// Settings View Component
// ============================================================================
export default function SettingsView() {
  const { user: currentUser } = useAuthStore()
  const queryClient = useQueryClient()
  const [userSearch, setUserSearch] = useState('')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingUser, setEditingUser] = useState<UserItem | null>(null)

  // ---- Fetch Users ----
  const { data: usersData, isLoading: usersLoading } = useQuery({
    queryKey: ['users', userSearch],
    queryFn: () => {
      const params = new URLSearchParams()
      if (userSearch) params.set('search', userSearch)
      params.set('limit', '50')
      params.set('_role', currentUser?.role ?? 'VIEWER')
      return fetch(`/api/users?${params.toString()}`).then(r => {
        if (!r.ok) return { items: [], pagination: { page: 1, limit: 50, total: 0, totalPages: 0 } }
        return r.json()
      })
    },
  })

  const users: UserItem[] = usersData?.items ?? []

  // ---- Fetch Organizations ----
  const { data: orgsData } = useQuery({
    queryKey: ['orgs-for-select'],
    queryFn: () => fetch('/api/organization?limit=200').then(r => {
      if (!r.ok) return { items: [] }
      return r.json()
    }),
  })

  const organizations: OrgItem[] = orgsData?.items ?? []

  // ---- Toggle user active status ----
  const toggleActiveMutation = useMutation({
    mutationFn: async ({ userId, isActive }: { userId: number; isActive: boolean }) => {
      const res = await fetch(`/api/users/${userId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          isActive,
          _role: currentUser?.role,
          _userId: currentUser?.userId,
        }),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || 'خطا')
      }
      return res.json()
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] })
    },
  })

  // ---- Delete user ----
  const deleteMutation = useMutation({
    mutationFn: async (userId: number) => {
      const res = await fetch(`/api/users/${userId}?role=${currentUser?.role}&userId=${currentUser?.userId}`, {
        method: 'DELETE',
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || 'خطا')
      }
      return res.json()
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] })
    },
  })

  const handleEditUser = (user: UserItem) => {
    setEditingUser(user)
    setDialogOpen(true)
  }

  const handleCreateUser = () => {
    setEditingUser(null)
    setDialogOpen(true)
  }

  const handleCloseDialog = () => {
    setDialogOpen(false)
    setEditingUser(null)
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
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-base">
              <Users className="w-5 h-5 text-primary" />
              مدیریت کاربران
            </CardTitle>
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
              <DialogTrigger asChild>
                <Button size="sm" className="gap-1.5" onClick={handleCreateUser}>
                  <Plus className="w-4 h-4" />
                  کاربر جدید
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-lg">
                <DialogHeader>
                  <DialogTitle>{editingUser ? 'ویرایش کاربر' : 'ایجاد کاربر جدید'}</DialogTitle>
                </DialogHeader>
                <UserDialog
                  user={editingUser}
                  organizations={organizations}
                  onClose={handleCloseDialog}
                />
              </DialogContent>
            </Dialog>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Search */}
          <div className="relative max-w-sm">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
            <Input
              placeholder="جستجوی کاربر..."
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              className="pr-9"
            />
          </div>

          {/* Users Table */}
          {usersLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : users.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
              <Users className="w-10 h-10 mb-3 opacity-30" />
              <p className="text-sm">کاربری یافت نشد</p>
            </div>
          ) : (
            <div className="rounded-lg border border-border overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>نام کاربری</TableHead>
                    <TableHead>نام کامل</TableHead>
                    <TableHead>نقش</TableHead>
                    <TableHead>سازمان</TableHead>
                    <TableHead>وضعیت</TableHead>
                    <TableHead className="w-[80px]">عملیات</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users.map((u) => (
                    <TableRow key={u.userId}>
                      <TableCell className="font-mono text-sm">{u.username}</TableCell>
                      <TableCell className="text-sm">{u.fullName || '—'}</TableCell>
                      <TableCell>
                        <Badge className={`text-[10px] ${roleColors[u.role as Role] ?? 'bg-gray-400 text-white'}`}>
                          {roleLabels[u.role as Role] ?? u.role}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs">
                        {u.organization?.organizationName ?? '—'}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={u.isActive ? 'default' : 'outline'}
                          className={`text-[10px] ${u.isActive ? 'bg-emerald-500/10 text-emerald-600' : ''}`}
                        >
                          {u.isActive ? 'فعال' : 'غیرفعال'}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-7 w-7">
                              <Shield className="w-3.5 h-3.5" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => handleEditUser(u)} className="cursor-pointer gap-2">
                              <Pencil className="w-3.5 h-3.5" />
                              ویرایش
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => toggleActiveMutation.mutate({ userId: u.userId, isActive: !u.isActive })}
                              className="cursor-pointer gap-2"
                            >
                              {u.isActive ? (
                                <><PowerOff className="w-3.5 h-3.5" /> غیرفعال‌سازی</>
                              ) : (
                                <><Power className="w-3.5 h-3.5" /> فعال‌سازی</>
                              )}
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => deleteMutation.mutate(u.userId)}
                              className="cursor-pointer gap-2 text-destructive focus:text-destructive"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              حذف
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          {/* Count */}
          {users.length > 0 && (
            <p className="text-xs text-muted-foreground">
              {users.length} کاربر
            </p>
          )}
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
            {knownStatuses.map((status) => (
              <div
                key={status.statusId}
                className="flex items-center justify-between border border-border rounded-lg px-4 py-3"
              >
                <div className="flex items-center gap-3">
                  <Badge
                    variant={
                      status.statusCode === 'COMPLETED_PROG'
                        ? 'default'
                        : status.statusCode === 'DELAYED_PROG'
                          ? 'destructive'
                          : status.statusCode === 'IN_PROGRESS_PROG'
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
              <div className="font-medium font-mono">1.1.0</div>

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
