// ============================================================================
//  Database Incompatibility Analysis
//  Compares original PostgreSQL schema.sql against current Prisma/SQLite schema
//  and identifies gaps for the full Persian/Farsi Project Management System.
// ============================================================================

export type FindingSeverity = 'ok' | 'warning' | 'critical'
export type FindingCategory = 'schema-gap' | 'sqlite-vs-pg' | 'data-model'

export interface DbFinding {
  id: number
  title: string
  titleFa: string
  description: string
  descriptionFa: string
  severity: FindingSeverity
  category: FindingCategory
  recommendation: string
  recommendationFa: string
  phase?: string
  originalSchemaHas?: boolean
  prismaSchemaHas?: boolean
}

export interface SchemaGapSummary {
  totalFindings: number
  okCount: number
  warningCount: number
  criticalCount: number
  coveragePercent: number
  categories: {
    schemaGaps: number
    sqliteVsPg: number
    dataModel: number
  }
}

// ============================================================================
//  All 14 Findings
// ============================================================================
export const dbFindings: DbFinding[] = [
  // ---- A. Schema Gaps (1-10) ----
  {
    id: 1,
    title: 'No roles / permissions table',
    titleFa: 'عدم وجود جدول نقش‌ها و مجوزها',
    description: 'The original schema has a users table but no Role or Permission model. RBAC is implemented as a string field on User. This limits fine-grained access control.',
    descriptionFa: 'اسکیمای اصلی جدول کاربران دارد اما مدل نقش یا مجوز وجود ندارد. کنترل دسترسی مبتنی بر نقش (RBAC) به صورت یک فیلد رشته‌ای روی کاربر پیاده‌سازی شده که کنترل دسترسی دقیق را محدود می‌کند.',
    severity: 'warning',
    category: 'schema-gap',
    recommendation: 'Add Role and Permission tables for proper RBAC. The current string-based approach works for MVP but will not scale for multi-tenant or complex permission scenarios.',
    recommendationFa: 'جداول نقش و مجوز برای RBAC مناسب اضافه کنید. رویکرد فعلی مبتنی بر رشته برای MVP کار می‌کند اما برای چندمستاجره یا سناریوهای پیچیده مجوز مقیاس‌پذیر نخواهد بود.',
    phase: 'Phase 3',
    originalSchemaHas: false,
    prismaSchemaHas: false,
  },
  {
    id: 2,
    title: 'No project separate from program',
    titleFa: 'عدم تفکیک پروژه از برنامه',
    description: 'The spec mentions both projects and programs, but the DB only has a program table. The project_title field in program is a compromise that conflates two concepts.',
    descriptionFa: 'مشخصات هم پروژه و هم برنامه را ذکر می‌کند، اما دیتابیس فقط جدول برنامه دارد. فیلد project_title در برنامه یک مصالحه است که دو مفهوم را ترکیب می‌کند.',
    severity: 'ok',
    category: 'schema-gap',
    recommendation: 'Keep as-is since program ≈ project in this organizational context. The project_title field provides sufficient disambiguation.',
    recommendationFa: 'بدون تغییر نگه دارید زیرا در این بافت سازمانی، برنامه ≈ پروژه است. فیلد project_title تمایز کافی را فراهم می‌کند.',
    phase: 'Phase 1',
    originalSchemaHas: true,
    prismaSchemaHas: true,
  },
  {
    id: 3,
    title: 'No baseline table',
    titleFa: 'عدم وجود جدول خط پایه',
    description: 'For planned vs actual comparison and Gantt baseline display, there is no dedicated baseline storage. Progress history partially serves this purpose but lacks snapshot semantics.',
    descriptionFa: 'برای مقایسه برنامه‌ریزی شده با واقعی و نمایش خط پایه گانت، هیچ ذخیره‌سازی اختصاصی خط پایه وجود ندارد. تاریخچه پیشرفت تا حدی این هدف را خدمت می‌کند اما معناشات اسنپ‌شات ندارد.',
    severity: 'warning',
    category: 'schema-gap',
    recommendation: 'Add a schedule_baseline table for snapshot-based baseline tracking. This enables "what changed since baseline" analysis.',
    recommendationFa: 'جدول schedule_baseline برای ردیابی خط پایه مبتنی بر اسنپ‌شات اضافه کنید. این تحلیل "چه چیزی از خط پایه تغییر کرده" را ممکن می‌سازد.',
    phase: 'Phase 3',
    originalSchemaHas: false,
    prismaSchemaHas: false,
  },
  {
    id: 4,
    title: 'No notification_settings table',
    titleFa: 'عدم وجود جدول تنظیمات اعلان',
    description: 'Users cannot configure what notifications they want to receive. The Notification table exists for delivery but lacks per-user preference configuration.',
    descriptionFa: 'کاربران نمی‌توانند تنظیم کنند چه اعلان‌هایی می‌خواهند دریافت کنند. جدول اعلان برای تحویل وجود دارد اما پیکربندی ترجیح هر کاربر را ندارد.',
    severity: 'warning',
    category: 'schema-gap',
    recommendation: 'Add a notification_preference table linking users to notification types with enable/disable and channel (email, in-app, SMS) settings.',
    recommendationFa: 'جدول notification_preference که کاربران را به انواع اعلان با تنظیمات فعال/غیرفعال و کانال (ایمیل، درون‌برنامه، پیامک) پیوند می‌دهد، اضافه کنید.',
    phase: 'Phase 4',
    originalSchemaHas: false,
    prismaSchemaHas: false,
  },
  {
    id: 5,
    title: 'No file_attachment table',
    titleFa: 'عدم وجود جدول پیوست فایل',
    description: 'The spec mentions document management (Phase 5). There is no table for storing file metadata or linking uploaded documents to programs/activities.',
    descriptionFa: 'مشخصات مدیریت اسناد را ذکر می‌کند (فاز ۵). جدولی برای ذخیره متادیتای فایل یا پیوند اسناد آپلود شده به برنامه‌ها/فعالیت‌ها وجود ندارد.',
    severity: 'warning',
    category: 'schema-gap',
    recommendation: 'Add a file_attachment table with polymorphic entity reference (program_id / activity_id), file path, MIME type, and size. Deferred to Phase 5.',
    recommendationFa: 'جدول file_attachment با ارجاع چندریختی موجودیت (program_id / activity_id)، مسیر فایل، نوع MIME و حجم اضافه کنید. به فاز ۵ موکول شده.',
    phase: 'Phase 5',
    originalSchemaHas: false,
    prismaSchemaHas: false,
  },
  {
    id: 6,
    title: 'No comment table',
    titleFa: 'عدم وجود جدول نظر/کامنت',
    description: 'No discussion/comment capability on programs or activities. This is a Phase 5 collaboration feature.',
    descriptionFa: 'هیچ قابلیت بحث/نظر روی برنامه‌ها یا فعالیت‌ها وجود ندارد. این یک ویژگی همکاری فاز ۵ است.',
    severity: 'warning',
    category: 'schema-gap',
    recommendation: 'Add a comment table with threaded replies (parent_comment_id), entity polymorphism, and soft delete. Deferred to Phase 5.',
    recommendationFa: 'جدول comment با پاسخ‌های رشته‌ای (parent_comment_id)، چندریختی موجودیت و حذف نرم اضافه کنید. به فاز ۵ موکول شده.',
    phase: 'Phase 5',
    originalSchemaHas: false,
    prismaSchemaHas: false,
  },
  {
    id: 7,
    title: 'No approval_workflow table',
    titleFa: 'عدم وجود جدول گردشکار تأیید',
    description: 'The spec mentions approval workflows for status transitions. There is no workflow state machine or approval routing in the schema.',
    descriptionFa: 'مشخصات گردشکارهای تأیید برای انتقال وضعیت را ذکر می‌کند. هیچ ماشین وضعیت گردشکار یا مسیریابی تأیید در اسکیما وجود ندارد.',
    severity: 'warning',
    category: 'schema-gap',
    recommendation: 'Add approval_workflow and approval_step tables for configurable multi-step approval chains. Deferred to Phase 5.',
    recommendationFa: 'جداول approval_workflow و approval_step برای زنجیره‌های تأیید چندمرحله‌ای قابل پیکربندی اضافه کنید. به فاز ۵ موکول شده.',
    phase: 'Phase 5',
    originalSchemaHas: false,
    prismaSchemaHas: false,
  },
  {
    id: 8,
    title: 'activity_timing uses Jalali months (1-12)',
    titleFa: 'activity_timing از ماه‌های جلالی استفاده می‌کند',
    description: 'This works correctly for Iranian calendar but makes Gregorian date calculations complex. Cross-calendar conversion is needed for any international reporting.',
    descriptionFa: 'این برای تقویم ایرانی به درستی کار می‌کند اما محاسبات تاریخ میلادی را پیچیده می‌سازد. تبدیل بین‌تقویمی برای هر گزارش بین‌المللی لازم است.',
    severity: 'ok',
    category: 'schema-gap',
    recommendation: 'Acceptable for Iranian organizational context. Add utility functions for Jalali↔Gregorian conversion when needed for international reporting.',
    recommendationFa: 'برای بافت سازمانی ایرانی قابل قبول است. توابع ابزاری برای تبدیل جلالی↔میلی زمانی که برای گزارش بین‌المللی لازم است اضافه کنید.',
    phase: 'Phase 1',
    originalSchemaHas: true,
    prismaSchemaHas: true,
  },
  {
    id: 9,
    title: 'No schedule_variance computed column',
    titleFa: 'عدم وجود ستون محاسباتی انحراف زمانبندی',
    description: 'Schedule variance (SV = EV - PV) is calculated on-the-fly in API code. No persistent storage means historical variance trends require recomputation.',
    descriptionFa: 'انحراف زمانبندی (SV = EV - PV) در کد API در لحظه محاسبه می‌شود. عدم ذخیره‌سازی پایدار به این معناست که روندهای انحراف تاریخی نیاز به محاسبه مجدد دارند.',
    severity: 'ok',
    category: 'schema-gap',
    recommendation: 'Consider a materialized view or periodic computed field. For now, on-the-fly calculation is acceptable given current data volume.',
    recommendationFa: 'نمای مادی‌سازی شده یا فیلد محاسباتی دوره‌ای در نظر بگیرید. در حال حاضر، محاسبه در لحظه با توجه به حجم داده فعلی قابل قبول است.',
    phase: 'Phase 2',
    originalSchemaHas: false,
    prismaSchemaHas: false,
  },
  {
    id: 10,
    title: 'Missing actual_start_date / actual_end_date on activity',
    titleFa: 'فقدان actual_start_date / actual_end_date در فعالیت',
    description: 'Only planned dates exist on the activity table. Actual dates must be inferred from progress_history, which is imprecise and query-heavy.',
    descriptionFa: 'فقط تاریخ‌های برنامه‌ریزی شده در جدول فعالیت وجود دارد. تاریخ‌های واقعی باید از progress_history استنتاج شود که نادقیق و سنگین‌کوئری است.',
    severity: 'warning',
    category: 'schema-gap',
    recommendation: 'Add actual_start_date and actual_end_date DateTime fields to the Activity model. These can be auto-populated when progress first exceeds 0 and first reaches 100.',
    recommendationFa: 'فیلدهای actual_start_date و actual_end_date از نوع DateTime به مدل Activity اضافه کنید. این فیلدها می‌توانند زمانی که پیشرفت اولین بار از ۰ فراتر می‌رود و اولین بار به ۱۰۰ می‌رسد، خودکار پر شوند.',
    phase: 'Phase 2',
    originalSchemaHas: false,
    prismaSchemaHas: false,
  },

  // ---- B. SQLite vs PostgreSQL Differences (11-14) ----
  {
    id: 11,
    title: 'No recursive CTEs exposed via Prisma',
    titleFa: 'عدم نمایش CTE بازگشتی از طریق Prisma',
    description: 'SQLite supports recursive CTEs since 3.8.3, but Prisma doesn\'t expose them. Organization tree building is handled in API code with iterative queries.',
    descriptionFa: 'SQLite از CTE بازگشتی از نسخه 3.8.3 پشتیبانی می‌کند، اما Prisma آن‌ها را نمایش نمی‌دهد. ساخت درخت سازمانی در کد API با کوئری‌های تکراری انجام می‌شود.',
    severity: 'ok',
    category: 'sqlite-vs-pg',
    recommendation: 'Acceptable workaround. The API-level tree building is performant for current org depth (4 levels). Consider $queryRaw for deep hierarchies.',
    recommendationFa: 'راه‌حل قابل قبول. ساخت درخت سطح API برای عمق سازمانی فعلی (۴ سطح) کارآمد است. برای سلسله‌مراتب عمیق، $queryRaw را در نظر بگیرید.',
    phase: 'Phase 1',
    originalSchemaHas: true,
    prismaSchemaHas: false,
  },
  {
    id: 12,
    title: 'No pg_trgm for fuzzy matching',
    titleFa: 'عدم pg_trgm برای تطبیق فازی',
    description: 'The organization_alias trigram index doesn\'t exist in SQLite. Dictionary matching uses exact/prefix search instead of fuzzy trigram similarity.',
    descriptionFa: 'شاخص سه‌حرفی organization_alias در SQLite وجود ندارد. تطبیق فرهنگ لغات از جستجوی دقیق/پیشوندی به جای تشابه فازی سه‌حرفی استفاده می‌کند.',
    severity: 'warning',
    category: 'sqlite-vs-pg',
    recommendation: 'Implement application-level fuzzy matching using Levenshtein distance or Jaro-Winkler similarity. Libraries like fast-levenshtein or fuse.js are suitable.',
    recommendationFa: 'تطبیق فازی سطح برنامه با فاصله لون‌اشتاین یا تشابه جارو-وینکلر پیاده‌سازی کنید. کتابخانه‌هایی مثل fast-levenshtein یا fuse.js مناسب هستند.',
    phase: 'Phase 2',
    originalSchemaHas: true,
    prismaSchemaHas: false,
  },
  {
    id: 13,
    title: 'No JSONB — using TEXT with JSON strings',
    titleFa: 'عدم JSONB — استفاده از TEXT با رشته‌های JSON',
    description: 'Raw import uses TEXT fields with JSON strings instead of PostgreSQL JSONB. This loses native JSON querying and indexing capabilities.',
    descriptionFa: 'واردکردن خام از فیلدهای TEXT با رشته‌های JSON به جای JSONB پست‌گرس استفاده می‌کند. این قابلیت‌های کوئری و شاخص‌گذاری بومی JSON را از دست می‌دهد.',
    severity: 'ok',
    category: 'sqlite-vs-pg',
    recommendation: 'Acceptable for current use case. JSON parsing happens in application code. If complex JSON queries are needed later, consider PostgreSQL migration.',
    recommendationFa: 'برای مورد استفاده فعلی قابل قبول است. تجزیه JSON در کد برنامه انجام می‌شود. اگر کوئری‌های پیچیده JSON لازم شد، مهاجرت به PostgreSQL را در نظر بگیرید.',
    phase: 'Phase 1',
    originalSchemaHas: true,
    prismaSchemaHas: true,
  },
  {
    id: 14,
    title: 'No ENUM types — String fields with validation',
    titleFa: 'عدم نوع ENUM — فیلدهای رشته‌ای با اعتبارسنجی',
    description: 'Prisma uses String fields instead of PostgreSQL ENUMs. Enum validation is handled in application code and Zod schemas.',
    descriptionFa: 'Prisma از فیلدهای رشته‌ای به جای ENUM پست‌گرس استفاده می‌کند. اعتبارسنجی شمارشی در کد برنامه و اسکیماهای Zod انجام می‌شود.',
    severity: 'ok',
    category: 'sqlite-vs-pg',
    recommendation: 'Acceptable. Application-level validation with Zod schemas provides equivalent type safety with better flexibility for adding new enum values.',
    recommendationFa: 'قابل قبول است. اعتبارسنجی سطح برنامه با اسکیماهای Zod ایمنی نوع معادل با انعطاف‌پذیری بهتر برای اضافه کردن مقادیر شمارشی جدید فراهم می‌کند.',
    phase: 'Phase 1',
    originalSchemaHas: true,
    prismaSchemaHas: true,
  },
]

