-- ============================================================================
--  Seed data — extracted verbatim from the REAL workbooks:
--    "(v27-1) برنامه عملیاتی های 1405.xlsx" (org sheet + V22)
--    "نام نظیر مدیریت ها.xlsx" (synonym dictionary)
--  Run AFTER schema.sql. Idempotent (ON CONFLICT DO NOTHING).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 0. Reference data: statuses, fiscal year, measurement periods
-- ---------------------------------------------------------------------------
INSERT INTO status_dictionary (status_code, status_name, entity_type, description) VALUES
  ('NOT_STARTED','شروع نشده','PROGRAM','برنامه هنوز آغاز نشده'),
  ('IN_PROGRESS','در حال اجرا','PROGRAM','برنامه در حال انجام است'),
  ('COMPLETED','تکمیل شده','PROGRAM','برنامه به پایان رسیده'),
  ('DELAYED','تأخیر','PROGRAM','برنامه با تأخیر مواجه است'),
  ('ON_HOLD','متوقف','PROGRAM','برنامه موقتاً متوقف شده'),
  ('CANCELLED','لغو شده','PROGRAM','برنامه لغو شده است'),
  ('NOT_STARTED','شروع نشده','ACTIVITY','فعالیت هنوز آغاز نشده'),
  ('IN_PROGRESS','در حال اجرا','ACTIVITY','فعالیت در حال انجام است'),
  ('COMPLETED','تکمیل شده','ACTIVITY','فعالیت به پایان رسیده'),
  ('DELAYED','تأخیر','ACTIVITY','فعالیت با تأخیر مواجه است'),
  ('ON_HOLD','متوقف','ACTIVITY','فعالیت موقتاً متوقف شده'),
  ('CANCELLED','لغو شده','ACTIVITY','فعالیت لغو شده است')
ON CONFLICT (status_code) DO NOTHING;

INSERT INTO fiscal_year (year_code, start_date, end_date, is_active) VALUES
  ('1405', DATE '2026-03-21', DATE '2027-03-20', TRUE)
ON CONFLICT (year_code) DO NOTHING;

INSERT INTO measurement_period (period_code, period_name, month_count) VALUES
  ('MONTHLY',    'ماهانه',   1),
  ('QUARTERLY',  'سه ماهه',  3),
  ('SEMIANNUAL', 'شش ماهه',  6),
  ('ANNUAL',     'سالانه',   12)
ON CONFLICT (period_code) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 1. Organization tree: 1 company -> 8 deputies -> 28 managements
--    Inserted in three separate steps (so each child can resolve its parent),
--    then hierarchy_path is materialized once with a recursive update.
-- ---------------------------------------------------------------------------

-- 1a. Root company
INSERT INTO organization
  (organization_code, organization_name, organization_type,
   parent_organization_id, hierarchy_level, hierarchy_path, sort_order)
SELECT 'CO-0', 'شرکت بیمه', 'COMPANY', NULL, 0, '/', 0
WHERE NOT EXISTS (SELECT 1 FROM organization WHERE organization_code = 'CO-0');

-- 1b. Eight deputies (parent resolved by company code)
INSERT INTO organization
  (organization_code, organization_name, organization_type,
   parent_organization_id, hierarchy_level, sort_order)
SELECT 'DEP-' || lpad(d.rn::text, 2, '0'), d.deputy_name, 'DEPUTY',
       (SELECT organization_id FROM organization WHERE organization_code = 'CO-0'),
       1, d.rn
FROM (
  SELECT row_number() OVER () AS rn, deputy_name FROM (VALUES
    ('معاونت توسعه بازار و شبکه فروش'),
    ('معاونت فنی بیمه های اموال'),
    ('مرکز فناوری و نوآوری'),
    ('معاونت برنامه ریزی و توسعه'),
    ('معاونت فنی بیمه های اشخاص و مسئولیت'),
    ('معاونت مالی و اقتصادی'),
    ('معاونت توسعه پشتیبانی و توسعه منابع انسانی'),
    ('مدیریت های مستقل')
  ) v(deputy_name)
) d
WHERE NOT EXISTS (
  SELECT 1 FROM organization o2
  WHERE o2.organization_type='DEPUTY' AND o2.organization_name = d.deputy_name
);

-- 1c. Twenty-eight managements (parent resolved by deputy name)
INSERT INTO organization
  (organization_code, organization_name, organization_type,
   parent_organization_id, hierarchy_level, sort_order)
