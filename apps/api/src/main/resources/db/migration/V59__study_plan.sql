-- V59: "Lộ trình ôn cấp tốc" (interview prep plan, 11/12/2026). A member enters the interview date (1-30 days away);
-- the API lays existing questions (and notebook pages) out day by day, weak level-test topics first. One plan per
-- member; regenerating replaces the items (done ticks carry over for the same item). At most 30 days x ~7 items.

-- Learning order of a question inside its topic (frontmatter `order:`, scripts/interview-subtopics.mjs: easy to hard).
-- The web app pushes it with the catalog; null until the next push.
alter table content_item add column ord int;

create table study_plan (
    id             bigserial    primary key,
    user_id        bigint       not null unique references app_user (id) on delete cascade,
    interview_date date         not null,
    -- Day 1 of the plan (Asia/Ho_Chi_Minh), the day it was (re)generated.
    start_date     date         not null,
    target_level   varchar(8)   not null constraint study_plan_level_check
        check (target_level in ('junior', 'middle', 'senior')),
    focus_topics   text[]       not null default '{}',
    weak_topics    text[]       not null default '{}',
    created_at     timestamptz  not null default now(),
    updated_at     timestamptz  not null default now(),
    constraint study_plan_days_check check (interview_date > start_date and interview_date - start_date <= 30)
);

-- kind question: ref = question slug; kind notebook: ref = '<notebook id>/<page id>'. Titles, access and visibility
-- are read from the catalog when the plan is shown (a question hidden later disappears from the plan).
create table study_plan_item (
    id       bigserial    primary key,
    plan_id  bigint       not null references study_plan (id) on delete cascade,
    day      smallint     not null constraint study_plan_item_day_check check (day between 1 and 30),
    position smallint     not null,
    kind     varchar(16)  not null constraint study_plan_item_kind_check check (kind in ('question', 'notebook')),
    topic    varchar(64)  not null,
    ref      varchar(200) not null,
    done_at  timestamptz,
    constraint study_plan_item_slot_key unique (plan_id, day, position)
);

-- Sidebar entry in "Của tôi" for signed-in members, right after Tiến độ.
insert into menu_item (key, group_key, label_vi, label_en, path, icon, sort_order, audience, badge) values
    ('plan', 'mine', 'Lộ trình ôn', 'Prep plan', '/me/plan/', 'calendar-check', 15, 'MEMBER', 'NEW');
