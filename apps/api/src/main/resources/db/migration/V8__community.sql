-- Community: comments (with reports, moderation and bans), opt-in public learning profiles and a precomputed
-- leaderboard. V8 (V9 is reserved for the code runner).

-- Comments on a post (target_key = post slug) or an interview question (target_key = question id "kb-<slug>").
-- One level of replies: a reply's parent is always a top-level comment (enforced in code, parent_id has no parent).
-- status: VISIBLE (shown), HIDDEN (reached the report threshold; waits for a moderator), DELETED (by its author or
-- a moderator; the body is wiped, the row stays so replies keep their place and rate limits keep counting).
create table comment (
    id           bigint generated always as identity primary key,
    target_type  varchar(16)  not null constraint comment_target_type_check check (target_type in ('POST', 'QUESTION')),
    target_key   varchar(200) not null constraint comment_target_key_format check (target_key ~ '^[a-z0-9][a-z0-9/_-]{0,199}$'),
    parent_id    bigint references comment (id) on delete cascade,
    author_id    bigint       not null references app_user (id) on delete cascade,
    body         text         not null constraint comment_body_length check (char_length(body) <= 2000),
    status       varchar(16)  not null default 'VISIBLE'
        constraint comment_status_check check (status in ('VISIBLE', 'HIDDEN', 'DELETED')),
    report_count int          not null default 0,
    created_at   timestamptz  not null default now(),
    edited_at    timestamptz,
    hidden_at    timestamptz,
    deleted_at   timestamptz,
    deleted_by   bigint references app_user (id) on delete set null,
    restored_at  timestamptz,
    restored_by  bigint references app_user (id) on delete set null
);

-- Thread page: top-level comments of a target, newest first (keyset on id).
create index comment_thread_ix on comment (target_type, target_key, id desc) where parent_id is null;
-- Replies of a page of parents, oldest first; also serves "load more replies".
create index comment_replies_ix on comment (parent_id, id) where parent_id is not null;
-- Per-author rate limits (last 20 s, last hour).
create index comment_author_created_ix on comment (author_id, created_at desc);
-- Moderation queue: reported or hidden, newest first.
create index comment_moderation_ix on comment (id desc) where report_count > 0 and status <> 'DELETED';
create index comment_hidden_ix on comment (id desc) where status = 'HIDDEN';

-- Visible comments per thread (top-level + replies), kept in the same transaction as every status change, so the
-- count on a post or question is one primary-key read however long the thread grows.
create table comment_count (
    target_type varchar(16)  not null,
    target_key  varchar(200) not null,
    visible     int          not null default 0 constraint comment_count_non_negative check (visible >= 0),
    primary key (target_type, target_key)
);

-- One report per user per comment; at 3 distinct reporters a VISIBLE comment becomes HIDDEN.
create table comment_report (
    comment_id  bigint       not null references comment (id) on delete cascade,
    reporter_id bigint       not null references app_user (id) on delete cascade,
    reason      varchar(16)  not null constraint comment_report_reason_check
        check (reason in ('SPAM', 'ABUSE', 'OFF_TOPIC', 'OTHER')),
    note        varchar(500),
    created_at  timestamptz  not null default now(),
    primary key (comment_id, reporter_id)
);

create index comment_report_reporter_ix on comment_report (reporter_id);

-- Users who may no longer comment (they can still read and learn).
create table comment_ban (
    user_id    bigint       primary key references app_user (id) on delete cascade,
    banned_by  bigint references app_user (id) on delete set null,
    reason     varchar(500),
    created_at timestamptz  not null default now()
);

create index comment_ban_created_ix on comment_ban (created_at desc, user_id desc);

insert into permission (key, description) values ('comments.moderate', 'Review reported comments and ban commenters');

insert into role_permission (role_id, permission_key)
select r.id, 'comments.moderate' from role r where r.key in ('OWNER', 'ADMIN', 'EDITOR');

-- Public learning profile: private by default; a public profile needs a username (lowercase, unique).
alter table app_user add column username varchar(30)
    constraint app_user_username_format check (username ~ '^[a-z0-9][a-z0-9_-]{1,28}[a-z0-9]$');
alter table app_user add column profile_public boolean not null default false;
alter table app_user add constraint app_user_public_needs_username check (not profile_public or username is not null);
create unique index app_user_username_uq on app_user (username);
create index app_user_public_profiles_ix on app_user (id) where profile_public and status = 'ACTIVE';

-- Stats computed from user_progress.data: by the leaderboard job, or on demand for a public profile (cached here,
-- recomputed when the progress version changes or the row is older than the cache TTL).
create table profile_stats (
    user_id           bigint      primary key references app_user (id) on delete cascade,
    progress_version  bigint      not null,
    streak            int         not null,
    longest_streak    int         not null,
    active_days_week  int         not null,
    questions_learned int         not null,
    questions_week    int         not null,
    vocab_learned     int         not null,
    posts_read        jsonb       not null default '[]',
    activity          jsonb       not null default '[]',
    last_active_day   date,
    computed_at       timestamptz not null default now()
);

-- Leaderboard snapshot, rebuilt by a scheduled job. position is the row order (unique, the keyset for paging),
-- rank the displayed rank (ties share it).
create table leaderboard_entry (
    period      varchar(8)  not null constraint leaderboard_period_check check (period in ('WEEK', 'ALL')),
    metric      varchar(16) not null constraint leaderboard_metric_check check (metric in ('STREAK', 'QUESTIONS')),
    position    int         not null,
    rank        int         not null,
    user_id     bigint      not null references app_user (id) on delete cascade,
    value       int         not null,
    computed_at timestamptz not null,
    primary key (period, metric, position)
);

create index leaderboard_entry_user_ix on leaderboard_entry (user_id);
