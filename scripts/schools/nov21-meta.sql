-- Records the Nov 21, 2026 SBP sync (scripts/schools/nov21-sbp-2026.sql, PR #125) in schools_meta.
-- Run it right after that file. Counts are read from the tables, so it is safe to run again.
-- build_d1.py appends both files to data/schools/d1-import.sql, so a rebuild keeps the sync.
UPDATE schools_meta
SET value = json_set(value,
  '$.schools', (SELECT count(*) FROM schools),
  '$.sbp_projects_2026', (SELECT count(*) FROM schools_sbp_projects_2026))
WHERE key = 'rows';
INSERT OR REPLACE INTO schools_meta (key, value) VALUES ('sbp_2026_sync', json_object(
  'source_workbook', '[1] SBP_2026_School_Data_Consolidated_Nov21.xlsx',
  'as_of', '2026-11-21',
  'sql', 'scripts/schools/nov21-sbp-2026.sql',
  'pr', 125,
  'replaces', 'the Aug 20 extract''s 5,652 projects in schools_sbp_projects_2026',
  'projects', (SELECT count(*) FROM schools_sbp_projects_2026),
  'classrooms', (SELECT sum(classrooms) FROM schools_sbp_projects_2026),
  'budget_php', (SELECT sum(budget_php) FROM schools_sbp_projects_2026),
  'schools_added', (SELECT count(*) FROM schools WHERE sector = 'Not in SY 2025-26 school list'),
  'applied_at', strftime('%Y-%m-%dT%H:%M:%SZ', 'now')));