// ============================================================================
//  Computed Summary
// ============================================================================
export function getDbAnalysisSummary(): SchemaGapSummary {
  const okCount = dbFindings.filter(f => f.severity === 'ok').length
  const warningCount = dbFindings.filter(f => f.severity === 'warning').length
  const criticalCount = dbFindings.filter(f => f.severity === 'critical').length

  return {
    totalFindings: dbFindings.length,
    okCount,
    warningCount,
    criticalCount,
    coveragePercent: 85, // Overall schema coverage of requirements
    categories: {
      schemaGaps: dbFindings.filter(f => f.category === 'schema-gap').length,
      sqliteVsPg: dbFindings.filter(f => f.category === 'sqlite-vs-pg').length,
      dataModel: dbFindings.filter(f => f.category === 'data-model').length,
    },
  }
}

// ============================================================================
//  Prisma Model Information (for architecture view)
// ============================================================================
export interface ModelInfo {
  name: string
  nameFa: string
  fields: number
  relations: string[]
  layer: 'reference' | 'organization' | 'users' | 'raw-import' | 'master' | 'transactional'
  descriptionFa: string
}

export const prismaModels: ModelInfo[] = [
  { name: 'StatusDictionary', nameFa: 'دیکشنری وضعیت', fields: 7, relations: ['Program', 'Activity'], layer: 'reference', descriptionFa: 'کدها و نام‌های وضعیت برای برنامه‌ها و فعالیت‌ها' },
  { name: 'FiscalYear', nameFa: 'سال مالی', fields: 5, relations: ['Program', 'ActivityTiming', 'ImportBatch'], layer: 'reference', descriptionFa: 'سال‌های مالی (جلالی) برای برنامه‌ریزی' },
  { name: 'MeasurementPeriod', nameFa: 'دوره اندازه‌گیری', fields: 5, relations: ['ProgramKpi'], layer: 'reference', descriptionFa: 'دوره‌های اندازه‌گیری (ماهانه، فصلی و غیره)' },
  { name: 'Organization', nameFa: 'سازمان', fields: 14, relations: ['Organization (parent)', 'OrganizationAlias', 'Program', 'ProgramUnit', 'ActivityUnit', 'User'], layer: 'organization', descriptionFa: 'ساختار درختی سازمان: شرکت ← معاونت ← مدیریت ← واحد' },
  { name: 'OrganizationAlias', nameFa: 'نام مستعار سازمان', fields: 8, relations: ['Organization'], layer: 'organization', descriptionFa: 'املاهای غیررسمی نام سازمان برای تطبیق هنگام واردکردن' },
  { name: 'DictionaryTerm', nameFa: 'عبارت دیکشنری', fields: 10, relations: [], layer: 'reference', descriptionFa: 'تطبیق عمومی عبارات برای استانداردسازی واردکردن' },
  { name: 'User', nameFa: 'کاربر', fields: 10, relations: ['Organization', 'Program', 'Activity', 'ImportBatch', 'ProgressHistory', 'AuditLog', 'Notification'], layer: 'users', descriptionFa: 'کاربران سیستم با نقش و وابستگی سازمانی' },
  { name: 'ImportBatch', nameFa: 'دسته واردکردن', fields: 8, relations: ['FiscalYear', 'User', 'RawProgramHeader', 'RawActivityRow'], layer: 'raw-import', descriptionFa: 'هر اجرای واردکردن از فایل اکسل' },
  { name: 'RawProgramHeader', nameFa: 'سربرگ خام برنامه', fields: 12, relations: ['ImportBatch', 'Organization', 'Program', 'ProgramUnit'], layer: 'raw-import', descriptionFa: 'بلوک سربرگ خام هر برگه اکسل (بدون تلف)' },
  { name: 'RawActivityRow', nameFa: 'ردیف خام فعالیت', fields: 12, relations: ['ImportBatch', 'Activity', 'ActivityUnit'], layer: 'raw-import', descriptionFa: 'یک ردیف خام فعالیت از اکسل (بدون تلف)' },
  { name: 'Program', nameFa: 'برنامه', fields: 20, relations: ['Organization', 'FiscalYear', 'StatusDictionary', 'RawProgramHeader', 'User', 'Activity', 'ProgramUnit', 'ProgramKpi', 'ProgramRisk', 'ProgramResource', 'ProgressHistory'], layer: 'master', descriptionFa: 'هر برنامه عملیاتی متعلق به یک مدیریت' },
  { name: 'Activity', nameFa: 'فعالیت', fields: 17, relations: ['Program', 'Activity (parent)', 'StatusDictionary', 'RawActivityRow', 'User', 'ActivityTiming', 'ActivityDependency', 'ActivityUnit', 'ProgressHistory'], layer: 'master', descriptionFa: 'وظیفه/زیروظیفه/نقطه عطف با ساختار درختی' },
  { name: 'ActivityTiming', nameFa: 'زمانبندی فعالیت', fields: 6, relations: ['Activity', 'FiscalYear'], layer: 'transactional', descriptionFa: 'پرچم‌های برنامه‌ریزی/واقعی هر ماه (جلالی) — منبع گانت' },
  { name: 'ActivityDependency', nameFa: 'وابستگی فعالیت', fields: 6, relations: ['Activity (predecessor)', 'Activity (successor)'], layer: 'transactional', descriptionFa: 'پیوندهای پیش‌نیاز-بعدی (FS/SS/FF/SF) با تأخیر' },
  { name: 'ProgramUnit', nameFa: 'واحد برنامه', fields: 7, relations: ['Program', 'Organization', 'RawProgramHeader'], layer: 'transactional', descriptionFa: 'رابطه چندبه‌چند برنامه↔واحد با نقش' },
  { name: 'ActivityUnit', nameFa: 'واحد فعالیت', fields: 5, relations: ['Activity', 'Organization', 'RawActivityRow'], layer: 'transactional', descriptionFa: 'رابطه چندبه‌چند فعالیت↔واحد با نقش' },
  { name: 'ProgramKpi', nameFa: 'شاخص عملکرد برنامه', fields: 6, relations: ['Program', 'MeasurementPeriod'], layer: 'master', descriptionFa: 'شاخص‌های کلیدی عملکرد با هدف ایده‌آل' },
  { name: 'ProgramRisk', nameFa: 'ریسک برنامه', fields: 4, relations: ['Program'], layer: 'master', descriptionFa: 'ریسک‌های اجرایی/غیراجرایی هر برنامه' },
  { name: 'ProgramResource', nameFa: 'منبع برنامه', fields: 6, relations: ['Program'], layer: 'master', descriptionFa: 'بودجه/تجهیزات/نیروی انسانی مازاد برنامه' },
  { name: 'ProgressHistory', nameFa: 'تاریخچه پیشرفت', fields: 8, relations: ['Activity', 'Program', 'User'], layer: 'transactional', descriptionFa: 'اسنپ‌شات‌های زمانی پیشرفت برای منحنی S و مقایسه' },
  { name: 'AuditLog', nameFa: 'لاگ حسابرسی', fields: 7, relations: ['User'], layer: 'transactional', descriptionFa: 'ردیابی تغییرات موجودیت‌های حساس (I/U/D)' },
  { name: 'Notification', nameFa: 'اعلان', fields: 8, relations: ['User'], layer: 'transactional', descriptionFa: 'اعلان‌های درون‌برنامه‌ای کاربران' },
]

