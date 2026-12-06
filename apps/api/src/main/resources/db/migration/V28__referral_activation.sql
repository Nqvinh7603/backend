-- Referral hardening (06/12/2026): a referral no longer pays at verification. It pays once the referred member is
-- verified AND has learned 5 interview questions on 2 different Vietnam days, all within 14 days of the sign-up (the
-- referral job checks user_progress every 15 minutes). Still PENDING after 14 days: EXPIRED, reason not_activated.
-- The referrer earns at most 60 days in total (was 30 per month) and must be 3 days old with 5 questions learned,
-- otherwise only the friend is paid (reason referrer_not_eligible). Rewarded rows are untouched.
-- Expand-only: the old image never reads verified_at and never writes EXPIRED.
alter table referral add column verified_at timestamptz;

alter table referral drop constraint referral_status_check;
alter table referral add constraint referral_status_check
    check (status in ('PENDING', 'REWARDED', 'BLOCKED', 'EXPIRED'));

-- Rows waiting before this release are normally unverified password accounts (a verified one was already paid); mark
-- the few that got verified some other way (Google login, a verified password) so the job can pay them.
update referral r set verified_at = now()
where r.status = 'PENDING'
  and (exists (select 1 from app_user u where u.id = r.referred_user_id and u.google_sub is not null)
       or exists (select 1 from password_credential c where c.user_id = r.referred_user_id and c.verified_at is not null));

-- The referral job walks the pending rows by id.
create index referral_pending_ix on referral (id) where status = 'PENDING';
