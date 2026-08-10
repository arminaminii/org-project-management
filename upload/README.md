# Organizational Program & Project Management — Database Design

A complete, normalized (3NF) PostgreSQL data model that turns the operational
program workbook `(v27-1) برنامه عملیاتی های 1405.xlsx` (165 sheets) and the
synonym file `نام نظیر مدیریت ها.xlsx` into a structured, application-ready
database — modeled strictly from the **actual data**, per the spec.

## Files

| File | Purpose |
|---|---|
| `DATABASE_DESIGN.md` | **Design document**: data analysis findings, design principles, ERD (Mermaid), full data dictionary, normalization checklist, import pipeline. |
| `schema.sql` | PostgreSQL DDL: 21 tables, enums, indexes, constraints, comments. Idempotent-safe types. |
| `seed.sql` | Real seed data extracted verbatim: 1 company, **8 deputies**, **28 managements**, **45 aliases**, statuses, fiscal year (1405), measurement periods. Idempotent (`ON CONFLICT DO NOTHING`). |
| `queries.sql` | 10 example queries: weighted roll-up, drill-down, Gantt, delay detection, critical-path input, dictionary match, raw traceability, S-curve input. |
| `programs_analysis.json` | Machine-readable extraction of all 163 program headers (audit artifact). |
| `seed_data.json` | Canonical org tree + dictionary used to generate `seed.sql` (audit artifact). |

## Quick start

```bash
# 1. Create the database (PostgreSQL 14+)
createdb -U postgres progdb

# 2. Apply schema
psql -U postgres -d progdb -f schema.sql

# 3. Load real seed data
psql -U postgres -d progdb -f seed.sql

# 4. (optional) verify with example queries
psql -U postgres -d progdb -f queries.sql
```

> For full-text/fuzzy alias matching enable `pg_trgm`:
> `CREATE EXTENSION IF NOT EXISTS pg_trgm;` (the index on `organization_alias.alias_name` is already declared for it).

## What the model captures

- **Org hierarchy** (company → deputy → management → unit) via a single self-referential `organization` table + materialized `hierarchy_path` for instant subtree/drill-down queries.
- **163 programs** (one per sheet) with header metadata (title, goal, dates, weight, program number) and V22 enrichment (risk, KPI, budget, resources).
- **~1000 activities** with weights (numeric **and** percent tracked), objectives, prerequisites, and a per-month `activity_timing` table that turns the Excel `*` marks into Gantt bars.
- **Many-to-many participation** (`program_unit`, `activity_unit`) with roles — replaces the forbidden `management1/2/3` columns and the CSV cells.
- **Dependencies** (`activity_dependency`: FS/SS/FF/SF + lag) — supports critical-path scheduling.
- **Dictionary layer** (`organization_alias`, `dictionary_terms`) so every raw spelling (`فاوا`, `آی تی`, `IT`, typos…) resolves to one canonical unit. Raw spellings live only in the raw layer.
- **Two data layers**: `raw_*` tables store every Excel cell verbatim in JSONB (lossless, re-importable); clean master tables are normalized.
- **Progress history** for S-curves and planned-vs-actual; progress is computed (weighted roll-up) not just stored.
- **Audit columns** on every entity.

## Design highlights vs. the spec

| Spec requirement | How it is met |
|---|---|
| §2 hierarchy / Tree View / Drill-down / Roll-up | Self-referential `organization` + `hierarchy_path` + recursive CTEs (Q2, Q3) |
| §4–5 Dictionary / alias / synonym / typo | `organization_alias` + `dictionary_terms` seeded with 45 real aliases |
| §6 project/program independent of sheet | `program` with `parent_program_id` |
| §7 tasks/sub-tasks | `activity.parent_activity_id` |
| §8 multi-management per project | `program_unit` (role-based M:N) |
| §9 weighted progress | weights on activities, computed roll-up (Q1) |
| §10 Gantt | `activity_timing` (per Jalali month) (Q4) |
| §11 dependencies | `activity_dependency` (FS/SS/FF/SF + lag) (Q8) |
| §12 milestone | `activity.is_milestone` / `activity_type` |
| §13 progress history | `progress_history` |
| §14 hierarchical progress | recursive roll-up (Q3) |
| §15 raw + clean layers | `raw_program_header` / `raw_activity_row` (JSONB) + master tables |
| §17 IDs not names | surrogate `*_id` everywhere + business `*_code` |
| §18 audit | created/updated/deleted columns + `audit_log` |
| §19 status dictionary | `status_dictionary` |
| §21 normalization | no CSV/repeating columns in clean tables; all M:N via junctions |

## Next phase (out of scope here, per spec §25 step 10)
API data model + the Excel importer (ETL: raw → normalize → dictionary-match → validate → master → roll-up).
