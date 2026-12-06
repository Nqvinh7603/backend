-- V29 (V28 is taken by referrals). Expand-only: an older API image ignores the new column and indexes.

-- Public leaderboard is opt-out (06/12/2026): every active member with activity shows, anonymously unless the profile
-- is public. This switch takes a member off every board (learning and challenge).
alter table app_user add column leaderboard_hidden boolean not null default false;

-- The leaderboard job recomputes stats only for progress changed since its last run or within the week window.
create index user_progress_updated_ix on user_progress (updated_at);

-- Admin "Hoạt động": one Vietnam day of code runs and orders.
create index code_job_created_ix on code_job (created_at, user_id);
create index payment_order_created_ix on payment_order (created_at);
create index payment_order_confirmed_ix on payment_order (confirmed_at) where confirmed_at is not null;
