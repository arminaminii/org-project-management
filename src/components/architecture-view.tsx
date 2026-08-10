'use client'

import React from 'react'
import {
  dbFindings, getDbAnalysisSummary, prismaModels, apiEndpoints,
  rbacRoles, developmentPhases, techStack,
  type DbFinding, type FindingSeverity
} from '@/lib/db-analysis'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow
} from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import {
  Accordion, AccordionContent, AccordionItem, AccordionTrigger
} from '@/components/ui/accordion'
import {
  Server, Database, Monitor, Shield, ArrowRight, CheckCircle2,
  AlertTriangle, XCircle, Box, GitBranch, Users, Layers,
  FileCode, Globe, Cpu, HardDrive, Zap
} from 'lucide-react'

// ============================================================================
//  Severity Badge
// ============================================================================
function SeverityBadge({ severity }: { severity: FindingSeverity }) {
  switch (severity) {
    case 'ok':
      return <Badge variant="default" className="bg-emerald-500/15 text-emerald-700 border-emerald-200 hover:bg-emerald-500/20"><CheckCircle2 className="w-3 h-3 ml-1" /> قابل قبول</Badge>
    case 'warning':
      return <Badge variant="secondary" className="bg-amber-500/15 text-amber-700 border-amber-200 hover:bg-amber-500/20"><AlertTriangle className="w-3 h-3 ml-1" /> نیاز به بهبود</Badge>
    case 'critical':
      return <Badge variant="destructive" className="bg-red-500/15 text-red-700 border-red-200 hover:bg-red-500/20"><XCircle className="w-3 h-3 ml-1" /> حیاتی</Badge>
  }
}

// ============================================================================
//  Category Badge
// ============================================================================
function CategoryBadge({ category }: { category: string }) {
  switch (category) {
    case 'schema-gap':
      return <Badge variant="outline" className="text-sky-600 border-sky-200">شکاف اسکیما</Badge>
    case 'sqlite-vs-pg':
      return <Badge variant="outline" className="text-violet-600 border-violet-200">SQLite vs PostgreSQL</Badge>
    case 'data-model':
      return <Badge variant="outline" className="text-amber-600 border-amber-200">کاملیت داده</Badge>
    default:
      return <Badge variant="outline">{category}</Badge>
  }
}

// ============================================================================
//  Phase Status Badge
// ============================================================================
function PhaseStatusBadge({ status }: { status: string }) {
  switch (status) {
    case 'done':
      return <Badge className="bg-emerald-500/15 text-emerald-700 border-emerald-200">تکمیل شده</Badge>
    case 'in-progress':
      return <Badge className="bg-sky-500/15 text-sky-700 border-sky-200">در حال انجام</Badge>
    case 'planned':
      return <Badge variant="outline" className="text-muted-foreground">برنامه‌ریزی شده</Badge>
    default:
      return <Badge variant="outline">{status}</Badge>
  }
}