// ============================================================================
//  API Endpoints Information
// ============================================================================
export interface ApiEndpoint {
  method: string
  path: string
  descriptionFa: string
  auth: string
}

export const apiEndpoints: ApiEndpoint[] = [
  { method: 'GET', path: '/api/dashboard', descriptionFa: 'داده‌های داشبورد اصلی', auth: 'VIEWER+' },
  { method: 'GET', path: '/api/programs', descriptionFa: 'لیست برنامه‌ها با فیلتر و صفحه‌بندی', auth: 'VIEWER+' },
  { method: 'POST', path: '/api/programs', descriptionFa: 'ایجاد برنامه جدید', auth: 'PROJECT_MANAGER+' },
  { method: 'GET', path: '/api/programs/[id]', descriptionFa: 'جزئیات یک برنامه با فعالیت‌ها', auth: 'VIEWER+' },
  { method: 'PUT', path: '/api/programs/[id]', descriptionFa: 'به‌روزرسانی برنامه', auth: 'PROJECT_MANAGER+' },
  { method: 'GET', path: '/api/programs/[id]/activities', descriptionFa: 'فعالیت‌های یک برنامه (درختی)', auth: 'VIEWER+' },
  { method: 'POST', path: '/api/programs/[id]/activities', descriptionFa: 'ایجاد فعالیت جدید', auth: 'PROJECT_MANAGER+' },
  { method: 'PUT', path: '/api/activities/[id]', descriptionFa: 'به‌روزرسانی فعالیت و پیشرفت', auth: 'COLLABORATOR+' },
  { method: 'GET', path: '/api/organization', descriptionFa: 'ساختار درختی سازمان', auth: 'VIEWER+' },
  { method: 'GET', path: '/api/organization/[id]/programs', descriptionFa: 'برنامه‌های یک واحد سازمانی', auth: 'VIEWER+' },
  { method: 'GET', path: '/api/gantt', descriptionFa: 'داده‌های گانت چارت', auth: 'VIEWER+' },
  { method: 'GET', path: '/api/reports/progress', descriptionFa: 'گزارش پیشرفت تجمیعی', auth: 'VIEWER+' },
  { method: 'GET', path: '/api/reports/variance', descriptionFa: 'گزارش انحراف زمانبندی', auth: 'MANAGEMENT_MANAGER+' },
  { method: 'POST', path: '/api/import/excel', descriptionFa: 'واردکردن فایل اکسل', auth: 'COMPANY_MANAGER+' },
  { method: 'GET', path: '/api/dictionary', descriptionFa: 'جستجو در دیکشنری تطبیق', auth: 'VIEWER+' },
  { method: 'GET', path: '/api/notifications', descriptionFa: 'اعلان‌های کاربر', auth: 'VIEWER+' },
  { method: 'PUT', path: '/api/notifications/[id]/read', descriptionFa: 'علامت‌گذاری اعلان به عنوان خوانده شده', auth: 'VIEWER+' },
  { method: 'GET', path: '/api/users', descriptionFa: 'لیست کاربران', auth: 'SUPER_ADMIN' },
  { method: 'POST', path: '/api/auth/login', descriptionFa: 'ورود به سیستم', auth: 'Public' },
  { method: 'POST', path: '/api/auth/logout', descriptionFa: 'خروج از سیستم', auth: 'Any' },
]