SELECT 'MNG-' || lpad(m.rn::text, 3, '0'), m.mgmt_name, 'MANAGEMENT',
       dep.organization_id, 2, m.rn
FROM (
  SELECT row_number() OVER (PARTITION BY dep_name ORDER BY mgmt_name) AS rn, mgmt_name, dep_name FROM (VALUES
    ('امور شعب و نمایندگان', 'معاونت توسعه بازار و شبکه فروش'),
    ('بازاریابی و مناقصات', 'معاونت توسعه بازار و شبکه فروش'),
    ('بیمه های باربری، هواپیما و کشتی', 'معاونت فنی بیمه های اموال'),
    ('بیمه های اتومبیل', 'معاونت فنی بیمه های اموال'),
    ('بیمه های مهندسی و انرژی', 'معاونت فنی بیمه های اموال'),
    ('بیمه های آتش سوزی', 'معاونت فنی بیمه های اموال'),
    ('فناوری اطلاعات', 'مرکز فناوری و نوآوری'),
    ('کسب و کارهای نوین', 'مرکز فناوری و نوآوری'),
    ('طرح و برنامه', 'معاونت برنامه ریزی و توسعه'),
    ('تشکیلات و روشها', 'معاونت برنامه ریزی و توسعه'),
    ('مسئولیت و طرح های خاص', 'معاونت فنی بیمه های اشخاص و مسئولیت'),
    ('بیمه های عمر، حوادث و درمان', 'معاونت فنی بیمه های اشخاص و مسئولیت'),
    ('بیمه های عمر و سرمایه گذاری', 'معاونت فنی بیمه های اشخاص و مسئولیت'),
    ('امور مالی', 'معاونت مالی و اقتصادی'),
    ('مدیریت سرمایه گذاری', 'معاونت مالی و اقتصادی'),
    ('امور مشتریان', 'معاونت توسعه پشتیبانی و توسعه منابع انسانی'),
    ('روابط عمومی و ارتباطات', 'معاونت توسعه پشتیبانی و توسعه منابع انسانی'),
    ('منابع انسانی', 'معاونت توسعه پشتیبانی و توسعه منابع انسانی'),
    ('آموزش', 'معاونت توسعه پشتیبانی و توسعه منابع انسانی'),
    ('پشتیبانی', 'معاونت توسعه پشتیبانی و توسعه منابع انسانی'),
    ('حقوقی و امور قراردادها', 'مدیریت های مستقل'),
    ('حراست', 'مدیریت های مستقل'),
    ('مبارزه با پولشویی و تامین مالی تروریسم', 'مدیریت های مستقل'),
    ('مرکز بانک - بیمه', 'مدیریت های مستقل'),
    ('حسابرسی داخلی', 'مدیریت های مستقل'),
    ('ریسک و اکچوئری', 'مدیریت های مستقل'),
    ('بازرسی و پیگیریهای ویژه', 'مدیریت های مستقل'),
    ('بیمه های اتکائی و بین الملل', 'مدیریت های مستقل')
  ) v(mgmt_name, dep_name)
) m
JOIN organization dep
  ON dep.organization_type='DEPUTY' AND dep.organization_name = m.dep_name
WHERE NOT EXISTS (
  SELECT 1 FROM organization o2
  WHERE o2.organization_type='MANAGEMENT' AND o2.organization_name = m.mgmt_name
);

-- 1d. Materialize hierarchy_path for every node (recursive)
WITH RECURSIVE paths AS (
  SELECT organization_id,
         '/'::varchar AS path
  FROM organization
  WHERE parent_organization_id IS NULL
  UNION ALL
  SELECT c.organization_id,
         p.path || c.parent_organization_id || '/'
  FROM organization c
  JOIN paths p ON c.parent_organization_id = p.organization_id
)
UPDATE organization o
SET hierarchy_path = p.path
FROM paths p
WHERE p.organization_id = o.organization_id
  AND o.hierarchy_path IS DISTINCT FROM p.path;

-- ---------------------------------------------------------------------------
-- 2. organization_alias — synonyms/aliases from "نام نظیر مدیریت ها.xlsx"
-- ---------------------------------------------------------------------------
INSERT INTO organization_alias (organization_id, alias_name, alias_type, source, confidence_score)
SELECT o.organization_id, v.alias_name,
       CASE
         WHEN v.alias_name = 'IT' OR char_length(v.alias_name) <= 4
           THEN 'ABBREVIATION'::alias_type_enum
         WHEN v.alias_name ILIKE 'مدیریت%' OR v.alias_name ILIKE 'اداره%'
           THEN 'LEGACY'::alias_type_enum
         ELSE 'ALIAS'::alias_type_enum
       END,
       'نام نظیر مدیریت ها.xlsx', 1.00
