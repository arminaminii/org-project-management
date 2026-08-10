-- ============================================================================
--  Example queries — proving the model supports the goals of the spec
--  (Section 14: hierarchical roll-up, Section 10: Gantt, Section 11: deps,
--   Section 20: relationships). Run after schema.sql + seed.sql.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Q1. Weighted progress roll-up per PROGRAM
--     Weighted Progress = Σ(activity.progress × activity.weight) / Σ(activity.weight)
-- ---------------------------------------------------------------------------
SELECT p.program_id,
       p.program_code,
       p.program_name,
       o.organization_name AS owner_management,
       round( sum(a.progress_percent * a.weight) / nullif(sum(a.weight),0), 2 ) AS weighted_progress,
       p.progress_percent  AS stored_progress
FROM program p
JOIN organization o  ON o.organization_id = p.owner_unit_id
LEFT JOIN activity a ON a.program_id = p.program_id AND a.is_active
WHERE p.is_active
GROUP BY p.program_id, p.program_code, p.program_name, o.organization_name, p.progress_percent
ORDER BY weighted_progress DESC NULLS LAST;


-- ---------------------------------------------------------------------------
-- Q2. Drill-DOWN: full subtree of an organization node (recursive CTE)
--     e.g. everything under the "معاونت فنی بیمه های اموال" deputy.
-- ---------------------------------------------------------------------------
WITH RECURSIVE subtree AS (
  SELECT organization_id, organization_name, organization_type,
         hierarchy_level, 0 AS depth, hierarchy_path
  FROM organization
  WHERE organization_name = 'معاونت فنی بیمه های اموال'   -- :root_name
  UNION ALL
  SELECT c.organization_id, c.organization_name, c.organization_type,
         c.hierarchy_level, s.depth + 1, c.hierarchy_path
  FROM organization c
  JOIN subtree s ON c.parent_organization_id = s.organization_id
)
SELECT depth, organization_type, organization_name, hierarchy_path
FROM subtree
ORDER BY hierarchy_path;


-- ---------------------------------------------------------------------------
-- Q3. Roll-UP: weighted progress aggregated at every org level
--     (management -> deputy -> company). Uses the org tree + program ownership.
-- ---------------------------------------------------------------------------
WITH prog_progress AS (
  SELECT p.owner_unit_id,
         sum(a.progress_percent * a.weight) / nullif(sum(a.weight),0) AS wp,
         count(*) AS activity_count
  FROM program p
  JOIN activity a ON a.program_id = p.program_id AND a.is_active
  WHERE p.is_active
  GROUP BY p.owner_unit_id
),
rollup AS (
  SELECT o.organization_id,
         o.organization_name,
         o.organization_type,
         o.hierarchy_path,
         avg(pp.wp) FILTER (WHERE pp.wp IS NOT NULL) AS avg_progress
  FROM organization o
  LEFT JOIN prog_progress pp ON pp.owner_unit_id = o.organization_id
  GROUP BY o.organization_id, o.organization_name, o.organization_type, o.hierarchy_path
)
SELECT organization_type, organization_name,
       round(avg_progress,2) AS weighted_progress
FROM rollup
WHERE organization_type IN ('MANAGEMENT','DEPUTY','COMPANY')
ORDER BY hierarchy_path;


-- ---------------------------------------------------------------------------
-- Q4. GANTT source: per-activity planned execution months (Jalali 1..12)
--     Built directly from activity_timing (the Excel "*" marks).
-- ---------------------------------------------------------------------------
SELECT a.activity_id,
       a.activity_code,
       left(a.activity_name, 60) AS activity,
       string_agg(CASE WHEN t.planned THEN to_char(t.period_month,'FM00') END, ',' ORDER BY t.period_month) AS planned_months
FROM activity a
JOIN activity_timing t ON t.activity_id = a.activity_id AND t.planned
WHERE a.program_id = :program_id
GROUP BY a.activity_id, a.activity_code, a.activity_name
ORDER BY a.sequence_no;


-- ---------------------------------------------------------------------------
-- Q5. Tree view (Collapse/Expand): programs grouped by deputy -> management
-- ---------------------------------------------------------------------------
SELECT dep.organization_name  AS deputy,
       mgmt.organization_name AS management,
       count(p.program_id)    AS program_count,
       sum( (SELECT count(*) FROM activity a WHERE a.program_id = p.program_id) ) AS activity_count
FROM organization dep
JOIN organization mgmt ON mgmt.parent_organization_id = dep.organization_id
                       AND mgmt.organization_type = 'MANAGEMENT'
LEFT JOIN program p   ON p.owner_unit_id = mgmt.organization_id AND p.is_active
WHERE dep.organization_type = 'DEPUTY'
GROUP BY dep.organization_name, mgmt.organization_name
ORDER BY dep.organization_name, mgmt.organization_name;


-- ---------------------------------------------------------------------------
-- Q6. Dictionary MATCH: how a raw spelling from Excel resolves to a canonical
--     unit. This is what the import pipeline uses to map "فاوا" -> unit_id.
-- ---------------------------------------------------------------------------
SELECT a.alias_name        AS raw_spelling,
       a.alias_type,
       o.organization_code AS canonical_code,
       o.organization_name AS canonical_name,
       o.organization_id   AS unit_id
FROM organization_alias a
JOIN organization o ON o.organization_id = a.organization_id
WHERE a.alias_name = 'فاوا'              -- :input_name
UNION ALL
SELECT o.organization_name, 'EXACT'::alias_type_enum,
       o.organization_code, o.organization_name, o.organization_id
FROM organization o
WHERE o.organization_name = 'فاوا';


-- ---------------------------------------------------------------------------
-- Q7. DELAY detection: activities past planned end with progress < 100
-- ---------------------------------------------------------------------------
SELECT p.program_code,
       a.activity_code,
       left(a.activity_name,50) AS activity,
       a.planned_end_date,
       a.progress_percent,
       s.status_name
FROM activity a
JOIN program p          ON p.program_id = a.program_id
LEFT JOIN status_dictionary s ON s.status_id = a.status_id
WHERE a.planned_end_date < now()::date
  AND a.progress_percent < 100
  AND a.is_active
ORDER BY a.planned_end_date;


-- ---------------------------------------------------------------------------
-- Q8. Critical-path input: dependency graph (FS/SS/FF/SF + lag)
-- ---------------------------------------------------------------------------
SELECT d.dependency_id,
       pa.activity_code AS predecessor,
       sa.activity_code AS successor,
       d.dependency_type,
       d.lag_days
FROM activity_dependency d
JOIN activity pa ON pa.activity_id = d.predecessor_activity_id
JOIN activity sa ON sa.activity_id = d.successor_activity_id;


-- ---------------------------------------------------------------------------
-- Q9. RAW traceability: given a clean program, show its verbatim origin
-- ---------------------------------------------------------------------------
SELECT p.program_code,
       p.program_name,
       r.raw_manager_name,
       r.raw_program_no,
       r.raw_weight,
       r.raw_start_date,
       r.raw_end_date,
       r.raw_all_cells
FROM program p
JOIN raw_program_header r ON r.raw_id = p.raw_header_id
WHERE p.program_id = :program_id;


-- ---------------------------------------------------------------------------
-- Q10. S-CURVE input: planned vs actual progress trend for a program
-- ---------------------------------------------------------------------------
SELECT report_date,
       planned_progress_percent,
       actual_progress_percent
FROM progress_history
WHERE program_id = :program_id
ORDER BY report_date;
