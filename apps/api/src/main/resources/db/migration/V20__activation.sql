-- Activation (05/12/2026): new members sign up but never reach Pro value. Expand-only: new tables, nothing an older API
-- image reads changes, so blue-green deploys can run both images side by side.

-- Pro trial for signed-in members without Pro: per Vietnam day, a few opens of Pro answers, runs of Pro exercises and
-- one timed mock interview (limits in app.pro.trial.*). One row per (member, day, kind, item): opening the same question
-- or running the same exercise again that day costs nothing. MOCK_ANSWER = Pro answers revealed inside that day's mock.
create table pro_trial_use (
    user_id  bigint       not null references app_user (id) on delete cascade,
    day      date         not null,
    kind     varchar(16)  not null
        constraint pro_trial_use_kind_check check (kind in ('ANSWER', 'CODE', 'MOCK', 'MOCK_ANSWER')),
    item     varchar(200) not null,
    first_at timestamptz  not null default now(),
    primary key (user_id, day, kind, item)
);

create index pro_trial_use_day_ix on pro_trial_use (day);

-- Onboarding checklist of a new member (first 7 days): when each step was first seen done, and done / dismissed.
create table onboarding (
    user_id       bigint      primary key references app_user (id) on delete cascade,
    answer_at     timestamptz,
    code_at       timestamptz,
    simulation_at timestamptz,
    completed_at  timestamptz,
    dismissed_at  timestamptz,
    created_at    timestamptz not null default now()
);

-- Conversion funnel. funnel_event: one row per (Vietnam day, event, detail, subject); subject is u:<user id> or
-- a:<hash> for a guest, so repeats on a day count once. Staff (OWNER / ADMIN) are never written.
-- funnel_daily: the same rows rolled up per day (like landing_daily), for the sparkline.
create table funnel_event (
    day        date        not null,
    event      varchar(32) not null constraint funnel_event_event_format check (event ~ '^[a-z_]{2,32}$'),
    detail     varchar(32) not null default '' constraint funnel_event_detail_format check (detail ~ '^[a-z0-9_-]{0,32}$'),
    subject    varchar(80) not null,
    user_id    bigint references app_user (id) on delete cascade,
    created_at timestamptz not null default now(),
    primary key (day, event, detail, subject)
);

create index funnel_event_event_day_ix on funnel_event (event, day);

create table funnel_daily (
    day      date        not null,
    event    varchar(32) not null,
    detail   varchar(32) not null default '',
    subjects int         not null default 0 constraint funnel_daily_subjects_check check (subjects >= 0),
    primary key (day, event, detail)
);
