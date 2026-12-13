-- Least-privilege Postgres role for runners. Idempotent: safe to apply on every deploy (platform.yml does, after the
-- API's Flyway created code_job). The password is set separately, never stored in the repo:
--   alter role sob_runner login password '<generated>';
-- A runner can read what it must run and write back results; it cannot read users, sessions or progress, cannot
-- insert or delete jobs, and cannot touch grading (graded) or expected outputs (they are not in the database at all).
do $$
begin
    if not exists (select from pg_roles where rolname = 'sob_runner') then
        create role sob_runner nologin;
    end if;
end
$$;
grant usage on schema public to sob_runner;
grant select (id, kind, status, created_at, source, inputs, time_ms, memory_mb, output_bytes, runner_id)
    on code_job to sob_runner;
grant update (status, runner_id, claimed_at, lease_until, result, error, finished_at) on code_job to sob_runner;
grant select, insert, update, delete on code_runner to sob_runner;
