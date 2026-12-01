-- Owner decisions, 2026-12-01 (D-14, D-15, D-16):
-- the privacy notice and Terms name the controller, CDCare, United
-- States; the retention periods and the deletion method are approved.
-- New wording is a new version, so workers accept it again (D-11).
-- The text stays DRAFT until an adviser reviews it. Versions must
-- match src/lib/legal/versions.ts.

update public.legal_documents
  set is_current = false, status = 'retired'
  where kind in ('privacy_notice', 'terms')
    and version = '2026-12-01-draft';

insert into public.legal_documents (kind, version, status, is_current)
values
  ('privacy_notice', '2026-12-01.2-draft', 'draft', true),
  ('terms', '2026-12-01.2-draft', 'draft', true);

-- Approved by the owner (OD-06 -> D-14). The purge job is still to be
-- built (D-15); retention_report() keeps counting until then.
update private.retention_rules set status = 'approved';
