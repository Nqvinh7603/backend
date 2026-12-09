-- Mandatory 60-second onboarding for new accounts (09/12/2026): 68% of new members did nothing after sign-up and most
-- never saw the welcome step (the page they signed up from won over it). Every new account now goes through level +
-- goal, one key card and today's plan before reaching where it was heading.

-- goal: interview within 2 weeks | within 1–2 months | just learning. onboarded_at: the flow was finished or skipped
-- (null on a new account = the web sends it through the flow, during the first week only). pro_opened_at: the member
-- opened Pro content themselves (a hard lock or a Pro trial), which ends the 3-day quiet period for proactive upsells.
alter table onboarding add column goal varchar(16)
    constraint onboarding_goal_check check (goal in ('two_weeks', 'one_two_months', 'learning'));
alter table onboarding add column onboarded_at timestamptz;
alter table onboarding add column pro_opened_at timestamptz;

-- Existing members are never forced through it.
insert into onboarding (user_id) select id from app_user on conflict (user_id) do nothing;
update onboarding set onboarded_at = coalesce(welcome_at, now()) where onboarded_at is null;

-- Funnel event names may carry digits now (returned_day2). Every existing row already matches the wider rule.
alter table funnel_event drop constraint funnel_event_event_format;
alter table funnel_event add constraint funnel_event_event_format check (event ~ '^[a-z][a-z0-9_]{1,31}$') not valid;
alter table funnel_event validate constraint funnel_event_event_format;

-- At most one proactive upsell per member and Vietnam day, whichever surface claimed the day first (the same surface
-- may render again that day). Hard locks on Pro content are not counted here.
create table upsell_day (
    user_id  bigint      not null references app_user (id) on delete cascade,
    day      date        not null,
    surface  varchar(32) not null,
    shown_at timestamptz not null default now(),
    primary key (user_id, day)
);

create index upsell_day_day_ix on upsell_day (day);

-- Day-1 and Day-3 "3 câu hôm nay" mails to new members who consented: one row per member and mail (1 or 3), so a
-- mail goes at most once; sent_at counts against the daily bulk cap like the other automated mails.
create table starter_mail_sent (
    user_id  bigint      not null references app_user (id) on delete cascade,
    mail     smallint    not null constraint starter_mail_sent_mail_check check (mail in (1, 3)),
    day      date        not null,
    level    varchar(8)  not null,
    sent_at  timestamptz not null default now(),
    primary key (user_id, mail)
);

create index starter_mail_sent_sent_at_ix on starter_mail_sent (sent_at);
