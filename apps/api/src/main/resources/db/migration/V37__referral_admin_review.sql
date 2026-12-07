-- Admin review of referrals (07/12/2026): an admin can pay a BLOCKED or EXPIRED referral by hand (same days and caps as
-- the automatic settlement; the original reason stays) or block a PENDING one (reason 'manual'). Who approved and when
-- is kept on the row; every action is also in audit_log. Expand-only: the old image never reads these columns.
alter table referral add column approved_by bigint references app_user (id) on delete set null;
alter table referral add column approved_at timestamptz;