FROM organization o
JOIN LATERAL (
  VALUES ('امور شعب و نمایندگان', 'امور شعب'), ('امور شعب و نمایندگان', 'معاونت توسعه بازار'), ('بازاریابی و مناقصات', 'بازاریابی'), ('بازاریابی و مناقصات', 'معاونت توسعه بازار'), ('بیمه های باربری، هواپیما و کشتی', 'باربری'), ('بیمه های اتومبیل', 'اتومبیل'), ('بیمه های اتومبیل', 'فنی اتومبیل'), ('بیمه های مهندسی و انرژی', 'مهندسی'), ('مسئولیت و طرح های خاص', 'مسئولیت'), ('بیمه های آتش سوزی', 'آتش سوزی'), ('حقوقی و امور قراردادها', 'حقوقی'), ('حقوقی و امور قراردادها', 'امور حقوقی و قرارداد ها'), ('مبارزه با پولشویی و تامین مالی تروریسم', 'پولشویی'), ('مبارزه با پولشویی و تامین مالی تروریسم', 'مبارزه با پولشویی تامین مالی و تروریسم'), ('مرکز بانک - بیمه', 'بانک بیمه'), ('حسابرسی داخلی', 'حسابرسی'), ('حسابرسی داخلی', 'مدیریت حسابرسی داخلی و تطبیق مقررات'), ('ریسک و اکچوئری', 'ریسک'), ('ریسک و اکچوئری', 'مدیریت ریسک'), ('فناوری اطلاعات', 'فاوا'), ('فناوری اطلاعات', 'آی تی'), ('فناوری اطلاعات', 'IT'), ('فناوری اطلاعات', 'مدیریت فناوری اطلاعات'), ('فناوری اطلاعات', 'فن آوری اطلاعات'), ('فناوری اطلاعات', 'مرکز نوآوری'), ('کسب و کارهای نوین', 'کسب و کار'), ('طرح و برنامه', 'مدیرت طرح و برنامه'), ('طرح و برنامه', 'طرح برنامه'), ('تشکیلات و روشها', 'مدیرت تشکیلات و روش ها'), ('بیمه های عمر، حوادث و درمان', 'درمان'), ('بیمه های عمر، حوادث و درمان', 'مدیریت درمان'), ('بیمه های عمر، حوادث و درمان', 'درمان،عمر و حوادث'), ('بیمه های عمر و سرمایه گذاری', 'عمر و سرمایه گذاری'), ('بیمه های عمر و سرمایه گذاری', 'مدیریت عمر و سرمایه گذاری'), ('امور مالی', 'مالی'), ('مدیریت سرمایه گذاری', 'سرمایه گذاری'), ('منابع انسانی', 'سرمایه انسانی'), ('آموزش', 'اموزش'), ('آموزش', 'اداره آموزش'), ('بازرسی و پیگیریهای ویژه', 'بازرسی'), ('بازرسی و پیگیریهای ویژه', 'بازرسی ویژه و پیگیری'), ('بیمه های اتکائی و بین الملل', 'اتکائی'), ('بیمه های اتکائی و بین الملل', 'اتکایی'), ('روابط عمومی و ارتباطات', 'روابط عمومی'), ('روابط عمومی و ارتباطات', 'مدیریت روابط عمومی')
) AS v(canonical_name, alias_name) ON v.canonical_name = o.organization_name
ON CONFLICT (organization_id, alias_name) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 3. dictionary_terms — same aliases as general-purpose terms (entity_type=UNIT)
--    so any future lookup by raw spelling resolves to a canonical org id.
-- ---------------------------------------------------------------------------
INSERT INTO dictionary_terms (entity_type, canonical_id, original_term, normalized_term, term_type, source, confidence)
SELECT 'UNIT', o.organization_id, a.alias_name,
       o.organization_name,
       a.alias_type::text::alias_type_enum,
       a.source, a.confidence_score
FROM organization_alias a
JOIN organization o ON o.organization_id = a.organization_id
ON CONFLICT DO NOTHING;
