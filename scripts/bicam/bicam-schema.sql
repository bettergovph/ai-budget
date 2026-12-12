-- The bicameral conference encoder (/bicam/2027): who may edit, and every edit. Read and written by
-- src/worker/bicam.ts; docs/bicam-2027.md.
--
-- bicam_log is the record: append-only (triggers below), one entry per edit, never rewritten or deleted. An item's
-- bicameral amount is its newest entry's. An undo is an entry of its own.
--
-- Additive and safe to run again (IF NOT EXISTS).
--   local:      npm run db:bicam
--   production: npx wrangler d1 execute budget --remote --file=scripts/bicam/bicam-schema.sql   (ask first)
--
-- An existing log gets the approval columns from migrate-001-approved.sql (2026-12-12).
--
-- Editors are added by hand, by the verified email they sign in with (the project reviewer's sign-in):
--   npx wrangler d1 execute budget --remote --command "INSERT INTO bicam_editors (email, name, role, added_at)
--     VALUES ('someone@example.org', 'Their name', 'editor', datetime('now'))"
-- and removed by setting removed_at. 'admin' may also change the version the bicameral amounts start from.

CREATE TABLE IF NOT EXISTS bicam_editors (
  email       TEXT PRIMARY KEY,               -- lower case; the review_members email of their sign-in (never shown)
  name        TEXT NOT NULL,                  -- how their edits are signed in the log
  role        TEXT NOT NULL DEFAULT 'editor' CHECK (role IN ('editor', 'admin')),
  added_at    TEXT NOT NULL,
  removed_at  TEXT
);

CREATE TABLE IF NOT EXISTS bicam_log (
  seq         INTEGER PRIMARY KEY AUTOINCREMENT,
  fy          INTEGER NOT NULL,
  -- A line or project id from bicam/<fy>/d/<dept>.json, or a setting: 'set:base' (the version every amount starts
  -- from), 'set:base:<dept>' (one department's).
  item        TEXT NOT NULL,
  dept        TEXT,                           -- the department file the item is in
  label       TEXT NOT NULL DEFAULT '',       -- what the item is, as the editor's page named it
  value       INTEGER,                        -- the bicameral amount, pesos; NULL: back to the starting version's
  approved    INTEGER NOT NULL DEFAULT 0,     -- 1: an encoder approved this amount (the public sees only approved ones)
  prev_approved INTEGER NOT NULL DEFAULT 0,   -- whether the item was approved before this entry
  text        TEXT,                           -- a setting's value: 'house' | 'senate' | NULL
  prev        INTEGER,                        -- the item before this entry (NULL: the starting version's)
  prev_text   TEXT,
  nep         INTEGER,                        -- the item's amounts in the NEP, the House bill and the Senate's version
  house       INTEGER,
  senate      INTEGER,
  note        TEXT NOT NULL DEFAULT '',
  member_id   TEXT NOT NULL,                  -- review_members.member_id (never shown)
  name        TEXT NOT NULL,                  -- bicam_editors.name when they made the edit
  at          TEXT NOT NULL,
  undoes      INTEGER REFERENCES bicam_log (seq)
);
CREATE INDEX IF NOT EXISTS bicam_log_item ON bicam_log (fy, item, seq);
CREATE INDEX IF NOT EXISTS bicam_log_dept ON bicam_log (fy, dept, seq);

CREATE TRIGGER IF NOT EXISTS bicam_log_no_update BEFORE UPDATE ON bicam_log
BEGIN
  SELECT RAISE(ABORT, 'bicam_log is append-only');
END;
CREATE TRIGGER IF NOT EXISTS bicam_log_no_delete BEFORE DELETE ON bicam_log
BEGIN
  SELECT RAISE(ABORT, 'bicam_log is append-only');
END;