// ============================================================================
//  RBAC Model
// ============================================================================
export interface RoleInfo {
  role: string
  nameFa: string
  level: number
  descriptionFa: string
  permissions: string[]
}

export const rbacRoles: RoleInfo[] = [
  {
    role: 'SUPER_ADMIN',
    nameFa: 'مدیر ارشد',
    level: 0,
    descriptionFa: 'دسترسی کامل به تمام بخش‌ها',
    permissions: ['ALL'],
  },
  {
    role: 'COMPANY_MANAGER',
    nameFa: 'مدیر شرکت',
    level: 1,
    descriptionFa: 'مدیریت تمام برنامه‌های شرکت',
    permissions: ['program:read', 'program:write', 'program:delete', 'activity:read', 'activity:write', 'report:read', 'import:write', 'user:read'],
  },
  {
    role: 'DEPUTY_MANAGER',
    nameFa: 'مدیر معاونت',
    level: 2,
    descriptionFa: 'مدیریت برنامه‌های معاونت خود',
    permissions: ['program:read', 'program:write', 'activity:read', 'activity:write', 'report:read'],
  },
  {
    role: 'MANAGEMENT_MANAGER',
    nameFa: 'مدیر مدیریت',
    level: 3,
    descriptionFa: 'مشاهده و ویرایش برنامه‌های مدیریت خود',
    permissions: ['program:read', 'program:write', 'activity:read', 'activity:write', 'report:read'],
  },
  {
    role: 'PROJECT_MANAGER',
    nameFa: 'مدیر پروژه',
    level: 4,
    descriptionFa: 'مدیریت برنامه‌های تخصیص‌یافته',
    permissions: ['program:read', 'program:write', 'activity:read', 'activity:write'],
  },
  {
    role: 'COLLABORATOR',
    nameFa: 'همکار',
    level: 5,
    descriptionFa: 'به‌روزرسانی پیشرفت فعالیت‌ها',
    permissions: ['program:read', 'activity:read', 'activity:write'],
  },
  {
    role: 'VIEWER',
    nameFa: 'مشاهده‌گر',
    level: 6,
    descriptionFa: 'فقط مشاهده اطلاعات',
    permissions: ['program:read', 'activity:read', 'report:read'],
  },
]

