// ============================================================================
//  Seed script — Iranian Insurance Company Project Management System
//  Populates SQLite DB with realistic Persian/Farsi data.
//  Idempotent: uses upsert / check-before-insert patterns.
//  Run: bunx tsx prisma/seed.ts
// ============================================================================

import { PrismaClient } from '@prisma/client'
import { createHash } from 'crypto'

const db = new PrismaClient()

// ---------------------------------------------------------------------------
// Password Hashing Helper (SHA-256 — must match src/lib/auth.ts)
// ---------------------------------------------------------------------------

function hashPasswordSync(password: string): string {
  return createHash('sha256').update(password).digest('hex')
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

// 1405/01/01 = 2026-03-21 (Jalali New Year → Gregorian)
const BASE_GREGORIAN = new Date(2026, 2, 21)

function jalaliMonthStart(jm: number): Date {
  let days = 0
  for (let m = 1; m < jm; m++) {
    days += m <= 6 ? 31 : 30
  }
  const d = new Date(BASE_GREGORIAN)
  d.setDate(d.getDate() + days)
  return d
}

function jalaliDate(jm: number, jd: number): Date {
  let days = 0
  for (let m = 1; m < jm; m++) {
    days += m <= 6 ? 31 : 30
  }
  days += jd - 1
  const d = new Date(BASE_GREGORIAN)
  d.setDate(d.getDate() + days)
  return d
}

function daysBetween(start: Date, end: Date): number {
  return Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24))
}

function addDays(d: Date, n: number): Date {
  const r = new Date(d)
  r.setDate(r.getDate() + n)
  return r
}

