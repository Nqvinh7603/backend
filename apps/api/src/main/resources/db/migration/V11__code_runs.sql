-- Runnable Java exercises: the API queues a job, any number of runner hosts claim it (FOR UPDATE SKIP LOCKED),
-- run it in a throwaway sandbox container and write back raw facts; the API grades against the expected outputs,
-- which never leave the API (the job holds inputs only). Design: apps/runner/README.md.
-- V11: V8 (community) and V10 (content status) are taken by other branches and reach prod first.

create table code_job (
    id           uuid primary key,
    user_id      bigint       not null references app_user (id) on delete cascade,
    exercise     varchar(120) not null,
    mode         varchar(10)  not null constraint code_job_mode_check check (mode in ('RUN', 'SUBMIT')),
    status       varchar(10)  not null default 'QUEUED'
        constraint code_job_status_check check (status in ('QUEUED', 'RUNNING', 'DONE', 'FAILED')),
    source       text         not null constraint code_job_source_size check (octet_length(source) <= 65536),
    -- What the runner needs, nothing more: stdin of each test and the limits.
    inputs       text[]       not null,
    time_ms      int          not null,
    memory_mb    int          not null,
    output_bytes int          not null,
    -- Raw facts from the runner (stdout/stderr/exit/time/memory per test, compiler output) and the API's verdicts.
    result       jsonb,
    graded       jsonb,
    error        varchar(300),
    runner_id    varchar(100),
    created_at   timestamptz  not null default now(),
    claimed_at   timestamptz,
    lease_until  timestamptz,
    finished_at  timestamptz
);

-- Runners claim the oldest queued job; the partial index stays tiny because jobs leave QUEUED within seconds.
create index code_job_queue_ix on code_job (created_at) where status = 'QUEUED';
create index code_job_lease_ix on code_job (lease_until) where status = 'RUNNING';
-- Per-user rate limits (last minute / last 24 h) and "one job in flight per user".
create index code_job_user_ix on code_job (user_id, created_at desc);

-- Runner heartbeats: the API refuses new jobs (503) when no runner was seen recently, instead of queueing forever.
create table code_runner (
    id         varchar(100) primary key,
    slots      int          not null,
    busy       int          not null default 0,
    version    varchar(50),
    started_at timestamptz  not null default now(),
    seen_at    timestamptz  not null default now()
);

-- First accepted submission per exercise.
create table code_solved (
    user_id   bigint       not null references app_user (id) on delete cascade,
    exercise  varchar(120) not null,
    job_id    uuid         not null,
    solved_at timestamptz  not null default now(),
    primary key (user_id, exercise)
);
