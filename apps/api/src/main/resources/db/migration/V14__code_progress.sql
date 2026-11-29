-- Per-member progress on runnable exercises ("Luyện code" status, solution unlock). code_job keeps only 30 days of
-- runs (with their source), so counters live here: one row per (member, exercise), bumped once per graded run.
-- code_solved (V11) stays and is still written, so an older API image keeps working during a rollback.

create table code_progress (
    user_id        bigint       not null references app_user (id) on delete cascade,
    exercise       varchar(120) not null,
    runs           int          not null default 0 constraint code_progress_runs_check check (runs >= 0),
    submits        int          not null default 0 constraint code_progress_submits_check check (submits >= 0),
    -- Submissions that compiled but failed a test: three of them unlock the reference solution.
    failed_submits int          not null default 0
        constraint code_progress_failed_check check (failed_submits between 0 and submits),
    solved_at      timestamptz,
    last_at        timestamptz  not null default now(),
    -- The catalog and an exercise page read a member's rows by user_id (the primary key's prefix): one query, no N+1.
    primary key (user_id, exercise)
);

-- Backfill from the runs still in code_job, then from code_solved (which outlives the purge).
insert into code_progress (user_id, exercise, runs, submits, failed_submits, last_at)
select user_id, exercise,
       count(*) filter (where mode = 'RUN'),
       count(*) filter (where mode = 'SUBMIT'),
       count(*) filter (where mode = 'SUBMIT' and (graded ->> 'compiled')::boolean and not (graded ->> 'accepted')::boolean),
       max(created_at)
from code_job
where graded is not null
group by user_id, exercise;

insert into code_progress (user_id, exercise, submits, solved_at, last_at)
select user_id, exercise, 1, solved_at, solved_at from code_solved
on conflict (user_id, exercise) do update set solved_at = excluded.solved_at,
    submits = greatest(code_progress.submits, 1);
