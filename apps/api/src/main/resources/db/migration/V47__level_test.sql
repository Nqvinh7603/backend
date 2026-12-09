-- "Java backend level test" (09/12/2026), members only, behind app.level-test.public (owner/staff until launch).
-- Round 1: 20 quiz questions, 60 s each, timed here. Round 2 (Pro): one coding problem, 25 min, run by the code runner.
-- The web app pushes the right option of each question's quiz with the catalog; the quiz text stays in Markdown.
alter table content_item add column quiz_answer smallint
    constraint content_item_quiz_answer_check check (quiz_answer between 0 and 3);

-- One attempt. tier is the member's tier when it started (free: round 1 only, pro: both rounds and the full report).
-- status: mcq → (coding, pro only) → done. score / level are the combined result (LevelTestRules); verified = no
-- cheating flag. week_start: the Vietnam Monday of the week it finished in (weekly leaderboard).
create table level_test_attempt (
    id                 bigint generated always as identity primary key,
    public_id          varchar(16) not null constraint level_test_attempt_public_id_key unique,
    user_id            bigint      not null references app_user (id) on delete cascade,
    lang               varchar(2)  not null constraint level_test_attempt_lang_check check (lang in ('vi', 'en')),
    tier               varchar(8)  not null constraint level_test_attempt_tier_check check (tier in ('free', 'pro')),
    status             varchar(8)  not null default 'mcq' constraint level_test_attempt_status_check check (status in ('mcq', 'coding', 'done')),
    total              smallint    not null,
    started_at         timestamptz not null,
    mcq_finished_at    timestamptz,
    mcq_correct        smallint,
    mcq_score          smallint constraint level_test_attempt_mcq_score_check check (mcq_score between 0 and 100),
    code_problem       varchar(120),
    code_started_at    timestamptz,
    code_jobs          uuid[]      not null default '{}',
    code_source        text constraint level_test_attempt_code_size check (octet_length(code_source) <= 65536),
    code_passed        smallint,
    code_total         smallint,
    code_score         smallint constraint level_test_attempt_code_score_check check (code_score between 0 and 100),
    finished_at        timestamptz,
    seconds            integer,
    score              smallint constraint level_test_attempt_score_check check (score between 0 and 100),
    level              varchar(8) constraint level_test_attempt_level_check check (level in ('junior', 'middle', 'senior')),
    verified           boolean     not null default false,
    flags              text[]      not null default '{}',
    -- Anti-cheat signals reported by the exam page (counts only grow) and measured here.
    focus_losses       integer     not null default 0,
    fullscreen_exits   integer     not null default 0,
    paste_attempts     integer     not null default 0,
    max_insert         integer     not null default 0,
    week_start         date,
    shared_at          timestamptz
);

-- A member's attempts newest first (limits, history, avoid repeats), the weekly board, the admin list (keyset by id).
create index level_test_attempt_user_ix on level_test_attempt (user_id, started_at desc);
create index level_test_attempt_week_ix on level_test_attempt (week_start, score desc, seconds)
    where status = 'done' and verified and tier = 'pro';
create index level_test_attempt_flagged_ix on level_test_attempt (id desc) where cardinality(flags) > 0;
create index level_test_attempt_problem_ix on level_test_attempt (code_problem, id desc) where code_source is not null;

-- The drawn questions in order. answer is the right option (original position, never sent before grading);
-- options is the shown order (options[k] = original position shown at k). served_at starts the 60 s clock of the
-- question; pick is the original position chosen (null = skipped or timed out).
create table level_test_item (
    attempt_id  bigint       not null references level_test_attempt (id) on delete cascade,
    position    smallint     not null,
    slug        varchar(200) not null,
    topic       varchar(64)  not null,
    area        varchar(16)  not null,
    level       varchar(8)   not null constraint level_test_item_level_check check (level in ('junior', 'mid', 'senior')),
    answer      smallint     not null constraint level_test_item_answer_check check (answer between 0 and 3),
    options     smallint[]   not null,
    served_at   timestamptz,
    answered_at timestamptz,
    pick        smallint constraint level_test_item_pick_check check (pick between 0 and 3),
    correct     boolean,
    timed_out   boolean      not null default false,
    primary key (attempt_id, position)
);

-- Weekly prizes: top 3 verified Pro attempts of a Vietnam week get one more month of Pro. One row per (week, rank)
-- makes the Monday job idempotent; revoked_* when the owner finds fraud (the Pro month is revoked too).
create table level_test_prize (
    id             bigint generated always as identity primary key,
    week_start     date        not null,
    rank           smallint    not null constraint level_test_prize_rank_check check (rank between 1 and 3),
    attempt_id     bigint      not null references level_test_attempt (id) on delete cascade,
    user_id        bigint      not null references app_user (id) on delete cascade,
    entitlement_id bigint,
    granted_at     timestamptz not null,
    revoked_at     timestamptz,
    revoked_by     bigint references app_user (id) on delete set null,
    revoke_reason  varchar(300),
    constraint level_test_prize_week_rank_key unique (week_start, rank)
);

create index level_test_prize_week_ix on level_test_prize (week_start desc);

-- "Thách bạn làm thử": a new account that arrived from a shared result link (?ref=leveltest&by=<public id>).
create table level_test_referral (
    user_id    bigint      primary key references app_user (id) on delete cascade,
    sharer_id  bigint      not null references app_user (id) on delete cascade,
    attempt_id bigint references level_test_attempt (id) on delete set null,
    created_at timestamptz not null
);

create index level_test_referral_sharer_ix on level_test_referral (sharer_id);