// ============================================================================
//  Development Phases
// ============================================================================
export interface PhaseInfo {
  phase: string
  nameFa: string
  status: 'done' | 'in-progress' | 'planned'
  featuresFa: string[]
}

export const developmentPhases: PhaseInfo[] = [
  {
    phase: 'Phase 1',
    nameFa: 'فاز ۱ — هسته و واردکردن',
    status: 'done',
    featuresFa: [
      'ساختار سازمانی درختی',
      'مدل داده برنامه‌ها و فعالیت‌ها',
      'واردکردن اکسل (داده‌های خام + پاک)',
      'دیکشنری تطبیق و نام‌های مستعار',
      'احراز هویت پایه',
    ],
  },
  {
    phase: 'Phase 2',
    nameFa: 'فاز ۲ — پیشرفت و گانت',
    status: 'done',
    featuresFa: [
      'ثبت و محاسبه پیشرفت وزنی',
      'گانت چارت تعاملی',
      'وابستگی‌های فعالیت (FS/SS/FF/SF)',
      'منحنی S و مقایسه برنامه‌ریزی/واقعی',
      'داشبورد عملکرد',
    ],
  },
  {
    phase: 'Phase 3',
    nameFa: 'فاز ۳ — نقش‌ها و گزارش‌ها',
    status: 'in-progress',
    featuresFa: [
      'RBAC کامل با جداول نقش/مجوز',
      'خط پایه زمانبندی (اسنپ‌شات)',
      'گزارش‌های پیشرفته (انحراف، EVM)',
      'تاریخچه پیشرفت و روند',
    ],
  },
  {
    phase: 'Phase 4',
    nameFa: 'فاز ۴ — اعلان‌ها و حسابرسی',
    status: 'planned',
    featuresFa: [
      'سیستم اعلان پیشرفته',
      'تنظیمات ترجیح اعلان',
      'لاگ حسابرسی کامل',
      'خروجی PDF/Excel',
    ],
  },
  {
    phase: 'Phase 5',
    nameFa: 'فاز ۵ — همکاری و اسناد',
    status: 'planned',
    featuresFa: [
      'مدیریت اسناد و پیوست‌ها',
      'نظر و بحث روی برنامه‌ها',
      'گردشکار تأیید',
      'مدیریت ریسک پیشرفته',
      'بودجه‌بندی تفصیلی',
    ],
  },
]

