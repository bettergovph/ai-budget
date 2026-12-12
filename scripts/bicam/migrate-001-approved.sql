-- 2026-12-12: approval (Jason: "We need a checkbox to approve it"). Adds the columns bicam-schema.sql now creates, to a
-- bicam_log made before them. Run once per database (SQLite has no ADD COLUMN IF NOT EXISTS):
--   local:      npx wrangler d1 execute budget --local --file=scripts/bicam/migrate-001-approved.sql
--   production: npx wrangler d1 execute budget --remote --file=scripts/bicam/migrate-001-approved.sql
-- Additive: code from before it ignores the columns, and their defaults (0) are what it means.
ALTER TABLE bicam_log ADD COLUMN approved INTEGER NOT NULL DEFAULT 0;
ALTER TABLE bicam_log ADD COLUMN prev_approved INTEGER NOT NULL DEFAULT 0;
