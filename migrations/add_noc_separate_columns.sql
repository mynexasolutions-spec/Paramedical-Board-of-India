-- ============================================================
-- Registration Certificate and NOC are now issued SEPARATELY
-- Run this once in the Supabase Dashboard -> SQL Editor
-- (after add_registration_certificate_columns.sql).
--
--   Registration Certificate -> reg_cert_suffix / reg_cert_issued_at  (unchanged)
--   NOC                      -> noc_suffix / noc_issued_at            (new, independent)
--   Hindi text printed on the registration certificate -> reg_cert_hindi (jsonb, optional)
--       { name, father, address, course, institution }
-- ============================================================

ALTER TABLE student_registrations
  ADD COLUMN IF NOT EXISTS noc_suffix text,
  ADD COLUMN IF NOT EXISTS noc_issued_at timestamptz,
  ADD COLUMN IF NOT EXISTS reg_cert_hindi jsonb;

-- The one-time copy of reg_cert_suffix into noc_suffix (for students who already had both) was run in December 2026
-- and has been removed from this file. Running it again would issue a NOC to every student who was given only the
-- Registration Certificate. A NOC must be issued only by the admin, from the application page.

-- Each NOC number can be used for one student only (case-insensitive).
CREATE UNIQUE INDEX IF NOT EXISTS uq_sr_noc_suffix
  ON student_registrations (lower(noc_suffix))
  WHERE noc_suffix IS NOT NULL;
