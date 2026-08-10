-- ============================================================================
--  Organizational Program & Project Management System
--  Database Schema for PostgreSQL 14+
--  Derived from the real data in "(v27-1) برنامه عملیاتی های 1405.xlsx"
--  and "نام نظیر مدیریت ها.xlsx".
--
--  Design principles:
--    * Surrogate keys everywhere (BIGINT IDENTITY); names are never keys.
--    * 3NF; many-to-many via junction tables; no CSV in clean tables.
--    * Self-referential org tree (recursive CTE friendly).
--    * Two layers: raw_* (verbatim Excel) + clean master tables.
--    * Dictionaries drive standardization; clean rows store *_id only.
--    * Progress is computed (weighted roll-up), not only stored.
--    * Audit columns on every entity.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 0. Extensions
-- ---------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS pgcrypto;   -- for gen_random_uuid() if needed

-- ---------------------------------------------------------------------------
-- 1. Enumerations (checked domains)
-- ---------------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE organization_type_enum AS ENUM
    ('COMPANY','DEPUTY','MANAGEMENT','UNIT','OFFICE','GROUP','OTHER');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE alias_type_enum AS ENUM
    ('ABBREVIATION','ALIAS','SYNONYM','LEGACY','TYPO','IMPORTED','ALT');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE program_role_enum AS ENUM
    ('OWNER','RESPONSIBLE','COLLABORATOR','SUPERVISOR','CONSULTANT','APPROVER');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE activity_role_enum AS ENUM
    ('EXECUTOR','COLLABORATOR','SUPERVISOR');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE activity_type_enum AS ENUM
    ('TASK','SUBTASK','MILESTONE','PHASE');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE dependency_type_enum AS ENUM ('FS','SS','FF','SF');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE risk_type_enum AS ENUM ('EXECUTION','NON_EXECUTION');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE resource_type_enum AS ENUM ('BUDGET','EQUIPMENT','SURPLUS_HR');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE import_status_enum AS ENUM ('NEW','PARSED','MAPPED','VALIDATED','LOADED','FAILED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ===========================================================================
--  REFERENCE / DICTIONARY LAYER
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 2. status_dictionary
-- ---------------------------------------------------------------------------
CREATE TABLE status_dictionary (
    status_id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    status_code      VARCHAR(40)  NOT NULL UNIQUE,
    status_name      VARCHAR(100) NOT NULL,
    entity_type      VARCHAR(40)  NOT NULL,            -- PROGRAM / ACTIVITY / ...
    description      TEXT,
    is_active        BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- 3. fiscal_year
-- ---------------------------------------------------------------------------
CREATE TABLE fiscal_year (
    fiscal_year_id   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    year_code        VARCHAR(10)  NOT NULL UNIQUE,     -- '1405'
    start_date       DATE         NOT NULL,
    end_date         DATE         NOT NULL,
    is_active        BOOLEAN      NOT NULL DEFAULT TRUE
);

-- ---------------------------------------------------------------------------
-- 4. measurement_period  (normalizes 19 raw spellings -> 4 codes)
-- ---------------------------------------------------------------------------
CREATE TABLE measurement_period (
    measurement_period_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    period_code      VARCHAR(40)  NOT NULL UNIQUE,     -- MONTHLY/QUARTERLY/...
    period_name      VARCHAR(100) NOT NULL,
    month_count      SMALLINT,                          -- 1/3/6/12
    is_active        BOOLEAN      NOT NULL DEFAULT TRUE
);

-- ---------------------------------------------------------------------------
-- 5. organization  (self-referential org tree: company -> deputy -> management -> unit)
-- ---------------------------------------------------------------------------
CREATE TABLE organization (
    organization_id      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    organization_code    VARCHAR(50)  NOT NULL UNIQUE,
    organization_name    VARCHAR(255) NOT NULL,
    organization_type    organization_type_enum NOT NULL,
    parent_organization_id BIGINT REFERENCES organization(organization_id),
    hierarchy_level      SMALLINT     NOT NULL,         -- 0 company, 1 deputy, ...
    hierarchy_path       VARCHAR(500),                  -- materialized '/1/5/15/'
    sort_order           INT          NOT NULL DEFAULT 0,
    responsible_person_id BIGINT,                       -- FK to users added below
    is_active            BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at           TIMESTAMPTZ  NOT NULL DEFAULT now(),
    created_by           BIGINT,
    updated_at           TIMESTAMPTZ,
    updated_by           BIGINT,
    deleted_at           TIMESTAMPTZ,
    CONSTRAINT chk_org_level CHECK (hierarchy_level >= 0),
    CONSTRAINT chk_org_path CHECK (
        (hierarchy_level = 0 AND parent_organization_id IS NULL)
        OR (hierarchy_level > 0 AND parent_organization_id IS NOT NULL)
    )
);
CREATE INDEX ix_org_parent       ON organization(parent_organization_id);
CREATE INDEX ix_org_type         ON organization(organization_type);
CREATE INDEX ix_org_path         ON organization(hierarchy_path varchar_pattern_ops);
CREATE INDEX ix_org_active       ON organization(is_active) WHERE is_active;

-- ---------------------------------------------------------------------------
-- 6. organization_alias  (non-canonical spellings of an org node)
-- ---------------------------------------------------------------------------
CREATE TABLE organization_alias (
    alias_id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    organization_id  BIGINT       NOT NULL REFERENCES organization(organization_id),
    alias_name       VARCHAR(255) NOT NULL,
    alias_type       alias_type_enum NOT NULL DEFAULT 'ALIAS',
    source           VARCHAR(100),                     -- sheet/file it appeared in
    confidence_score NUMERIC(3,2) DEFAULT 1.00,
    is_active        BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX ux_alias_name_org ON organization_alias(organization_id, alias_name);
CREATE INDEX ix_alias_name_trgm       ON organization_alias USING gin (alias_name gin_trgm_ops);
-- (requires pg_trgm; add: CREATE EXTENSION IF NOT EXISTS pg_trgm;)

-- ---------------------------------------------------------------------------
-- 7. dictionary_terms  (general-purpose mapping for any entity)
-- ---------------------------------------------------------------------------
CREATE TABLE dictionary_terms (
    term_id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    entity_type      VARCHAR(40)  NOT NULL,            -- UNIT/PROGRAM/PERIOD/...
    canonical_id     BIGINT       NOT NULL,            -- FK resolved by app per type
    original_term    VARCHAR(255) NOT NULL,
    normalized_term  VARCHAR(255),
    term_type        alias_type_enum,
    source           VARCHAR(100),
    confidence       NUMERIC(3,2),
    notes            TEXT,
    is_active        BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX ix_dict_entity ON dictionary_terms(entity_type, canonical_id);
CREATE INDEX ix_dict_term   ON dictionary_terms(original_term);

-- ---------------------------------------------------------------------------
-- 8. users
-- ---------------------------------------------------------------------------
CREATE TABLE users (
    user_id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    username         VARCHAR(100) NOT NULL UNIQUE,
    full_name        VARCHAR(255),
    organization_id  BIGINT REFERENCES organization(organization_id),
    email            VARCHAR(255) UNIQUE,
    is_active        BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at       TIMESTAMPTZ,
    deleted_at       TIMESTAMPTZ
);
-- back-fill deferred FK from organization to users
ALTER TABLE organization
    ADD CONSTRAINT fk_org_responsible_person
    FOREIGN KEY (responsible_person_id) REFERENCES users(user_id);
ALTER TABLE organization
    ADD CONSTRAINT fk_org_created_by FOREIGN KEY (created_by) REFERENCES users(user_id);
ALTER TABLE organization
    ADD CONSTRAINT fk_org_updated_by FOREIGN KEY (updated_by) REFERENCES users(user_id);

-- ===========================================================================
--  RAW IMPORT LAYER  (verbatim Excel, lossless)
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 9. import_batch   (one import run, e.g. one sheet)
-- ---------------------------------------------------------------------------
CREATE TABLE import_batch (
    batch_id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    source_file_name VARCHAR(500) NOT NULL,
    sheet_name       VARCHAR(200) NOT NULL,
    fiscal_year_id   BIGINT REFERENCES fiscal_year(fiscal_year_id),
    imported_at      TIMESTAMPTZ  NOT NULL DEFAULT now(),
    imported_by      BIGINT REFERENCES users(user_id),
    status           import_status_enum NOT NULL DEFAULT 'NEW',
    notes            TEXT
);

-- ---------------------------------------------------------------------------
-- 10. raw_program_header  (verbatim header block of one sheet)
-- ---------------------------------------------------------------------------
CREATE TABLE raw_program_header (
    raw_id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    batch_id         BIGINT       NOT NULL REFERENCES import_batch(batch_id) ON DELETE CASCADE,
    organization_id  BIGINT REFERENCES organization(organization_id),  -- matched owner (nullable)
    row_number       INT          NOT NULL,
    raw_project_title VARCHAR(500),
    raw_manager_name VARCHAR(255),
    raw_program_title VARCHAR(500),
    raw_program_no   VARCHAR(20),
    raw_weight       VARCHAR(20),
    raw_start_date   VARCHAR(50),
    raw_end_date     VARCHAR(50),
    raw_goal         TEXT,
    raw_all_cells    JSONB        NOT NULL DEFAULT '{}'::jsonb,  -- every cell verbatim
    imported_at      TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX ix_raw_hdr_batch ON raw_program_header(batch_id);

-- ---------------------------------------------------------------------------
-- 11. raw_activity_row  (verbatim one activity row)
-- ---------------------------------------------------------------------------
CREATE TABLE raw_activity_row (
    raw_id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    batch_id            BIGINT       NOT NULL REFERENCES import_batch(batch_id) ON DELETE CASCADE,
    row_number          INT          NOT NULL,
    sequence_no         INT,                          -- ردیف
    raw_description     TEXT,                         -- شرح عملیات
    raw_weight          VARCHAR(20),                  -- وزن هر عملیات
    raw_executing_units TEXT,                          -- واحدهای مجری (CSV raw)
    raw_objective       TEXT,                          -- هدف کمی/گزارش
    raw_prerequisite    TEXT,                          -- پیش‌نیازی گام‌ها
    raw_month_marks     VARCHAR(60),                  -- per-month mark string
    raw_notes           TEXT,                          -- ملاحظات
    raw_all_cells       JSONB        NOT NULL DEFAULT '{}'::jsonb,
    imported_at         TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX ix_raw_act_batch ON raw_activity_row(batch_id);

-- ===========================================================================
--  MASTER / TRANSACTIONAL LAYER
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 12. program  (one program = one sheet, owned by a management)
-- ---------------------------------------------------------------------------
CREATE TABLE program (
    program_id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    program_code      VARCHAR(50)  NOT NULL UNIQUE,
    program_name      VARCHAR(500) NOT NULL,
    project_title     VARCHAR(500),
    owner_unit_id     BIGINT       NOT NULL REFERENCES organization(organization_id),
    parent_program_id BIGINT REFERENCES program(program_id),
    fiscal_year_id    BIGINT       NOT NULL REFERENCES fiscal_year(fiscal_year_id),
    program_number    VARCHAR(20),
    goal              TEXT,
    description       TEXT,
    planned_start_date DATE,
    planned_end_date   DATE,
    planned_duration_days INT,
    overall_weight    NUMERIC(7,2),
    priority          SMALLINT,
    status_id         BIGINT REFERENCES status_dictionary(status_id),
    progress_percent  NUMERIC(5,2) NOT NULL DEFAULT 0,
    progress_as_of    DATE,
    raw_header_id     BIGINT REFERENCES raw_program_header(raw_id),
    is_active         BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT now(),
    created_by        BIGINT REFERENCES users(user_id),
    updated_at        TIMESTAMPTZ,
    updated_by        BIGINT REFERENCES users(user_id),
    deleted_at        TIMESTAMPTZ,
    CONSTRAINT chk_progress CHECK (progress_percent BETWEEN 0 AND 100)
);
CREATE INDEX ix_prog_owner   ON program(owner_unit_id);
CREATE INDEX ix_prog_parent  ON program(parent_program_id);
CREATE INDEX ix_prog_year    ON program(fiscal_year_id);
CREATE INDEX ix_prog_status  ON program(status_id);
CREATE INDEX ix_prog_active  ON program(is_active) WHERE is_active;

-- ---------------------------------------------------------------------------
-- 13. activity  (task / sub-task / milestone; self-referential)
-- ---------------------------------------------------------------------------
CREATE TABLE activity (
    activity_id       BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    program_id        BIGINT       NOT NULL REFERENCES program(program_id) ON DELETE CASCADE,
    parent_activity_id BIGINT REFERENCES activity(activity_id),
    activity_code     VARCHAR(50)  UNIQUE,
    activity_name     TEXT         NOT NULL,
    description       TEXT,
    activity_type     activity_type_enum NOT NULL DEFAULT 'TASK',
    sequence_no       INT,
    objective         TEXT,                         -- هدف کمی (legacy)
    prerequisite_note TEXT,                         -- پیش‌نیازی (new layout) raw text
    weight            NUMERIC(7,2),
    weight_is_percent BOOLEAN      NOT NULL DEFAULT FALSE,
    planned_start_date DATE,
    planned_end_date   DATE,
    duration_days     INT,
    progress_percent  NUMERIC(5,2) NOT NULL DEFAULT 0,
    status_id         BIGINT REFERENCES status_dictionary(status_id),
    is_milestone      BOOLEAN      NOT NULL DEFAULT FALSE,
    raw_row_id        BIGINT REFERENCES raw_activity_row(raw_id),
    is_active         BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT now(),
    created_by        BIGINT REFERENCES users(user_id),
    updated_at        TIMESTAMPTZ,
    updated_by        BIGINT REFERENCES users(user_id),
    deleted_at        TIMESTAMPTZ,
    CONSTRAINT chk_act_progress CHECK (progress_percent BETWEEN 0 AND 100)
);
CREATE INDEX ix_act_program ON activity(program_id);
CREATE INDEX ix_act_parent  ON activity(parent_activity_id);
CREATE INDEX ix_act_status  ON activity(status_id);
CREATE INDEX ix_act_active  ON activity(is_active) WHERE is_active;

-- ---------------------------------------------------------------------------
-- 14. activity_timing  (per-month planned/actual -> Gantt source)
-- ---------------------------------------------------------------------------
CREATE TABLE activity_timing (
    activity_timing_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    activity_id        BIGINT   NOT NULL REFERENCES activity(activity_id) ON DELETE CASCADE,
    fiscal_year_id     BIGINT   NOT NULL REFERENCES fiscal_year(fiscal_year_id),
    period_month       SMALLINT NOT NULL,            -- 1..12 (Jalali)
    planned            BOOLEAN  NOT NULL DEFAULT FALSE,
    actual             BOOLEAN  NOT NULL DEFAULT FALSE,
    CONSTRAINT chk_month CHECK (period_month BETWEEN 1 AND 12),
    CONSTRAINT uniq_activity_month UNIQUE (activity_id, fiscal_year_id, period_month)
);
CREATE INDEX ix_timing_activity ON activity_timing(activity_id);
CREATE INDEX ix_timing_planned  ON activity_timing(fiscal_year_id, period_month) WHERE planned;

-- ---------------------------------------------------------------------------
-- 15. activity_dependency  (FS/SS/FF/SF + lag)
-- ---------------------------------------------------------------------------
CREATE TABLE activity_dependency (
    dependency_id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    predecessor_activity_id BIGINT NOT NULL REFERENCES activity(activity_id) ON DELETE CASCADE,
    successor_activity_id   BIGINT NOT NULL REFERENCES activity(activity_id) ON DELETE CASCADE,
    dependency_type        dependency_type_enum NOT NULL DEFAULT 'FS',
    lag_days               INT     NOT NULL DEFAULT 0,
    source                 VARCHAR(30),              -- PREREQ_NOTE / MANUAL
    created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_no_self_dep CHECK (predecessor_activity_id <> successor_activity_id)
);

-- ---------------------------------------------------------------------------
-- 16. program_unit  (program <-> unit many-to-many, with role)
-- ---------------------------------------------------------------------------
CREATE TABLE program_unit (
    program_unit_id      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    program_id           BIGINT NOT NULL REFERENCES program(program_id) ON DELETE CASCADE,
    unit_id              BIGINT NOT NULL REFERENCES organization(organization_id),
    role_type            program_role_enum NOT NULL DEFAULT 'COLLABORATOR',
    is_primary           BOOLEAN NOT NULL DEFAULT FALSE,
    participation_percent NUMERIC(5,2),
    raw_header_id        BIGINT REFERENCES raw_program_header(raw_id),
    created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uniq_prog_unit_role UNIQUE (program_id, unit_id, role_type)
);
CREATE INDEX ix_pu_program ON program_unit(program_id);
CREATE INDEX ix_pu_unit    ON program_unit(unit_id);

-- ---------------------------------------------------------------------------
-- 17. activity_unit  (activity <-> unit many-to-many)
-- ---------------------------------------------------------------------------
CREATE TABLE activity_unit (
    activity_unit_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    activity_id      BIGINT NOT NULL REFERENCES activity(activity_id) ON DELETE CASCADE,
    unit_id          BIGINT NOT NULL REFERENCES organization(organization_id),
    role_type        activity_role_enum NOT NULL DEFAULT 'EXECUTOR',
    raw_row_id       BIGINT REFERENCES raw_activity_row(raw_id),
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uniq_act_unit UNIQUE (activity_id, unit_id, role_type)
);
CREATE INDEX ix_au_activity ON activity_unit(activity_id);
CREATE INDEX ix_au_unit     ON activity_unit(unit_id);

-- ---------------------------------------------------------------------------
-- 18. program_kpi  (indicator + ideal target + period)
-- ---------------------------------------------------------------------------
CREATE TABLE program_kpi (
    program_kpi_id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    program_id            BIGINT NOT NULL REFERENCES program(program_id) ON DELETE CASCADE,
    indicator_name        TEXT   NOT NULL,
    ideal_target          TEXT,
    measurement_period_id BIGINT REFERENCES measurement_period(measurement_period_id),
    sequence_no           SMALLINT NOT NULL DEFAULT 1
);
CREATE INDEX ix_kpi_program ON program_kpi(program_id);

-- ---------------------------------------------------------------------------
-- 19. program_risk  (execution / non-execution risk)
-- ---------------------------------------------------------------------------
CREATE TABLE program_risk (
    program_risk_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    program_id      BIGINT NOT NULL REFERENCES program(program_id) ON DELETE CASCADE,
    risk_type       risk_type_enum NOT NULL,
    description     TEXT
);
CREATE INDEX ix_risk_program ON program_risk(program_id);

-- ---------------------------------------------------------------------------
-- 20. program_resource  (budget / equipment / surplus HR)
-- ---------------------------------------------------------------------------
CREATE TABLE program_resource (
    program_resource_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    program_id          BIGINT NOT NULL REFERENCES program(program_id) ON DELETE CASCADE,
    resource_type       resource_type_enum NOT NULL,
    amount              NUMERIC(18,2),                -- budget (RIAL)
    quantity            NUMERIC(12,2),                -- equipment / HR count
    description         TEXT
);
CREATE INDEX ix_res_program ON program_resource(program_id);

-- ---------------------------------------------------------------------------
-- 21. progress_history  (time-series -> S-curve, planned-vs-actual, trend)
-- ---------------------------------------------------------------------------
CREATE TABLE progress_history (
    progress_id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    activity_id                BIGINT REFERENCES activity(activity_id) ON DELETE CASCADE,
    program_id                 BIGINT REFERENCES program(program_id) ON DELETE CASCADE,
    report_date                DATE   NOT NULL,
    planned_progress_percent   NUMERIC(5,2),
    actual_progress_percent    NUMERIC(5,2),
    comment                    TEXT,
    recorded_by                BIGINT REFERENCES users(user_id),
    created_at                 TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_ph_entity CHECK (activity_id IS NOT NULL OR program_id IS NOT NULL),
    CONSTRAINT chk_ph_planned CHECK (planned_progress_percent IS NULL
                                    OR planned_progress_percent BETWEEN 0 AND 100),
    CONSTRAINT chk_ph_actual  CHECK (actual_progress_percent IS NULL
                                    OR actual_progress_percent BETWEEN 0 AND 100)
);
CREATE INDEX ix_ph_activity ON progress_history(activity_id, report_date);
CREATE INDEX ix_ph_program  ON progress_history(program_id, report_date);

-- ---------------------------------------------------------------------------
-- 22. audit_log  (optional, sensitive-entity change tracking)
-- ---------------------------------------------------------------------------
CREATE TABLE audit_log (
    audit_id    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    table_name  VARCHAR(100) NOT NULL,
    row_pk      BIGINT       NOT NULL,
    action      CHAR(1)      NOT NULL,               -- I/U/D
    old_data    JSONB,
    new_data    JSONB,
    changed_by  BIGINT REFERENCES users(user_id),
    changed_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- ===========================================================================
--  COMMENTS (Data Dictionary on the tables, visible in \d+ and tools)
-- ===========================================================================
COMMENT ON TABLE organization            IS 'Self-referential org tree: company -> deputy -> management -> unit. 1 company, 8 deputies, 28 managements seeded from real org sheet.';
COMMENT ON TABLE organization_alias      IS 'Non-canonical spellings of an org node (e.g. فاوا -> فناوری اطلاعات). Drives import mapping.';
COMMENT ON TABLE dictionary_terms        IS 'General-purpose term mapping (units, periods, statuses, typos).';
COMMENT ON TABLE program                 IS 'One program per Excel sheet. Owner = canonical management via organization_id.';
COMMENT ON TABLE activity                IS 'Task/sub-task/milestone. Self-referential via parent_activity_id. Weight drives weighted roll-up.';
COMMENT ON TABLE activity_timing         IS 'Per-month planned/actual flags (Jalali 1..12). Source for Gantt bars. Built from Excel "*" marks.';
COMMENT ON TABLE activity_dependency     IS 'Predecessor/successor links (FS/SS/FF/SF) + lag. Sourced from "پیش‌نیازی" notes or manual entry.';
COMMENT ON TABLE program_unit            IS 'Many-to-many program<->unit with role. Replaces management1/2/3 columns. is_primary marks the مدیر پروژه.';
COMMENT ON TABLE raw_program_header      IS 'Verbatim header block of one sheet. raw_all_cells JSONB preserves every cell losslessly.';
COMMENT ON TABLE raw_activity_row        IS 'Verbatim one ردیف row. raw_all_cells JSONB preserves every cell losslessly.';
COMMENT ON TABLE progress_history        IS 'Time-series progress snapshots for S-curve and planned-vs-actual.';