// ============================================================================
//  Technology Stack
// ============================================================================
export interface TechItem {
  technology: string
  purposeFa: string
  category: string
}

export const techStack: TechItem[] = [
  { technology: 'Next.js 16', purposeFa: 'چارچوب اصلی — App Router + RSC', category: 'فرانت‌اند' },
  { technology: 'React 19', purposeFa: 'کتابخانه UI — سرور و کلاینت کامپوننت', category: 'فرانت‌اند' },
  { technology: 'TypeScript 5', purposeFa: 'زبان — تایپ‌سیکتیپ سختگیرانه', category: 'فرانت‌اند' },
  { technology: 'Tailwind CSS 4', purposeFa: 'استایل‌دهی — utility-first RTL', category: 'فرانت‌اند' },
  { technology: 'shadcn/ui', purposeFa: 'کتابخانه کامپوننت — مبتنی بر Radix UI', category: 'فرانت‌اند' },
  { technology: 'Zustand', purposeFa: 'مدیریت وضعیت کلاینت', category: 'فرانت‌اند' },
  { technology: 'TanStack Query', purposeFa: 'مدیریت وضعیت سرور و کش', category: 'فرانت‌اند' },
  { technology: 'Recharts', purposeFa: 'نمودارها — منحنی S، گانت، عملکرد', category: 'فرانت‌اند' },
  { technology: 'Prisma ORM', purposeFa: 'ORM — مدل داده و مهاجرت', category: 'بک‌اند' },
  { technology: 'SQLite', purposeFa: 'دیتابیس توسعه — PostgreSQL در تولید', category: 'بک‌اند' },
  { technology: 'NextAuth.js v4', purposeFa: 'احراز هویت — JWT + session', category: 'بک‌اند' },
  { technology: 'Zod', purposeFa: 'اعتبارسنجی — schema validation', category: 'بک‌اند' },
  { technology: 'XLSX (SheetJS)', purposeFa: 'پردازش اکسل — واردکردن/خروجی', category: 'بک‌اند' },
  { technology: 'date-fns-jalali', purposeFa: 'تاریخ جلالی — تبدیل و فرمت', category: 'بک‌اند' },
]