// ============================================================================
//  Architecture Diagram Section
// ============================================================================
function ArchitectureDiagram() {
  const boxes = [
    {
      icon: Monitor,
      title: 'فرانت‌اند',
      lines: ['Next.js 16', 'React 19', 'shadcn/ui', 'Tailwind CSS 4'],
      color: 'border-sky-300 bg-sky-50 dark:bg-sky-950/30',
      iconColor: 'text-sky-600',
    },
    {
      icon: Server,
      title: 'مسیرهای API',
      lines: ['REST + Auth', 'RBAC + Validation', 'Audit Logging', 'Zod Schemas'],
      color: 'border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30',
      iconColor: 'text-emerald-600',
    },
    {
      icon: Database,
      title: 'دیتابیس',
      lines: ['Prisma ORM', 'SQLite (dev)', 'PostgreSQL (prod)', '22 مدل'],
      color: 'border-violet-300 bg-violet-50 dark:bg-violet-950/30',
      iconColor: 'text-violet-600',
    },
  ]

  return (
    <div className="space-y-6">
      <div className="text-center mb-8">
        <h3 className="text-xl font-bold mb-2">معماری سه‌لایه‌ای سیستم</h3>
        <p className="text-sm text-muted-foreground">فرانت‌اند ← API ← دیتابیس — با احراز هویت و کنترل دسترسی در هر لایه</p>
      </div>

      {/* Main Architecture Boxes */}
      <div className="flex flex-col md:flex-row items-center justify-center gap-4 md:gap-6">
        {boxes.map((box, i) => (
          <React.Fragment key={box.title}>
            <div className={`w-full md:w-64 rounded-xl border-2 p-5 ${box.color} transition-transform hover:scale-105`}>
              <div className="flex items-center gap-3 mb-3">
                <box.icon className={`w-6 h-6 ${box.iconColor}`} />
                <h4 className="font-bold text-base">{box.title}</h4>
              </div>
              <div className="space-y-1">
                {box.lines.map(line => (
                  <div key={line} className="text-sm text-muted-foreground flex items-center gap-2">
                    <div className={`w-1.5 h-1.5 rounded-full ${box.iconColor.replace('text-', 'bg-')}`} />
                    {line}
                  </div>
                ))}
              </div>
            </div>
            {i < boxes.length - 1 && (
              <div className="hidden md:flex items-center">
                <ArrowRight className="w-6 h-6 text-muted-foreground" />
              </div>
            )}
            {i < boxes.length - 1 && (
              <div className="md:hidden flex items-center">
                <ArrowRight className="w-6 h-6 text-muted-foreground rotate-90" />
              </div>
            )}
          </React.Fragment>
        ))}
      </div>

      {/* Supporting Services */}
      <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-lg border border-amber-200 bg-amber-50/50 dark:bg-amber-950/20 p-4 text-center">
          <Shield className="w-5 h-5 text-amber-600 mx-auto mb-2" />
          <div className="font-medium text-sm">احراز هویت</div>
          <div className="text-xs text-muted-foreground">NextAuth.js v4 — JWT + Session</div>
        </div>
        <div className="rounded-lg border border-rose-200 bg-rose-50/50 dark:bg-rose-950/20 p-4 text-center">
          <Zap className="w-5 h-5 text-rose-600 mx-auto mb-2" />
          <div className="font-medium text-sm">کش و عملکرد</div>
          <div className="text-xs text-muted-foreground">TanStack Query — حافظه محلی</div>
        </div>
        <div className="rounded-lg border border-teal-200 bg-teal-50/50 dark:bg-teal-950/20 p-4 text-center">
          <Globe className="w-5 h-5 text-teal-600 mx-auto mb-2" />
          <div className="font-medium text-sm">تقویم جلالی</div>
          <div className="text-xs text-muted-foreground">date-fns-jalali — RTL + شمسی</div>
        </div>
      </div>
    </div>
  )
}

