-- Study and marketing mail is opt-out (owner decision 22/12/2026). More members get mail now, so three rules move into
-- the database: one such mail per member and Vietnam day, one retry of a starter mail that had no room, and a "no"
-- that counts wherever it was given. Expand-only: the previous API version keeps working on this schema.

-- The member a study / marketing mail is for (null: account and payment mail, admin samples). Lets the sender check the
-- opt-out and the one-a-day rule again when a campaign row, queued days ago, finally goes out.
alter table mail_outbox add column user_id bigint references app_user (id) on delete set null;
create index mail_outbox_user_ix on mail_outbox (user_id) where user_id is not null;

update mail_outbox m set user_id = u.id
from app_user u
where m.campaign_id is not null and m.status = 'PENDING' and lower(u.email) = lower(m.recipient);

-- One row = this member's one study / marketing mail of that Vietnam day, whatever its kind. outbox_id is set for
-- campaign mail, claimed when it is sent (so a retry of the same row may go out the same day); automated mail is claimed
-- when queued and leaves it null. claimed_at also counts automated mail against the daily bulk cap.
create table member_mail_day (
    user_id    bigint      not null references app_user (id) on delete cascade,
    day        date        not null,
    kind       varchar(32) not null,
    outbox_id  bigint,
    claimed_at timestamptz not null default now(),
    primary key (user_id, day)
);
create index member_mail_day_claimed_at_ix on member_mail_day (claimed_at);

-- What went out in the last day counts from the first minute after the deploy.
insert into member_mail_day (user_id, day, kind, claimed_at)
select user_id, (sent_at at time zone 'Asia/Ho_Chi_Minh')::date, kind, sent_at
from (select user_id, 'starter_plan' as kind, sent_at from starter_mail_sent
      union all select user_id, 'review_reminder', sent_at from review_reminder_sent
      union all select user_id, 'reengage', sent_at from reengage_mail
      union all select user_id, 'weekly_digest', sent_at from weekly_digest_sent) s
where sent_at > now() - interval '1 day'
on conflict do nothing;

-- A starter mail that found no room on its day (daily cap, or the member already had a mail): sent once more the next
-- day at most. day = the Vietnam day it was held.
create table starter_mail_held (
    user_id bigint   not null references app_user (id) on delete cascade,
    mail    smallint not null constraint starter_mail_held_mail_check check (mail in (1, 3)),
    day     date     not null,
    primary key (user_id, mail)
);

-- "Không" / "Để sau" on the old consent prompts only hid them for 7 days. With mail now on by default that answer is a
-- no: it becomes an opt-out, dated when it was given. Members who agreed later, or already opted out, are not touched.
update app_user set marketing_opt_out_at = marketing_prompt_dismissed_at
where marketing_prompt_dismissed_at is not null and marketing_consent_at is null and marketing_opt_out_at is null;
