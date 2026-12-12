-- V67 (V64: Max credit, V65: banners, V66: bug reports). "Phỏng vấn thử với AI chấm": Claude grades a member's typed answer
-- against SteelReed's own reference answer. Owner-only until the owner sets ANTHROPIC_API_KEY and launches it.

-- Reference answers (key card + "3 ý phải nói" + body, mermaid stripped) pushed by the web app, which owns the Markdown.
-- Only ever read server side to build the grading prompt; never sent to a browser by this feature.
create table content_reference (
    slug       varchar(200) not null,
    lang       varchar(2)   not null constraint content_reference_lang_check check (lang in ('vi', 'en')),
    hash       varchar(64)  not null,
    body       text         not null constraint content_reference_body_size check (length(body) <= 12000),
    updated_at timestamptz  not null default now(),
    primary key (slug, lang)
);

-- One mock interview. The daily quota counts graded answers (ai_call rows with outcome OK), not sessions.
create table ai_interview_session (
    id          bigserial primary key,
    public_id   uuid        not null unique,
    user_id     bigint      not null references app_user (id) on delete cascade,
    lang        varchar(2)  not null constraint ai_interview_session_lang_check check (lang in ('vi', 'en')),
    level       varchar(8)  constraint ai_interview_session_level_check check (level in ('junior', 'mid', 'senior')),
    topic       varchar(64),
    tier        varchar(8)  not null constraint ai_interview_session_tier_check check (tier in ('FREE', 'PRO', 'MAX')),
    created_at  timestamptz not null default now(),
    finished_at timestamptz
);

create index ai_interview_session_user_ix on ai_interview_session (user_id, id desc);

-- The questions of a session, in order, with the member's answers and Claude's grading (JSON as returned).
create table ai_interview_item (
    session_id        bigint       not null references ai_interview_session (id) on delete cascade,
    position          smallint     not null,
    slug              varchar(200) not null,
    topic             varchar(64)  not null,
    title             varchar(300) not null,
    answer            text constraint ai_interview_item_answer_size check (length(answer) <= 4000),
    grade             jsonb,
    score             smallint constraint ai_interview_item_score_check check (score between 0 and 10),
    follow_answer     text constraint ai_interview_item_follow_size check (length(follow_answer) <= 4000),
    follow_grade      jsonb,
    follow_score      smallint constraint ai_interview_item_follow_score_check check (follow_score between 0 and 10),
    answered_at       timestamptz,
    primary key (session_id, position)
);

-- Every Claude call, for the spend panel, the budgets and the quota. local_day / local_month: Vietnam calendar.
-- A member's quota = their OK calls of the day (refusals and failures never count).
create table ai_call (
    id                 bigserial primary key,
    user_id            bigint references app_user (id) on delete set null,
    model              varchar(64)   not null,
    kind               varchar(8)    not null constraint ai_call_kind_check check (kind in ('ANSWER', 'FOLLOW')),
    outcome            varchar(10)   not null
        constraint ai_call_outcome_check check (outcome in ('OK', 'REFUSED', 'TRUNCATED', 'INVALID', 'FAILED')),
    input_tokens       int           not null default 0,
    output_tokens      int           not null default 0,
    cache_write_tokens int           not null default 0,
    cache_read_tokens  int           not null default 0,
    cost_usd           numeric(12, 6) not null default 0,
    refusal_category   varchar(40),
    local_day          date          not null,
    local_month        date          not null,
    created_at         timestamptz   not null default now()
);

create index ai_call_month_ix on ai_call (local_month, user_id);
create index ai_call_day_ix on ai_call (local_day);
create index ai_call_user_day_ok_ix on ai_call (user_id, local_day) where outcome = 'OK';

-- Precomputed month totals (one row per month), so the cap check is one primary-key read per call.
create table ai_spend_month (
    month    date           primary key,
    cost_usd numeric(14, 6) not null default 0,
    calls    int            not null default 0,
    refusals int            not null default 0
);

-- Kill switch (admin panel) and the per-user call spacing (one row per member, also the per-user lock).
create table ai_control (
    id         int primary key constraint ai_control_single check (id = 1),
    paused     boolean     not null default false,
    updated_by bigint references app_user (id) on delete set null,
    updated_at timestamptz not null default now()
);

insert into ai_control (id) values (1);

create table ai_rate (
    user_id bigint primary key references app_user (id) on delete cascade,
    last_at timestamptz not null
);

insert into feature_flag (key, audience, note) values ('ai_interview', 'OWNER', 'Needs ANTHROPIC_API_KEY on the API');