// ============================================================================
//  Technology Stack Table
// ============================================================================
function TechStackSection() {
  const categories = [...new Set(techStack.map(t => t.category))]

  return (
    <div className="space-y-6">
      <div className="text-center mb-4">
        <h3 className="text-xl font-bold mb-2">پشته فناوری</h3>
        <p className="text-sm text-muted-foreground">فناوری‌های مورد استفاده در هر لایه سیستم</p>
      </div>

      {categories.map(cat => (
        <Card key={cat}>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">{cat}</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-40">فناوری</TableHead>
                  <TableHead>هدف و کاربرد</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {techStack.filter(t => t.category === cat).map(t => (
                  <TableRow key={t.technology}>
                    <TableCell className="font-medium font-mono text-sm">{t.technology}</TableCell>
                    <TableCell className="text-sm">{t.purposeFa}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}

// ============================================================================
//  Data Model Section
// ============================================================================
function DataModelSection() {
  const layers = [
    { key: 'reference', label: 'لایه مرجع / دیکشنری', color: 'bg-sky-500/10 text-sky-700 border-sky-200' },
    { key: 'organization', label: 'لایه سازمانی', color: 'bg-violet-500/10 text-violet-700 border-violet-200' },
    { key: 'users', label: 'لایه کاربران', color: 'bg-amber-500/10 text-amber-700 border-amber-200' },
    { key: 'raw-import', label: 'لایه واردکردن خام', color: 'bg-rose-500/10 text-rose-700 border-rose-200' },
    { key: 'master', label: 'لایه اصلی / مستر', color: 'bg-emerald-500/10 text-emerald-700 border-emerald-200' },
    { key: 'transactional', label: 'لایه تراکنشی', color: 'bg-teal-500/10 text-teal-700 border-teal-200' },
  ] as const

  return (
    <div className="space-y-6">
      <div className="text-center mb-4">
        <h3 className="text-xl font-bold mb-2">مدل داده — ۲۲ مدل Prisma</h3>
        <p className="text-sm text-muted-foreground">ساختار داده در ۶ لایه منطقی با رابطه‌های بین آن‌ها</p>
      </div>

      {layers.map(layer => {
        const models = prismaModels.filter(m => m.layer === layer.key)
        if (models.length === 0) return null
        return (
          <Card key={layer.key}>
            <CardHeader className="pb-3">
              <div className="flex items-center gap-3">
                <Badge className={layer.color}>{models.length} مدل</Badge>
                <CardTitle className="text-base">{layer.label}</CardTitle>
              </div>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10">#</TableHead>
                    <TableHead className="w-44">مدل (انگلیسی)</TableHead>
                    <TableHead className="w-36">نام فارسی</TableHead>
                    <TableHead className="w-16 text-center">فیلدها</TableHead>
                    <TableHead>رابطه‌ها</TableHead>
                    <TableHead>توضیحات</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {models.map((m, i) => (
                    <TableRow key={m.name}>
                      <TableCell className="text-muted-foreground text-xs">{i + 1}</TableCell>
                      <TableCell className="font-mono text-sm font-medium">{m.name}</TableCell>
                      <TableCell className="text-sm">{m.nameFa}</TableCell>
                      <TableCell className="text-center text-sm tabular-nums">{m.fields}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        <div className="flex flex-wrap gap-1">
                          {m.relations.map(r => (
                            <Badge key={r} variant="outline" className="text-[10px] h-5 px-1.5">{r}</Badge>
                          ))}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">{m.descriptionFa}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )
      })}

      {/* Relationship Diagram Summary */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <GitBranch className="w-5 h-5 text-primary" />
            خلاصه رابطه‌های کلیدی
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            {[
              'Organization → Organization (والد/فرزند — درخت خودارجاعی)',
              'Program → Organization (مالک واحد)',
              'Program → Program (برنامه والد/فرزندی)',
              'Activity → Activity (فعالیت والد/فرزندی)',
              'Activity → Program (وابستگی برنامه)',
              'ActivityTiming → Activity, FiscalYear',
              'ActivityDependency → Activity × 2 (پیش‌نیاز/بعدی)',
              'ProgramUnit → Program, Organization',
              'ActivityUnit → Activity, Organization',
              'ProgressHistory → Activity? , Program? (چندریختی)',
              'User → Organization? (وابستگی اختیاری)',
              'ImportBatch → RawProgramHeader, RawActivityRow',
            ].map((rel, i) => (
              <div key={i} className="flex items-start gap-2 p-2 rounded-md bg-muted/50">
                <ArrowRight className="w-3 h-3 mt-1 text-muted-foreground shrink-0" />
                <span className="text-xs">{rel}</span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

// ============================================================================
//  API Endpoints Section
// ============================================================================
function ApiEndpointsSection() {
  const methodColors: Record<string, string> = {
    GET: 'bg-emerald-500/15 text-emerald-700 border-emerald-200',
    POST: 'bg-sky-500/15 text-sky-700 border-sky-200',
    PUT: 'bg-amber-500/15 text-amber-700 border-amber-200',
    DELETE: 'bg-red-500/15 text-red-700 border-red-200',
  }

  return (
    <div className="space-y-6">
      <div className="text-center mb-4">
        <h3 className="text-xl font-bold mb-2">نقاط پایانی API — {apiEndpoints.length} مسیر</h3>
        <p className="text-sm text-muted-foreground">تمام مسیرهای REST با سطح دسترسی</p>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-20 text-center">متد</TableHead>
                <TableHead className="w-64">مسیر</TableHead>
                <TableHead>توضیحات</TableHead>
                <TableHead className="w-36 text-center">سطح دسترسی</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {apiEndpoints.map((ep, i) => (
                <TableRow key={i}>
                  <TableCell className="text-center">
                    <Badge className={methodColors[ep.method] || ''}>{ep.method}</Badge>
                  </TableCell>
                  <TableCell className="font-mono text-xs">{ep.path}</TableCell>
                  <TableCell className="text-sm">{ep.descriptionFa}</TableCell>
                  <TableCell className="text-center text-xs text-muted-foreground">{ep.auth}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}

// ============================================================================
//  RBAC Model Section
// ============================================================================
function RbacSection() {
  return (
    <div className="space-y-6">
      <div className="text-center mb-4">
        <h3 className="text-xl font-bold mb-2">مدل کنترل دسترسی مبتنی بر نقش (RBAC)</h3>
        <p className="text-sm text-muted-foreground">۷ سطح نقش با مجوزهای سلسله‌مراتبی</p>
      </div>

      {/* Role Hierarchy Visual */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Shield className="w-5 h-5 text-primary" />
            سلسله‌مراتب نقش‌ها
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {rbacRoles.map((role, i) => {
              const widthPercent = 100 - (i * 12)
              const colors = [
                'bg-red-500/10 border-red-300 text-red-700',
                'bg-rose-500/10 border-rose-300 text-rose-700',
                'bg-amber-500/10 border-amber-300 text-amber-700',
                'bg-emerald-500/10 border-emerald-300 text-emerald-700',
                'bg-sky-500/10 border-sky-300 text-sky-700',
                'bg-teal-500/10 border-teal-300 text-teal-700',
                'bg-gray-500/10 border-gray-300 text-gray-700',
              ]
              return (
                <div key={role.role} className="flex items-center gap-3">
                  <div className="w-8 text-xs text-muted-foreground text-center tabular-nums">سطح {role.level}</div>
                  <div
                    className={`rounded-lg border px-4 py-2.5 text-sm font-medium ${colors[i]}`}
                    style={{ width: `${widthPercent}%`, minWidth: '180px' }}
                  >
                    <div className="flex items-center justify-between">
                      <span>{role.nameFa} ({role.role})</span>
                      <span className="text-xs opacity-70">{role.permissions.length === 1 && role.permissions[0] === 'ALL' ? 'تمام مجوزها' : `${role.permissions.length} مجوز`}</span>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </CardContent>
      </Card>

      {/* Permissions Table */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">جدول مجوزها</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">سطح</TableHead>
                <TableHead className="w-36">نقش</TableHead>
                <TableHead className="w-28">نام فارسی</TableHead>
                <TableHead>توضیحات</TableHead>
                <TableHead>مجوزها</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rbacRoles.map(role => (
                <TableRow key={role.role}>
                  <TableCell className="text-center text-xs tabular-nums">{role.level}</TableCell>
                  <TableCell className="font-mono text-sm">{role.role}</TableCell>
                  <TableCell className="text-sm">{role.nameFa}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{role.descriptionFa}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {role.permissions.map(p => (
                        <Badge key={p} variant="outline" className="text-[10px] h-5 px-1.5">{p}</Badge>
                      ))}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}

// ============================================================================
//  DB Analysis Section
// ============================================================================
function DbAnalysisSection() {
  const summary = getDbAnalysisSummary()

  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card className="text-center">
          <CardContent className="p-4">
            <div className="text-3xl font-bold text-primary">{summary.totalFindings}</div>
            <div className="text-sm text-muted-foreground mt-1">یافته کل</div>
          </CardContent>
        </Card>
        <Card className="text-center border-emerald-200">
          <CardContent className="p-4">
            <div className="text-3xl font-bold text-emerald-600">{summary.okCount}</div>
            <div className="text-sm text-muted-foreground mt-1">قابل قبول ✅</div>
          </CardContent>
        </Card>
        <Card className="text-center border-amber-200">
          <CardContent className="p-4">
            <div className="text-3xl font-bold text-amber-600">{summary.warningCount}</div>
            <div className="text-sm text-muted-foreground mt-1">نیاز به بهبود ⚠️</div>
          </CardContent>
        </Card>
        <Card className="text-center border-red-200">
          <CardContent className="p-4">
            <div className="text-3xl font-bold text-red-600">{summary.criticalCount}</div>
            <div className="text-sm text-muted-foreground mt-1">حیاتی ❌</div>
          </CardContent>
        </Card>
      </div>

      {/* Coverage Assessment */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">ارزیابی پوشش مدل داده</CardTitle>
          <CardDescription>پوشش اسکیمای اصلی نسبت به ۵۶ نیازمندی سیستم</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-sm mb-1">
                <span>پوشش کلی</span>
                <span className="font-bold">{summary.coveragePercent}%</span>
              </div>
              <div className="h-3 bg-muted rounded-full overflow-hidden">
                <div className="h-3 bg-emerald-500 rounded-full transition-all" style={{ width: `${summary.coveragePercent}%` }} />
              </div>
            </div>
            <div className="flex gap-6 text-sm text-muted-foreground">
              <span>شکاف اسکیما: <strong>{summary.categories.schemaGaps}</strong></span>
              <span>SQLite vs PG: <strong>{summary.categories.sqliteVsPg}</strong></span>
              <span>کاملیت داده: <strong>{summary.categories.dataModel}</strong></span>
            </div>
            <p className="text-xs text-muted-foreground bg-muted/50 p-3 rounded-lg">
              اسکیمای اصلی حدود ۸۵٪ نیازمندی‌ها را پوشش می‌دهد. شکاف‌ها عمدتاً در ویژگی‌های فاز ۴-۵ هستند (اعلان‌ها، حسابرسی، واردکردن/خروجی، گردشکار، ریسک، بودجه، اسناد). مدل داده هسته (سلسله‌مراتب سازمانی، برنامه‌ها، فعالیت‌ها، وابستگی‌ها، پیشرفت) به خوبی طراحی شده و نرمال‌سازی ۳NF رعایت شده است.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Detailed Findings */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">یافته‌های تفصیلی</CardTitle>
        </CardHeader>
        <CardContent>
          <Accordion type="multiple" className="w-full">
            {dbFindings.map(finding => (
              <AccordionItem key={finding.id} value={`finding-${finding.id}`}>
                <AccordionTrigger className="hover:no-underline">
                  <div className="flex items-center gap-3 flex-1">
                    <span className="text-xs text-muted-foreground w-6 tabular-nums">{finding.id}.</span>
                    <span className="text-sm font-medium text-right">{finding.titleFa}</span>
                    <SeverityBadge severity={finding.severity} />
                    <CategoryBadge category={finding.category} />
                    {finding.phase && (
                      <Badge variant="outline" className="text-[10px] h-5 px-1.5">{finding.phase}</Badge>
                    )}
                  </div>
                </AccordionTrigger>
                <AccordionContent>
                  <div className="space-y-3 pr-9">
                    <div>
                      <div className="text-xs font-medium text-muted-foreground mb-1">عنوان انگلیسی</div>
                      <div className="text-sm">{finding.title}</div>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-muted-foreground mb-1">توضیحات</div>
                      <div className="text-sm">{finding.descriptionFa}</div>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-muted-foreground mb-1">پیشنهاد</div>
                      <div className="text-sm bg-primary/5 p-2 rounded-md">{finding.recommendationFa}</div>
                    </div>
                    <div className="flex gap-4 text-xs text-muted-foreground">
                      <span>اسکیمای اصلی: {finding.originalSchemaHas ? '✅ دارد' : '❌ ندارد'}</span>
                      <span>اسکیمای Prisma: {finding.prismaSchemaHas ? '✅ دارد' : '❌ ندارد'}</span>
                    </div>
                  </div>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </CardContent>
      </Card>
    </div>
  )
}

// ============================================================================
//  Development Phases Section
// ============================================================================
function PhasesSection() {
  return (
    <div className="space-y-6">
      <div className="text-center mb-4">
        <h3 className="text-xl font-bold mb-2">فازهای توسعه</h3>
        <p className="text-sm text-muted-foreground">پیشرفت پروژه در ۵ فاز</p>
      </div>

      <div className="space-y-4">
        {developmentPhases.map(phase => {
          const statusColors = {
            'done': 'border-emerald-300 bg-emerald-50/50 dark:bg-emerald-950/20',
            'in-progress': 'border-sky-300 bg-sky-50/50 dark:bg-sky-950/20',
            'planned': 'border-muted bg-muted/20',
          }
          return (
            <Card key={phase.phase} className={statusColors[phase.status]}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">{phase.nameFa}</CardTitle>
                  <PhaseStatusBadge status={phase.status} />
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {phase.featuresFa.map((feature, i) => {
                    const featureIcons = {
                      'done': <CheckCircle2 className="w-4 h-4 text-emerald-500" />,
                      'in-progress': <AlertTriangle className="w-4 h-4 text-sky-500" />,
                      'planned': <Box className="w-4 h-4 text-muted-foreground" />,
                    }
                    return (
                      <div key={i} className="flex items-center gap-2 text-sm">
                        {featureIcons[phase.status]}
                        <span>{feature}</span>
                      </div>
                    )
                  })}
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Overall Progress */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">پیشرفت کلی</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {[
              { label: 'فاز ۱ — هسته', percent: 100 },
              { label: 'فاز ۲ — پیشرفت و گانت', percent: 100 },
              { label: 'فاز ۳ — نقش‌ها و گزارش‌ها', percent: 45 },
              { label: 'فاز ۴ — اعلان‌ها و حسابرسی', percent: 15 },
              { label: 'فاز ۵ — همکاری و اسناد', percent: 0 },
            ].map(item => (
              <div key={item.label}>
                <div className="flex justify-between text-sm mb-1">
                  <span>{item.label}</span>
                  <span className={`font-medium tabular-nums ${item.percent >= 100 ? 'text-emerald-600' : item.percent > 0 ? 'text-sky-600' : 'text-muted-foreground'}`}>
                    {item.percent}%
                  </span>
                </div>
                <div className="h-2 bg-muted rounded-full overflow-hidden">
                  <div
                    className={`h-2 rounded-full transition-all ${item.percent >= 100 ? 'bg-emerald-500' : item.percent > 0 ? 'bg-sky-500' : 'bg-muted-foreground/20'}`}
                    style={{ width: `${item.percent}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

// ============================================================================
//  Main Architecture View
// ============================================================================
export default function ArchitectureView() {
  return (
    <div className="max-w-6xl mx-auto space-y-6" dir="rtl">
      {/* Header */}
      <div className="text-center mb-8">
        <div className="flex items-center justify-center gap-3 mb-3">
          <Layers className="w-8 h-8 text-primary" />
          <h1 className="text-3xl font-bold">مستندات معماری سیستم</h1>
        </div>
        <p className="text-muted-foreground max-w-2xl mx-auto">
          سیستم مدیریت برنامه‌ها و پروژه‌های سازمانی — نسخه فارسی
          <br />
          تحلیل ناسازگاری دیتابیس، معماری فنی، مدل داده و RBAC
        </p>
      </div>

      {/* Tabs */}
      <Tabs defaultValue="architecture" dir="rtl">
        <TabsList className="w-full flex-wrap h-auto p-1 gap-1">
          <TabsTrigger value="architecture" className="gap-1.5">
            <Layers className="w-4 h-4" />
            معماری سیستم
          </TabsTrigger>
          <TabsTrigger value="tech-stack" className="gap-1.5">
            <Cpu className="w-4 h-4" />
            پشته فناوری
          </TabsTrigger>
          <TabsTrigger value="data-model" className="gap-1.5">
            <Database className="w-4 h-4" />
            مدل داده
          </TabsTrigger>
          <TabsTrigger value="api" className="gap-1.5">
            <FileCode className="w-4 h-4" />
            نقاط پایانی
          </TabsTrigger>
          <TabsTrigger value="rbac" className="gap-1.5">
            <Shield className="w-4 h-4" />
            RBAC
          </TabsTrigger>
          <TabsTrigger value="db-analysis" className="gap-1.5">
            <HardDrive className="w-4 h-4" />
            تحلیل دیتابیس
          </TabsTrigger>
          <TabsTrigger value="phases" className="gap-1.5">
            <GitBranch className="w-4 h-4" />
            فازهای توسعه
          </TabsTrigger>
        </TabsList>

        <TabsContent value="architecture">
          <ArchitectureDiagram />
        </TabsContent>

        <TabsContent value="tech-stack">
          <TechStackSection />
        </TabsContent>

        <TabsContent value="data-model">
          <DataModelSection />
        </TabsContent>

        <TabsContent value="api">
          <ApiEndpointsSection />
        </TabsContent>

        <TabsContent value="rbac">
          <RbacSection />
        </TabsContent>

        <TabsContent value="db-analysis">
          <DbAnalysisSection />
        </TabsContent>

        <TabsContent value="phases">
          <PhasesSection />
        </TabsContent>
      </Tabs>

      {/* Footer Note */}
      <Card className="bg-muted/30">
        <CardContent className="p-4">
          <div className="flex items-start gap-3 text-xs text-muted-foreground">
            <Users className="w-4 h-4 mt-0.5 shrink-0" />
            <div>
              <span className="font-medium">توجه:</span> این مستند به صورت خودکار از تحلیل اسکیمای PostgreSQL اصلی و اسکیمای Prisma فعلی تولید شده است.
              شکاف‌های شناسایی شده عمدتاً در ویژگی‌های فاز ۴-۵ هستند و مدل داده هسته از طراحی و نرمال‌سازی مناسب برخوردار است.
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