// ---------------------------------------------------------------------------
// Main seed
// ---------------------------------------------------------------------------
async function main() {
  console.log('🌱 Seeding database...\n')

  // ========================================================================
  // 0. StatusDictionary
  // ========================================================================
  console.log('0  Seeding StatusDictionary...')

  // Schema has statusCode @unique, so we suffix with entity type
  const statusDefs = [
    { statusCode: 'NOT_STARTED_PROG', statusName: 'شروع نشده', entityType: 'PROGRAM', description: 'برنامه هنوز آغاز نشده' },
    { statusCode: 'IN_PROGRESS_PROG', statusName: 'در حال اجرا', entityType: 'PROGRAM', description: 'برنامه در حال انجام است' },
    { statusCode: 'COMPLETED_PROG',   statusName: 'تکمیل شده',  entityType: 'PROGRAM', description: 'برنامه به پایان رسیده' },
    { statusCode: 'DELAYED_PROG',     statusName: 'تأخیر',       entityType: 'PROGRAM', description: 'برنامه با تأخیر مواجه است' },
    { statusCode: 'ON_HOLD_PROG',     statusName: 'متوقف',      entityType: 'PROGRAM', description: 'برنامه موقتاً متوقف شده' },
    { statusCode: 'CANCELLED_PROG',   statusName: 'لغو شده',    entityType: 'PROGRAM', description: 'برنامه لغو شده است' },
    { statusCode: 'NOT_STARTED_ACT',  statusName: 'شروع نشده', entityType: 'ACTIVITY', description: 'فعالیت هنوز آغاز نشده' },
    { statusCode: 'IN_PROGRESS_ACT',  statusName: 'در حال اجرا', entityType: 'ACTIVITY', description: 'فعالیت در حال انجام است' },
    { statusCode: 'COMPLETED_ACT',    statusName: 'تکمیل شده',  entityType: 'ACTIVITY', description: 'فعالیت به پایان رسیده' },
    { statusCode: 'DELAYED_ACT',      statusName: 'تأخیر',       entityType: 'ACTIVITY', description: 'فعالیت با تأخیر مواجه است' },
    { statusCode: 'ON_HOLD_ACT',      statusName: 'متوقف',      entityType: 'ACTIVITY', description: 'فعالیت موقتاً متوقف شده' },
    { statusCode: 'CANCELLED_ACT',    statusName: 'لغو شده',    entityType: 'ACTIVITY', description: 'فعالیت لغو شده است' },
  ]

  for (const s of statusDefs) {
    await db.statusDictionary.upsert({
      where: { statusCode: s.statusCode },
      update: { statusName: s.statusName, description: s.description, entityType: s.entityType },
      create: s,
    })
  }

  const statuses = await db.statusDictionary.findMany()
  const progStatusMap: Record<string, number> = {}
  const actStatusMap: Record<string, number> = {}
  for (const s of statuses) {
    if (s.entityType === 'PROGRAM') progStatusMap[s.statusCode.replace('_PROG', '')] = s.statusId
    if (s.entityType === 'ACTIVITY') actStatusMap[s.statusCode.replace('_ACT', '')] = s.statusId
  }

  console.log(`   ✅ ${statuses.length} statuses created`)

  // ========================================================================
  // 1. FiscalYear
  // ========================================================================
  console.log('1  Seeding FiscalYear...')

  const fy1405 = await db.fiscalYear.upsert({
    where: { yearCode: '1405' },
    update: {},
    create: {
      yearCode: '1405',
      startDate: new Date('2026-03-21'),
      endDate: new Date('2027-03-20'),
      isActive: true,
    },
  })

  console.log(`   ✅ FiscalYear 1405 (id=${fy1405.fiscalYearId})`)

  // ========================================================================
  // 2. MeasurementPeriod
  // ========================================================================
  console.log('2  Seeding MeasurementPeriod...')

  const periods = [
    { periodCode: 'MONTHLY',    periodName: 'ماهانه',   monthCount: 1 },
    { periodCode: 'QUARTERLY',  periodName: 'سه ماهه',  monthCount: 3 },
    { periodCode: 'SEMIANNUAL', periodName: 'شش ماهه',  monthCount: 6 },
    { periodCode: 'ANNUAL',     periodName: 'سالانه',   monthCount: 12 },
  ]

  for (const p of periods) {
    await db.measurementPeriod.upsert({
      where: { periodCode: p.periodCode },
      update: { periodName: p.periodName, monthCount: p.monthCount },
      create: p,
    })
  }

  const mpAll = await db.measurementPeriod.findMany()
  console.log(`   ✅ ${mpAll.length} measurement periods`)

  // ========================================================================
  // 3. Organization tree
  // ========================================================================
  console.log('3  Seeding Organization tree...')

  // 3a. Root company
  const company = await db.organization.upsert({
    where: { organizationCode: 'CO-0' },
    update: {},
    create: {
      organizationCode: 'CO-0',
      organizationName: 'شرکت بیمه',
      organizationType: 'COMPANY',
      hierarchyLevel: 0,
      hierarchyPath: '/',
      sortOrder: 0,
    },
  })

  // 3b. Eight deputies
  const deputyNames = [
    'معاونت توسعه بازار و شبکه فروش',
    'معاونت فنی بیمه های اموال',
    'مرکز فناوری و نوآوری',
    'معاونت برنامه ریزی و توسعه',
    'معاونت فنی بیمه های اشخاص و مسئولیت',
    'معاونت مالی و اقتصادی',
    'معاونت توسعه پشتیبانی و توسعه منابع انسانی',
    'مدیریت های مستقل',
  ]

  const deputies: { name: string; org: { organizationId: number; parentOrganizationId: number | null } }[] = []
  for (let i = 0; i < deputyNames.length; i++) {
    const code = `DEP-${String(i + 1).padStart(2, '0')}`
    const org = await db.organization.upsert({
      where: { organizationCode: code },
      update: {},
      create: {
        organizationCode: code,
        organizationName: deputyNames[i],
        organizationType: 'DEPUTY',
        parentOrganizationId: company.organizationId,
        hierarchyLevel: 1,
        sortOrder: i + 1,
      },
    })
    deputies.push({ name: deputyNames[i], org })
  }

  // 3c. Twenty-eight managements (from seed.sql mapping)
  const mgmtDeputyMap: [string, string][] = [
    ['امور شعب و نمایندگان', 'معاونت توسعه بازار و شبکه فروش'],
    ['بازاریابی و مناقصات', 'معاونت توسعه بازار و شبکه فروش'],
    ['بیمه های باربری، هواپیما و کشتی', 'معاونت فنی بیمه های اموال'],
    ['بیمه های اتومبیل', 'معاونت فنی بیمه های اموال'],
    ['بیمه های مهندسی و انرژی', 'معاونت فنی بیمه های اموال'],
    ['بیمه های آتش سوزی', 'معاونت فنی بیمه های اموال'],
    ['فناوری اطلاعات', 'مرکز فناوری و نوآوری'],
    ['کسب و کارهای نوین', 'مرکز فناوری و نوآوری'],
    ['طرح و برنامه', 'معاونت برنامه ریزی و توسعه'],
    ['تشکیلات و روشها', 'معاونت برنامه ریزی و توسعه'],
    ['مسئولیت و طرح های خاص', 'معاونت فنی بیمه های اشخاص و مسئولیت'],
    ['بیمه های عمر، حوادث و درمان', 'معاونت فنی بیمه های اشخاص و مسئولیت'],
    ['بیمه های عمر و سرمایه گذاری', 'معاونت فنی بیمه های اشخاص و مسئولیت'],
    ['امور مالی', 'معاونت مالی و اقتصادی'],
    ['مدیریت سرمایه گذاری', 'معاونت مالی و اقتصادی'],
    ['امور مشتریان', 'معاونت توسعه پشتیبانی و توسعه منابع انسانی'],
    ['روابط عمومی و ارتباطات', 'معاونت توسعه پشتیبانی و توسعه منابع انسانی'],
    ['منابع انسانی', 'معاونت توسعه پشتیبانی و توسعه منابع انسانی'],
    ['آموزش', 'معاونت توسعه پشتیبانی و توسعه منابع انسانی'],
    ['پشتیبانی', 'معاونت توسعه پشتیبانی و توسعه منابع انسانی'],
    ['حقوقی و امور قراردادها', 'مدیریت های مستقل'],
    ['حراست', 'مدیریت های مستقل'],
    ['مبارزه با پولشویی و تامین مالی تروریسم', 'مدیریت های مستقل'],
    ['مرکز بانک - بیمه', 'مدیریت های مستقل'],
    ['حسابرسی داخلی', 'مدیریت های مستقل'],
    ['ریسک و اکچوئری', 'مدیریت های مستقل'],
    ['بازرسی و پیگیریهای ویژه', 'مدیریت های مستقل'],
    ['بیمه های اتکائی و بین الملل', 'مدیریت های مستقل'],
  ]

  const managements: { name: string; org: { organizationId: number; parentOrganizationId: number | null; hierarchyPath: string | null } }[] = []
  for (let i = 0; i < mgmtDeputyMap.length; i++) {
    const [mgmtName, depName] = mgmtDeputyMap[i]
    const parentDep = deputies.find(d => d.name === depName)!
    const code = `MNG-${String(i + 1).padStart(3, '0')}`
    const org = await db.organization.upsert({
      where: { organizationCode: code },
      update: {},
      create: {
        organizationCode: code,
        organizationName: mgmtName,
        organizationType: 'MANAGEMENT',
        parentOrganizationId: parentDep.org.organizationId,
        hierarchyLevel: 2,
        sortOrder: i + 1,
      },
    })
    managements.push({ name: mgmtName, org })
  }

  // 3d. Materialize hierarchy paths
  await db.organization.update({
    where: { organizationId: company.organizationId },
    data: { hierarchyPath: '/' },
  })
  for (const d of deputies) {
    await db.organization.update({
      where: { organizationId: d.org.organizationId },
      data: { hierarchyPath: `/${company.organizationId}/` },
    })
  }
  for (const m of managements) {
    const parent = await db.organization.findFirst({
      where: { organizationId: m.org.parentOrganizationId! },
    })
    await db.organization.update({
      where: { organizationId: m.org.organizationId },
      data: { hierarchyPath: `${parent!.hierarchyPath}${parent!.organizationId}/` },
    })
  }

  const orgCount = await db.organization.count()
  console.log(`   ✅ ${orgCount} organizations (1 company + ${deputies.length} deputies + ${managements.length} managements)`)

  // ========================================================================
  // 4. OrganizationAlias
  // ========================================================================
  console.log('4  Seeding OrganizationAlias...')

  const aliasDefs: [string, string, string][] = [
    // [canonicalName, aliasName, aliasType]
    ['امور شعب و نمایندگان', 'امور شعب', 'ALIAS'],
    ['امور شعب و نمایندگان', 'معاونت توسعه بازار', 'ALIAS'],
    ['بازاریابی و مناقصات', 'بازاریابی', 'ALIAS'],
    ['بازاریابی و مناقصات', 'معاونت توسعه بازار', 'ALIAS'],
    ['بیمه های باربری، هواپیما و کشتی', 'باربری', 'ABBREVIATION'],
    ['بیمه های اتومبیل', 'اتومبیل', 'ABBREVIATION'],
    ['بیمه های اتومبیل', 'فنی اتومبیل', 'ALIAS'],
    ['بیمه های مهندسی و انرژی', 'مهندسی', 'ABBREVIATION'],
    ['مسئولیت و طرح های خاص', 'مسئولیت', 'ABBREVIATION'],
    ['بیمه های آتش سوزی', 'آتش سوزی', 'ABBREVIATION'],
    ['حقوقی و امور قراردادها', 'حقوقی', 'ABBREVIATION'],
    ['حقوقی و امور قراردادها', 'امور حقوقی و قرارداد ها', 'ALIAS'],
    ['مبارزه با پولشویی و تامین مالی تروریسم', 'پولشویی', 'ABBREVIATION'],
    ['مبارزه با پولشویی و تامین مالی تروریسم', 'مبارزه با پولشویی تامین مالی و تروریسم', 'ALIAS'],
    ['مرکز بانک - بیمه', 'بانک بیمه', 'ABBREVIATION'],
    ['حسابرسی داخلی', 'حسابرسی', 'ABBREVIATION'],
    ['حسابرسی داخلی', 'مدیریت حسابرسی داخلی و تطبیق مقررات', 'LEGACY'],
    ['ریسک و اکچوئری', 'ریسک', 'ABBREVIATION'],
    ['ریسک و اکچوئری', 'مدیریت ریسک', 'LEGACY'],
    ['فناوری اطلاعات', 'فاوا', 'ABBREVIATION'],
    ['فناوری اطلاعات', 'آی تی', 'ABBREVIATION'],
    ['فناوری اطلاعات', 'IT', 'ABBREVIATION'],
    ['فناوری اطلاعات', 'مدیریت فناوری اطلاعات', 'LEGACY'],
    ['فناوری اطلاعات', 'فن آوری اطلاعات', 'TYPO'],
    ['فناوری اطلاعات', 'مرکز نوآوری', 'ALIAS'],
    ['کسب و کارهای نوین', 'کسب و کار', 'ABBREVIATION'],
    ['طرح و برنامه', 'مدیرت طرح و برنامه', 'TYPO'],
    ['طرح و برنامه', 'طرح برنامه', 'ABBREVIATION'],
    ['تشکیلات و روشها', 'مدیرت تشکیلات و روش ها', 'TYPO'],
    ['بیمه های عمر، حوادث و درمان', 'درمان', 'ABBREVIATION'],
    ['بیمه های عمر، حوادث و درمان', 'مدیریت درمان', 'LEGACY'],
    ['بیمه های عمر، حوادث و درمان', 'درمان،عمر و حوادث', 'ALIAS'],
    ['بیمه های عمر و سرمایه گذاری', 'عمر و سرمایه گذاری', 'ABBREVIATION'],
    ['بیمه های عمر و سرمایه گذاری', 'مدیریت عمر و سرمایه گذاری', 'LEGACY'],
    ['امور مالی', 'مالی', 'ABBREVIATION'],
    ['مدیریت سرمایه گذاری', 'سرمایه گذاری', 'ABBREVIATION'],
    ['منابع انسانی', 'سرمایه انسانی', 'ALIAS'],
    ['آموزش', 'اموزش', 'TYPO'],
    ['آموزش', 'اداره آموزش', 'LEGACY'],
    ['بازرسی و پیگیریهای ویژه', 'بازرسی', 'ABBREVIATION'],
    ['بازرسی و پیگیریهای ویژه', 'بازرسی ویژه و پیگیری', 'ALIAS'],
    ['بیمه های اتکائی و بین الملل', 'اتکائی', 'ABBREVIATION'],
    ['بیمه های اتکائی و بین الملل', 'اتکایی', 'TYPO'],
    ['روابط عمومی و ارتباطات', 'روابط عمومی', 'ABBREVIATION'],
    ['روابط عمومی و ارتباطات', 'مدیریت روابط عمومی', 'LEGACY'],
  ]

  let aliasCount = 0
  for (const [canonicalName, aliasName, aliasType] of aliasDefs) {
    const mgmt = managements.find(m => m.name === canonicalName)
    if (!mgmt) continue
    try {
      await db.organizationAlias.upsert({
        where: { organizationId_aliasName: { organizationId: mgmt.org.organizationId, aliasName } },
        update: {},
        create: {
          organizationId: mgmt.org.organizationId,
          aliasName,
          aliasType,
          source: 'نام نظیر مدیریت ها.xlsx',
          confidenceScore: 1.0,
        },
      })
      aliasCount++
    } catch (_e) {
      // skip duplicates
    }
  }

  console.log(`   ✅ ${aliasCount} organization aliases`)

  // ========================================================================
  // 5. DictionaryTerm (mirror aliases)
  // ========================================================================
  console.log('5  Seeding DictionaryTerm...')

  // Delete existing for idempotency
  await db.dictionaryTerm.deleteMany({})

  let dictCount = 0
  const allAliases = await db.organizationAlias.findMany()
  for (const alias of allAliases) {
    const org = await db.organization.findUnique({ where: { organizationId: alias.organizationId } })
    if (!org) continue
    await db.dictionaryTerm.create({
      data: {
        entityType: 'UNIT',
        canonicalId: org.organizationId,
        originalTerm: alias.aliasName,
        normalizedTerm: org.organizationName,
        termType: alias.aliasType,
        source: alias.source,
        confidence: alias.confidenceScore,
      },
    })
    dictCount++
  }

  console.log(`   ✅ ${dictCount} dictionary terms`)

  // ========================================================================
  // 6. Users
  // ========================================================================
  console.log('6  Seeding Users...')

  function mgmtOrgId(name: string): number {
    return managements.find(m => m.name === name)!.org.organizationId
  }

  const userDefs = [
    { username: 'admin',   fullName: 'مدیر سیستم',           role: 'SUPER_ADMIN',        orgId: company.organizationId,  email: 'admin@insurance.ir',   password: 'admin123' },
    { username: 'deputy1', fullName: 'معاون برنامه‌ریزی',     role: 'DEPUTY_MANAGER',     orgId: deputies[3].org.organizationId, email: 'deputy1@insurance.ir', password: 'deputy123' },
    { username: 'manager1',fullName: 'مدیر فناوری اطلاعات',   role: 'MANAGEMENT_MANAGER', orgId: mgmtOrgId('فناوری اطلاعات'),  email: 'manager1@insurance.ir', password: 'manager123' },
    { username: 'pm1',     fullName: 'مدیر پروژه دیجیتال',    role: 'PROJECT_MANAGER',   orgId: mgmtOrgId('فناوری اطلاعات'),  email: 'pm1@insurance.ir',     password: 'pm123' },
    { username: 'viewer',  fullName: 'کاربر مشاهده‌گر',       role: 'VIEWER',            orgId: mgmtOrgId('طرح و برنامه'), email: 'viewer@insurance.ir',  password: 'viewer123' },
  ]

  for (const u of userDefs) {
    const pwHash = hashPasswordSync(u.password)
    await db.user.upsert({
      where: { username: u.username },
      update: { fullName: u.fullName, role: u.role, organizationId: u.orgId, email: u.email, passwordHash: pwHash },
      create: {
        username: u.username,
        fullName: u.fullName,
        role: u.role,
        organizationId: u.orgId,
        email: u.email,
        passwordHash: pwHash,
      },
    })
  }

  const users = await db.user.findMany()
  const adminUser = users.find(u => u.username === 'admin')!
  const pmUser = users.find(u => u.username === 'pm1')!

  console.log(`   ✅ ${users.length} users`)

  // ========================================================================
  // 7. Programs
  // ========================================================================
  console.log('7  Seeding Programs...')

  function mgmtId(name: string): number {
    return managements.find(m => m.name === name)!.org.organizationId
  }

  interface ProgramDef {
    code: string
    name: string
    owner: string
    status: string
    progress: number
    weight: number
    startM: number
    endM: number
    goal: string
    priority: number
  }

  const programDefs: ProgramDef[] = [
    { code: 'PRG-001', name: 'تحول دیجیتال سامانه بیمه', owner: 'فناوری اطلاعات', status: 'IN_PROGRESS', progress: 35, weight: 8.5, startM: 1, endM: 12, goal: 'دیجیتالی کردن فرآیندهای کلیدی بیمه', priority: 1 },
    { code: 'PRG-002', name: 'توسعه پورتال مشتریان', owner: 'فناوری اطلاعات', status: 'IN_PROGRESS', progress: 55, weight: 6.0, startM: 1, endM: 9, goal: 'ایجاد پورتال خودسرویس برای مشتریان', priority: 2 },
    { code: 'PRG-003', name: 'پیاده‌سازی سامانه CRM', owner: 'فناوری اطلاعات', status: 'IN_PROGRESS', progress: 20, weight: 7.0, startM: 3, endM: 12, goal: 'پیاده‌سازی سامانه مدیریت ارتباط با مشتری', priority: 2 },
    { code: 'PRG-004', name: 'بهینه‌سازی فرآیند صدور بیمه‌نامه', owner: 'بیمه های اتومبیل', status: 'IN_PROGRESS', progress: 42, weight: 5.5, startM: 1, endM: 8, goal: 'کاهش زمان صدور بیمه‌نامه از ۳ روز به ۲ ساعت', priority: 1 },
    { code: 'PRG-005', name: 'توسعه اپلیکیشن موبایل', owner: 'فناوری اطلاعات', status: 'IN_PROGRESS', progress: 60, weight: 5.0, startM: 1, endM: 7, goal: 'ارائه خدمات بیمه‌ای از طریق اپلیکیشن موبایل', priority: 3 },
    { code: 'PRG-006', name: 'سامانه مدیریت ریسک', owner: 'ریسک و اکچوئری', status: 'IN_PROGRESS', progress: 15, weight: 9.0, startM: 4, endM: 12, goal: 'سامانه یکپارچه شناسایی و مدیریت ریسک', priority: 1 },
    { code: 'PRG-007', name: 'پروژه داده‌محورسازی', owner: 'فناوری اطلاعات', status: 'IN_PROGRESS', progress: 28, weight: 7.5, startM: 2, endM: 11, goal: 'ایجاد انبار داده و داشبوردهای تحلیلی', priority: 2 },
    { code: 'PRG-008', name: 'بهبود زیرساخت شبکه', owner: 'پشتیبانی', status: 'IN_PROGRESS', progress: 45, weight: 4.0, startM: 1, endM: 6, goal: 'ارتقا و بهبود زیرساخت شبکه و سرورها', priority: 3 },
    { code: 'PRG-009', name: 'توسعه سامانه حسابداری', owner: 'امور مالی', status: 'DELAYED', progress: 30, weight: 6.5, startM: 1, endM: 10, goal: 'نوسازی سامانه حسابداری و تطبیق با استانداردهای جدید', priority: 2 },
    { code: 'PRG-010', name: 'سامانه مدیریت منابع انسانی', owner: 'منابع انسانی', status: 'IN_PROGRESS', progress: 50, weight: 4.5, startM: 1, endM: 8, goal: 'سامانه جامع مدیریت منابع انسانی و حقوق و دستمزد', priority: 3 },
    { code: 'PRG-011', name: 'پروژه امنیت سایبری', owner: 'فناوری اطلاعات', status: 'IN_PROGRESS', progress: 18, weight: 10.0, startM: 3, endM: 12, goal: 'تقویت امنیت سایبری و تطبیق با الزامات بانک مرکزی', priority: 1 },
    { code: 'PRG-012', name: 'توسعه سیستم اتوماسیون اداری', owner: 'فناوری اطلاعات', status: 'ON_HOLD', progress: 10, weight: 3.5, startM: 6, endM: 12, goal: 'اتوماسیون فرآیندهای اداری و مکاتبات', priority: 4 },
    { code: 'PRG-013', name: 'سامانه هوش تجاری BI', owner: 'فناوری اطلاعات', status: 'NOT_STARTED', progress: 0, weight: 6.0, startM: 7, endM: 12, goal: 'پیاده‌سازی داشبوردهای هوش تجاری برای تصمیم‌گیری', priority: 2 },
    { code: 'PRG-014', name: 'پروژه یکپارچه‌سازی سیستم‌ها', owner: 'فناوری اطلاعات', status: 'IN_PROGRESS', progress: 25, weight: 8.0, startM: 2, endM: 12, goal: 'یکپارچه‌سازی سیستم‌های مختلف بیمه از طریق API', priority: 1 },
    { code: 'PRG-015', name: 'سامانه مدیریت اسناد', owner: 'حقوقی و امور قراردادها', status: 'IN_PROGRESS', progress: 38, weight: 3.0, startM: 1, endM: 9, goal: 'سامانه الکترونیکی مدیریت اسناد و قراردادها', priority: 3 },
    { code: 'PRG-016', name: 'توسعه کانال فروش آنلاین', owner: 'بازاریابی و مناقصات', status: 'IN_PROGRESS', progress: 48, weight: 5.5, startM: 1, endM: 7, goal: 'ایجاد زیرساخت فروش آنلاین بیمه‌نامه', priority: 2 },
    { code: 'PRG-017', name: 'سامانه ارزیابی عملکرد سازمانی', owner: 'طرح و برنامه', status: 'COMPLETED', progress: 100, weight: 2.5, startM: 1, endM: 4, goal: 'سامانه ارزیابی عملکرد و تدوین شاخص‌ها', priority: 4 },
    { code: 'PRG-018', name: 'برنامه آموزش مستمر کارکنان', owner: 'آموزش', status: 'IN_PROGRESS', progress: 65, weight: 3.0, startM: 1, endM: 12, goal: 'برنامه جامع آموزش و ارتقای مهارت کارکنان', priority: 3 },
  ]

  const createdPrograms: { programId: number; programCode: string; progressPercent: number; plannedStartDate: Date | null; plannedEndDate: Date | null; _def: ProgramDef }[] = []
  for (const p of programDefs) {
    const statusId = progStatusMap[p.status]
    const start = jalaliMonthStart(p.startM)
    const end = addDays(jalaliMonthStart(p.endM + 1), -1) // last day of end month
    const duration = daysBetween(start, end)

    const program = await db.program.upsert({
      where: { programCode: p.code },
      update: {
        programName: p.name,
        ownerUnitId: mgmtId(p.owner),
        fiscalYearId: fy1405.fiscalYearId,
        statusId,
        progressPercent: p.progress,
        overallWeight: p.weight,
        plannedStartDate: start,
        plannedEndDate: end,
        plannedDurationDays: duration,
        priority: p.priority,
        goal: p.goal,
        createdBy: adminUser.userId,
      },
      create: {
        programCode: p.code,
        programName: p.name,
        ownerUnitId: mgmtId(p.owner),
        fiscalYearId: fy1405.fiscalYearId,
        statusId,
        progressPercent: p.progress,
        overallWeight: p.weight,
        plannedStartDate: start,
        plannedEndDate: end,
        plannedDurationDays: duration,
        priority: p.priority,
        goal: p.goal,
        createdBy: adminUser.userId,
      },
    })
    createdPrograms.push({ ...program, _def: p })
  }

  console.log(`   ✅ ${createdPrograms.length} programs`)

  // ========================================================================
  // 8. Activities (per program)
  // ========================================================================
  console.log('8  Seeding Activities...')

  interface ActTemplate {
    name: string
    type: 'PHASE' | 'TASK' | 'MILESTONE'
    weight: number
    progress: number
    startMonth: number
    endMonth: number
    isMilestone?: boolean
    children?: ActTemplate[]
  }

  const activityTemplatesByProgram: Record<string, ActTemplate[]> = {
    'PRG-001': [
      { name: 'فاز یک: زیرساخت و معماری', type: 'PHASE', weight: 30, progress: 60, startMonth: 1, endMonth: 4, children: [
        { name: 'طراحی معماری سیستم', type: 'TASK', weight: 10, progress: 100, startMonth: 1, endMonth: 2 },
        { name: 'راه‌اندازی زیرساخت ابری', type: 'TASK', weight: 10, progress: 80, startMonth: 2, endMonth: 3 },
        { name: 'مایلستون: آماده‌سازی زیرساخت', type: 'MILESTONE', weight: 10, progress: 60, startMonth: 4, endMonth: 4, isMilestone: true },
      ]},
      { name: 'فاز دو: توسعه ماژول‌ها', type: 'PHASE', weight: 40, progress: 25, startMonth: 4, endMonth: 9, children: [
        { name: 'توسعه ماژول صدور آنلاین', type: 'TASK', weight: 15, progress: 40, startMonth: 4, endMonth: 6 },
        { name: 'توسعه ماژول پرداخت', type: 'TASK', weight: 15, progress: 20, startMonth: 5, endMonth: 8 },
        { name: 'توسعه ماژول گزارش‌گیری', type: 'TASK', weight: 10, progress: 10, startMonth: 7, endMonth: 9 },
      ]},
      { name: 'فاز سه: تست و استقرار', type: 'PHASE', weight: 30, progress: 0, startMonth: 9, endMonth: 12, children: [
        { name: 'تست یکپارچگی', type: 'TASK', weight: 15, progress: 0, startMonth: 9, endMonth: 10 },
        { name: 'آموزش کاربران', type: 'TASK', weight: 5, progress: 0, startMonth: 10, endMonth: 11 },
        { name: 'مایلستون: بهره‌برداری', type: 'MILESTONE', weight: 10, progress: 0, startMonth: 12, endMonth: 12, isMilestone: true },
      ]},
    ],
    'PRG-002': [
      { name: 'تحلیل نیازمندی‌ها', type: 'PHASE', weight: 15, progress: 100, startMonth: 1, endMonth: 2, children: [
        { name: 'جمع‌آوری نیازمندی‌ها', type: 'TASK', weight: 8, progress: 100, startMonth: 1, endMonth: 1 },
        { name: 'تدوین سند نیازمندی', type: 'TASK', weight: 7, progress: 100, startMonth: 1, endMonth: 2 },
      ]},
      { name: 'طراحی و توسعه', type: 'PHASE', weight: 50, progress: 65, startMonth: 2, endMonth: 6, children: [
        { name: 'طراحی رابط کاربری', type: 'TASK', weight: 15, progress: 100, startMonth: 2, endMonth: 3 },
        { name: 'توسعه فرانت‌اند', type: 'TASK', weight: 20, progress: 70, startMonth: 3, endMonth: 5 },
        { name: 'توسعه بک‌اند', type: 'TASK', weight: 15, progress: 50, startMonth: 3, endMonth: 6 },
      ]},
      { name: 'تست و رهاسازی', type: 'PHASE', weight: 35, progress: 20, startMonth: 6, endMonth: 9, children: [
        { name: 'تست عملکردی', type: 'TASK', weight: 15, progress: 30, startMonth: 6, endMonth: 7 },
        { name: 'تست امنیتی', type: 'TASK', weight: 10, progress: 10, startMonth: 7, endMonth: 8 },
        { name: 'مایلستون: رهاسازی نسخه اول', type: 'MILESTONE', weight: 10, progress: 0, startMonth: 9, endMonth: 9, isMilestone: true },
      ]},
    ],
    'PRG-003': [
      { name: 'انتخاب و ارزیابی نرم‌افزار CRM', type: 'PHASE', weight: 20, progress: 80, startMonth: 3, endMonth: 4, children: [
        { name: 'ارزیابی گزینه‌ها', type: 'TASK', weight: 10, progress: 100, startMonth: 3, endMonth: 3 },
        { name: 'انتخاب نهایی', type: 'TASK', weight: 10, progress: 60, startMonth: 4, endMonth: 4 },
      ]},
      { name: 'پیاده‌سازی و سفارشی‌سازی', type: 'PHASE', weight: 50, progress: 10, startMonth: 5, endMonth: 10, children: [
        { name: 'نصب و راه‌اندازی', type: 'TASK', weight: 15, progress: 20, startMonth: 5, endMonth: 6 },
        { name: 'سفارشی‌سازی فرآیندها', type: 'TASK', weight: 20, progress: 5, startMonth: 6, endMonth: 9 },
        { name: 'یکپارچه‌سازی با سیستم‌های موجود', type: 'TASK', weight: 15, progress: 0, startMonth: 8, endMonth: 10 },
      ]},
      { name: 'آموزش و استقرار', type: 'PHASE', weight: 30, progress: 0, startMonth: 10, endMonth: 12, children: [
        { name: 'آموزش کاربران کلیدی', type: 'TASK', weight: 15, progress: 0, startMonth: 10, endMonth: 11 },
        { name: 'مایلستون: بهره‌برداری کامل', type: 'MILESTONE', weight: 15, progress: 0, startMonth: 12, endMonth: 12, isMilestone: true },
      ]},
    ],
    'PRG-004': [
      { name: 'تحلیل فرآیند فعلی', type: 'TASK', weight: 15, progress: 100, startMonth: 1, endMonth: 2 },
      { name: 'بازطراحی فرآیند', type: 'TASK', weight: 20, progress: 80, startMonth: 2, endMonth: 4 },
      { name: 'توسعه سامانه جدید', type: 'TASK', weight: 35, progress: 40, startMonth: 3, endMonth: 7 },
      { name: 'مایلستون: آغاز آزمایشی', type: 'MILESTONE', weight: 15, progress: 20, startMonth: 6, endMonth: 6, isMilestone: true },
      { name: 'استقرار و آموزش', type: 'TASK', weight: 15, progress: 0, startMonth: 7, endMonth: 8 },
    ],
    'PRG-005': [
      { name: 'طراحی UX/UI', type: 'PHASE', weight: 20, progress: 100, startMonth: 1, endMonth: 2, children: [
        { name: 'طراحی وایرفریم', type: 'TASK', weight: 10, progress: 100, startMonth: 1, endMonth: 1 },
        { name: 'طراحی نهایی رابط کاربری', type: 'TASK', weight: 10, progress: 100, startMonth: 2, endMonth: 2 },
      ]},
      { name: 'توسعه اپلیکیشن', type: 'PHASE', weight: 50, progress: 70, startMonth: 2, endMonth: 5, children: [
        { name: 'توسعه اندروید', type: 'TASK', weight: 20, progress: 80, startMonth: 2, endMonth: 4 },
        { name: 'توسعه iOS', type: 'TASK', weight: 20, progress: 65, startMonth: 3, endMonth: 5 },
        { name: 'توسعه API موبایل', type: 'TASK', weight: 10, progress: 90, startMonth: 2, endMonth: 4 },
      ]},
      { name: 'مایلستون: انتشار نسخه اول', type: 'MILESTONE', weight: 30, progress: 50, startMonth: 6, endMonth: 7, isMilestone: true },
    ],
    'PRG-006': [
      { name: 'شناسایی ریسک‌ها', type: 'TASK', weight: 20, progress: 30, startMonth: 4, endMonth: 6 },
      { name: 'توسعه مدل ارزیابی', type: 'TASK', weight: 30, progress: 10, startMonth: 6, endMonth: 9 },
      { name: 'پیاده‌سازی سامانه', type: 'TASK', weight: 30, progress: 5, startMonth: 8, endMonth: 11 },
      { name: 'مایلستون: بهره‌برداری', type: 'MILESTONE', weight: 20, progress: 0, startMonth: 12, endMonth: 12, isMilestone: true },
    ],
    'PRG-007': [
      { name: 'طراحی انبار داده', type: 'TASK', weight: 25, progress: 40, startMonth: 2, endMonth: 5 },
      { name: 'ETL و پاکسازی داده', type: 'TASK', weight: 25, progress: 20, startMonth: 4, endMonth: 8 },
      { name: 'ساخت داشبوردها', type: 'TASK', weight: 25, progress: 10, startMonth: 7, endMonth: 10 },
      { name: 'مایلستون: تحویل داشبوردها', type: 'MILESTONE', weight: 25, progress: 0, startMonth: 11, endMonth: 11, isMilestone: true },
    ],
    'PRG-008': [
      { name: 'ارزیابی زیرساخت فعلی', type: 'TASK', weight: 15, progress: 100, startMonth: 1, endMonth: 1 },
      { name: 'ارتقا سرورها', type: 'TASK', weight: 30, progress: 60, startMonth: 2, endMonth: 4 },
      { name: 'بهبود شبکه', type: 'TASK', weight: 30, progress: 50, startMonth: 3, endMonth: 5 },
      { name: 'مایلستون: تکمیل ارتقا', type: 'MILESTONE', weight: 25, progress: 20, startMonth: 6, endMonth: 6, isMilestone: true },
    ],
    'PRG-009': [
      { name: 'تحلیل نیازمندی‌های حسابداری', type: 'TASK', weight: 15, progress: 80, startMonth: 1, endMonth: 2 },
      { name: 'انتخاب نرم‌افزار', type: 'TASK', weight: 15, progress: 60, startMonth: 2, endMonth: 3 },
      { name: 'پیاده‌سازی', type: 'TASK', weight: 35, progress: 15, startMonth: 4, endMonth: 8 },
      { name: 'تست و مهاجرت داده', type: 'TASK', weight: 35, progress: 0, startMonth: 8, endMonth: 10 },
    ],
    'PRG-010': [
      { name: 'تحلیل و طراحی', type: 'PHASE', weight: 20, progress: 100, startMonth: 1, endMonth: 2, children: [
        { name: 'جمع‌آوری نیازمندی‌ها', type: 'TASK', weight: 10, progress: 100, startMonth: 1, endMonth: 1 },
        { name: 'طراحی سامانه', type: 'TASK', weight: 10, progress: 100, startMonth: 2, endMonth: 2 },
      ]},
      { name: 'توسعه و پیاده‌سازی', type: 'PHASE', weight: 50, progress: 50, startMonth: 3, endMonth: 6, children: [
        { name: 'ماژول حقوق و دستمزد', type: 'TASK', weight: 20, progress: 70, startMonth: 3, endMonth: 5 },
        { name: 'ماژول جذب و استخدام', type: 'TASK', weight: 15, progress: 40, startMonth: 4, endMonth: 6 },
        { name: 'ماژول ارزیابی عملکرد', type: 'TASK', weight: 15, progress: 30, startMonth: 5, endMonth: 6 },
      ]},
      { name: 'مایلستون: بهره‌برداری', type: 'MILESTONE', weight: 30, progress: 10, startMonth: 7, endMonth: 8, isMilestone: true },
    ],
    'PRG-011': [
      { name: 'ارزیابی امنیت فعلی', type: 'TASK', weight: 15, progress: 40, startMonth: 3, endMonth: 4 },
      { name: 'تدوین خط‌مشی امنیت', type: 'TASK', weight: 15, progress: 20, startMonth: 4, endMonth: 5 },
      { name: 'پیاده‌سازی راهکارهای امنیتی', type: 'TASK', weight: 35, progress: 5, startMonth: 5, endMonth: 9 },
      { name: 'تست نفوذ و پنتست', type: 'TASK', weight: 20, progress: 0, startMonth: 9, endMonth: 10 },
      { name: 'مایلستون: تایید بانک مرکزی', type: 'MILESTONE', weight: 15, progress: 0, startMonth: 12, endMonth: 12, isMilestone: true },
    ],
    'PRG-012': [
      { name: 'تحلیل فرآیندهای اداری', type: 'TASK', weight: 25, progress: 30, startMonth: 6, endMonth: 7 },
      { name: 'توسعه سامانه اتوماسیون', type: 'TASK', weight: 40, progress: 5, startMonth: 7, endMonth: 10 },
      { name: 'آموزش و استقرار', type: 'TASK', weight: 35, progress: 0, startMonth: 10, endMonth: 12 },
    ],
    'PRG-013': [
      { name: 'تحلیل نیازمندی‌های BI', type: 'TASK', weight: 20, progress: 0, startMonth: 7, endMonth: 8 },
      { name: 'طراحی داشبوردها', type: 'TASK', weight: 30, progress: 0, startMonth: 8, endMonth: 10 },
      { name: 'توسعه و تست', type: 'TASK', weight: 30, progress: 0, startMonth: 10, endMonth: 11 },
      { name: 'مایلستون: تحویل', type: 'MILESTONE', weight: 20, progress: 0, startMonth: 12, endMonth: 12, isMilestone: true },
    ],
    'PRG-014': [
      { name: 'طراحی معماری یکپارچه', type: 'TASK', weight: 20, progress: 50, startMonth: 2, endMonth: 4 },
      { name: 'توسعه API Gateway', type: 'TASK', weight: 25, progress: 30, startMonth: 3, endMonth: 6 },
      { name: 'یکپارچه‌سازی با هسته بیمه', type: 'TASK', weight: 25, progress: 15, startMonth: 5, endMonth: 9 },
      { name: 'یکپارچه‌سازی با سامانه مالی', type: 'TASK', weight: 15, progress: 5, startMonth: 7, endMonth: 10 },
      { name: 'مایلستون: یکپارچگی کامل', type: 'MILESTONE', weight: 15, progress: 0, startMonth: 12, endMonth: 12, isMilestone: true },
    ],
    'PRG-015': [
      { name: 'تحلیل و انتخاب نرم‌افزار', type: 'TASK', weight: 20, progress: 80, startMonth: 1, endMonth: 2 },
      { name: 'پیاده‌سازی و سفارشی‌سازی', type: 'TASK', weight: 40, progress: 40, startMonth: 3, endMonth: 6 },
      { name: 'مهاجرت اسناد موجود', type: 'TASK', weight: 20, progress: 15, startMonth: 5, endMonth: 7 },
      { name: 'آموزش و استقرار', type: 'TASK', weight: 20, progress: 0, startMonth: 7, endMonth: 9 },
    ],
    'PRG-016': [
      { name: 'طراحی معماری فروش آنلاین', type: 'TASK', weight: 20, progress: 90, startMonth: 1, endMonth: 2 },
      { name: 'توسعه درگاه پرداخت', type: 'TASK', weight: 25, progress: 70, startMonth: 2, endMonth: 4 },
      { name: 'توسعه رابط کاربری فروش', type: 'TASK', weight: 25, progress: 50, startMonth: 3, endMonth: 5 },
      { name: 'مایلستون: آغاز فروش آنلاین', type: 'MILESTONE', weight: 30, progress: 10, startMonth: 6, endMonth: 7, isMilestone: true },
    ],
    'PRG-017': [
      { name: 'تدوین شاخص‌های عملکرد', type: 'TASK', weight: 30, progress: 100, startMonth: 1, endMonth: 2 },
      { name: 'توسعه سامانه ارزیابی', type: 'TASK', weight: 40, progress: 100, startMonth: 2, endMonth: 3 },
      { name: 'مایلستون: تکمیل پروژه', type: 'MILESTONE', weight: 30, progress: 100, startMonth: 4, endMonth: 4, isMilestone: true },
    ],
    'PRG-018': [
      { name: 'تدوین سند آموزشی', type: 'PHASE', weight: 30, progress: 80, startMonth: 1, endMonth: 3, children: [
        { name: 'طراحی دوره‌ها', type: 'TASK', weight: 15, progress: 100, startMonth: 1, endMonth: 2 },
        { name: 'تولید محتوای آموزشی', type: 'TASK', weight: 15, progress: 70, startMonth: 2, endMonth: 3 },
      ]},
      { name: 'اجرای دوره‌ها', type: 'PHASE', weight: 40, progress: 60, startMonth: 3, endMonth: 10, children: [
        { name: 'دوره‌های فنی', type: 'TASK', weight: 20, progress: 75, startMonth: 3, endMonth: 8 },
        { name: 'دوره‌های مدیریتی', type: 'TASK', weight: 20, progress: 50, startMonth: 4, endMonth: 10 },
      ]},
      { name: 'ارزیابی اثربخشی', type: 'PHASE', weight: 30, progress: 30, startMonth: 6, endMonth: 12, children: [
        { name: 'جمع‌آوری بازخورد', type: 'TASK', weight: 15, progress: 40, startMonth: 6, endMonth: 9 },
        { name: 'مایلستون: گزارش نهایی', type: 'MILESTONE', weight: 15, progress: 0, startMonth: 12, endMonth: 12, isMilestone: true },
      ]},
    ],
  }

  let totalActivities = 0
  const allActivities: { activityId: number; programId: number; parentActivityId: number | null; sequenceNo: number | null; plannedStartDate: Date | null; plannedEndDate: Date | null; progressPercent: number }[] = []

  for (const prog of createdPrograms) {
    const templates = activityTemplatesByProgram[prog.programCode]
    if (!templates) continue

    let seqNo = 1
    // Delete existing activities for this program (for idempotency)
    await db.activity.deleteMany({ where: { programId: prog.programId } })

    for (const tmpl of templates) {
      const start = jalaliDate(tmpl.startMonth, 1)
      const lastDay = tmpl.endMonth <= 6 ? 31 : 30
      const end = jalaliDate(tmpl.endMonth, lastDay)
      const dur = daysBetween(start, end)
      const actStatusCode = tmpl.progress === 100 ? 'COMPLETED' : tmpl.progress > 0 ? 'IN_PROGRESS' : 'NOT_STARTED'

      const activity = await db.activity.create({
        data: {
          programId: prog.programId,
          activityCode: `${prog.programCode}-A${String(seqNo).padStart(2, '0')}`,
          activityName: tmpl.name,
          activityType: tmpl.type,
          sequenceNo: seqNo,
          weight: tmpl.weight,
          weightIsPercent: true,
          plannedStartDate: start,
          plannedEndDate: end,
          durationDays: dur,
          progressPercent: tmpl.progress,
          statusId: actStatusMap[actStatusCode],
          isMilestone: tmpl.isMilestone ?? false,
          createdBy: adminUser.userId,
        },
      })
      allActivities.push(activity)
      totalActivities++
      seqNo++

      // Create children
      if (tmpl.children) {
        for (const child of tmpl.children) {
          const cStart = jalaliDate(child.startMonth, 1)
          const cLastDay = child.endMonth <= 6 ? 31 : 30
          const cEnd = jalaliDate(child.endMonth, cLastDay)
          const cDur = daysBetween(cStart, cEnd)
          const cStatusCode = child.progress === 100 ? 'COMPLETED' : child.progress > 0 ? 'IN_PROGRESS' : 'NOT_STARTED'

          const childAct = await db.activity.create({
            data: {
              programId: prog.programId,
              parentActivityId: activity.activityId,
              activityCode: `${prog.programCode}-A${String(seqNo).padStart(2, '0')}`,
              activityName: child.name,
              activityType: child.type,
              sequenceNo: seqNo,
              weight: child.weight,
              weightIsPercent: true,
              plannedStartDate: cStart,
              plannedEndDate: cEnd,
              durationDays: cDur,
              progressPercent: child.progress,
              statusId: actStatusMap[cStatusCode],
              isMilestone: child.isMilestone ?? false,
              createdBy: adminUser.userId,
            },
          })
          allActivities.push(childAct)
          totalActivities++
          seqNo++
        }
      }
    }
  }

  console.log(`   ✅ ${totalActivities} activities`)

  // ========================================================================
  // 9. ActivityTiming
  // ========================================================================
  console.log('9  Seeding ActivityTiming...')

  let timingCount = 0
  for (const act of allActivities) {
    if (!act.plannedStartDate || !act.plannedEndDate) continue

    const startMs = act.plannedStartDate.getTime()
    const endMs = act.plannedEndDate.getTime()

    for (let m = 1; m <= 12; m++) {
      const monthStart = jalaliMonthStart(m)
      const nextMonthStart = jalaliMonthStart(m + 1)
      if (startMs < nextMonthStart.getTime() && endMs >= monthStart.getTime()) {
        try {
          await db.activityTiming.upsert({
            where: {
              activityId_fiscalYearId_periodMonth: {
                activityId: act.activityId,
                fiscalYearId: fy1405.fiscalYearId,
                periodMonth: m,
              },
            },
            update: { planned: true },
            create: {
              activityId: act.activityId,
              fiscalYearId: fy1405.fiscalYearId,
              periodMonth: m,
              planned: true,
              actual: act.progressPercent === 100,
            },
          })
          timingCount++
        } catch (_e) {
          // skip
        }
      }
    }
  }

  console.log(`   ✅ ${timingCount} activity timing records`)

  // ========================================================================
  // 10. ActivityDependency
  // ========================================================================
  console.log('10 Seeding ActivityDependency...')

  let depCount = 0
  // Group activities by program
  const actsByProgram = new Map<number, typeof allActivities>()
  for (const act of allActivities) {
    if (!actsByProgram.has(act.programId)) actsByProgram.set(act.programId, [])
    actsByProgram.get(act.programId)!.push(act)
  }

  // Delete existing dependencies for idempotency
  await db.activityDependency.deleteMany({})

  for (const [progId, acts] of actsByProgram) {
    // Create FS dependencies between sequential top-level activities
    const topLevel = acts
      .filter(a => a.parentActivityId === null)
      .sort((a, b) => (a.sequenceNo || 0) - (b.sequenceNo || 0))
    for (let i = 0; i < topLevel.length - 1; i++) {
      const pred = topLevel[i]
      const succ = topLevel[i + 1]
      await db.activityDependency.create({
        data: {
          predecessorActivityId: pred.activityId,
          successorActivityId: succ.activityId,
          dependencyType: 'FS',
          lagDays: 0,
          source: 'MANUAL',
        },
      })
      depCount++
    }
  }

  console.log(`   ✅ ${depCount} activity dependencies`)

  // ========================================================================
  // 11. ProgramUnit
  // ========================================================================
  console.log('11 Seeding ProgramUnit...')

  // Delete existing for idempotency
  await db.programUnit.deleteMany({})

  let puCount = 0
  const programUnitDefs: [string, string, string, number][] = [
    ['PRG-001', 'فناوری اطلاعات', 'OWNER', 60],
    ['PRG-001', 'امور مشتریان', 'COLLABORATOR', 20],
    ['PRG-001', 'بازاریابی و مناقصات', 'COLLABORATOR', 20],
    ['PRG-002', 'فناوری اطلاعات', 'OWNER', 50],
    ['PRG-002', 'امور مشتریان', 'COLLABORATOR', 30],
    ['PRG-002', 'بیمه های اتومبیل', 'COLLABORATOR', 20],
    ['PRG-003', 'فناوری اطلاعات', 'OWNER', 40],
    ['PRG-003', 'امور مشتریان', 'COLLABORATOR', 30],
    ['PRG-003', 'بازاریابی و مناقصات', 'COLLABORATOR', 30],
    ['PRG-004', 'بیمه های اتومبیل', 'OWNER', 50],
    ['PRG-004', 'فناوری اطلاعات', 'COLLABORATOR', 30],
    ['PRG-004', 'امور مالی', 'COLLABORATOR', 20],
    ['PRG-005', 'فناوری اطلاعات', 'OWNER', 60],
    ['PRG-005', 'امور مشتریان', 'COLLABORATOR', 40],
    ['PRG-006', 'ریسک و اکچوئری', 'OWNER', 50],
    ['PRG-006', 'فناوری اطلاعات', 'COLLABORATOR', 30],
    ['PRG-006', 'امور مالی', 'COLLABORATOR', 20],
    ['PRG-007', 'فناوری اطلاعات', 'OWNER', 60],
    ['PRG-007', 'طرح و برنامه', 'COLLABORATOR', 20],
    ['PRG-007', 'امور مالی', 'COLLABORATOR', 20],
    ['PRG-011', 'فناوری اطلاعات', 'OWNER', 50],
    ['PRG-011', 'حراست', 'COLLABORATOR', 30],
    ['PRG-011', 'حسابرسی داخلی', 'SUPERVISOR', 20],
    ['PRG-014', 'فناوری اطلاعات', 'OWNER', 40],
    ['PRG-014', 'امور مالی', 'COLLABORATOR', 20],
    ['PRG-014', 'امور مشتریان', 'COLLABORATOR', 20],
    ['PRG-014', 'بیمه های اتومبیل', 'COLLABORATOR', 20],
    ['PRG-016', 'بازاریابی و مناقصات', 'OWNER', 40],
    ['PRG-016', 'فناوری اطلاعات', 'COLLABORATOR', 30],
    ['PRG-016', 'امور مالی', 'COLLABORATOR', 30],
  ]

  for (const [progCode, unitName, roleType, pct] of programUnitDefs) {
    const prog = createdPrograms.find(p => p.programCode === progCode)
    const unit = managements.find(m => m.name === unitName)?.org
    if (!prog || !unit) continue
    try {
      await db.programUnit.create({
        data: {
          programId: prog.programId,
          unitId: unit.organizationId,
          roleType,
          isPrimary: roleType === 'OWNER',
          participationPercent: pct,
        },
      })
      puCount++
    } catch (_e) {
      // skip
    }
  }

  console.log(`   ✅ ${puCount} program-unit associations`)

  // ========================================================================
  // 12. ProgressHistory (S-curve data)
  // ========================================================================
  console.log('12 Seeding ProgressHistory...')

  // Delete existing for idempotency
  await db.progressHistory.deleteMany({})

  let phCount = 0
  const now = new Date()

  for (const prog of createdPrograms) {
    if (prog.progressPercent === 0 && prog._def.status === 'NOT_STARTED') continue

    const start = prog.plannedStartDate
    const end = prog.plannedEndDate
    if (!start || !end) continue

    const totalDays = daysBetween(start, end)
    const numPoints = 6
    const currentProgress = prog.progressPercent

    for (let i = 1; i <= numPoints; i++) {
      const dayOffset = Math.round((totalDays / numPoints) * i)
      const reportDate = addDays(start, Math.min(dayOffset, totalDays))

      // Don't create future report dates
      if (reportDate > now) break

      // S-curve: planned follows a sigmoid, actual slightly lags
      const t = i / numPoints
      const planned = Math.round(100 / (1 + Math.exp(-10 * (t - 0.5))))
      const lag = Math.max(0, Math.round(5 * Math.sin(Math.PI * t) + 3 * t))
      const actual = Math.min(100, Math.max(0, planned - lag))
      const cappedActual = Math.min(actual, currentProgress)

      await db.progressHistory.create({
        data: {
          programId: prog.programId,
          reportDate,
          plannedProgressPercent: planned,
          actualProgressPercent: cappedActual,
          recordedBy: pmUser.userId,
          comment: `گزارش پیشرفت دوره ${i}`,
        },
      })
      phCount++
    }
  }

  console.log(`   ✅ ${phCount} progress history records`)

  // ========================================================================
  // 13. Notifications
  // ========================================================================
  console.log('13 Seeding Notifications...')

  // Delete existing for idempotency
  await db.notification.deleteMany({})

  const notificationDefs = [
    { userId: adminUser.userId, title: 'پروژه جدید ثبت شد', message: 'برنامه تحول دیجیتال سامانه بیمه با موفقیت ثبت شد.', type: 'SUCCESS' as const, entityType: 'PROGRAM' as const },
    { userId: pmUser.userId, title: 'تأخیر در برنامه', message: 'برنامه توسعه سامانه حسابداری با تأخیر مواجه شده است. لطفاً بررسی کنید.', type: 'WARNING' as const, entityType: 'PROGRAM' as const },
    { userId: adminUser.userId, title: 'تکمیل برنامه', message: 'برنامه سامانه ارزیابی عملکرد سازمانی تکمیل شد.', type: 'SUCCESS' as const, entityType: 'PROGRAM' as const },
    { userId: pmUser.userId, title: 'فعالیت به‌روزرسانی شد', message: 'وضعیت فعالیت "طراحی معماری سیستم" به تکمیل شده تغییر کرد.', type: 'INFO' as const, entityType: 'ACTIVITY' as const },
    { userId: adminUser.userId, title: 'گزارش پیشرفت', message: 'گزارش پیشرفت ماهانه آماده بررسی است880', type: 'INFO' as const },
  ]

  for (const n of notificationDefs) {
    await db.notification.create({
      data: {
        userId: n.userId,
        title: n.title,
        message: n.message,
        type: n.type,
        entityType: n.entityType,
        entityId: n.entityType === 'PROGRAM' ? createdPrograms[0]?.programId : allActivities[0]?.activityId,
        isRead: false,
      },
    })
  }

  const notifCount = await db.notification.count()
  console.log(`   ✅ ${notifCount} notifications`)

  // ========================================================================
  // Summary
  // ========================================================================
  console.log('\n' + '='.repeat(60))
  console.log('SEED SUMMARY')
  console.log('='.repeat(60))

  const counts = {
    StatusDictionary: await db.statusDictionary.count(),
    FiscalYear: await db.fiscalYear.count(),
    MeasurementPeriod: await db.measurementPeriod.count(),
    Organization: await db.organization.count(),
    OrganizationAlias: await db.organizationAlias.count(),
    DictionaryTerm: await db.dictionaryTerm.count(),
    User: await db.user.count(),
    Program: await db.program.count(),
    Activity: await db.activity.count(),
    ActivityTiming: await db.activityTiming.count(),
    ActivityDependency: await db.activityDependency.count(),
    ProgramUnit: await db.programUnit.count(),
    ProgressHistory: await db.progressHistory.count(),
    Notification: await db.notification.count(),
  }

  for (const [entity, count] of Object.entries(counts)) {
    console.log(`   ${entity}: ${count}`)
  }

  console.log('\n✅ Seeding complete!')
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e)
    process.exit(1)
  })
  .finally(async () => {
    await db.$disconnect()
  })
