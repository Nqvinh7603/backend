-- V75: AWS labs (option A, 13/12/2026). The learner's AWS CLI script or Terraform file runs against aws-emulator in a
-- throwaway sandbox (apps/aws-sandbox); the API grades the output of its own read-only probe commands.

-- Same queue as Java runs, one more column: which sandbox pool may claim the job. Java slots claim JAVA only, AWS lab
-- slots claim AWS_CLI / AWS_TF only (apps/runner JobQueue.CLAIM), so a heavy AWS run never takes a Java slot.
alter table code_job add column kind varchar(10) not null default 'JAVA'
    constraint code_job_kind_check check (kind in ('JAVA', 'AWS_CLI', 'AWS_TF'));
create index code_job_queue_kind_ix on code_job (kind, created_at) where status = 'QUEUED';

-- Runners report each pool apart; the API checks AWS capacity with aws_slots (code runs keep using slots).
alter table code_runner add column aws_slots int not null default 0;
alter table code_runner add column aws_busy int not null default 0;

-- One row per AWS lab run (the job itself, with the script, is purged with code_job after 30 days; this stays for
-- progress and admin stats). id = code_job.id. checks: the graded result once the runner is done.
create table aws_lab_run (
    id          uuid primary key,
    user_id     bigint       not null references app_user (id) on delete cascade,
    lab         varchar(80)  not null,
    script      text         not null constraint aws_lab_run_script_size check (octet_length(script) <= 16384),
    status      varchar(10)  not null default 'QUEUED'
        constraint aws_lab_run_status_check check (status in ('QUEUED', 'DONE', 'FAILED')),
    passed      boolean,
    checks      jsonb,
    queue_ms    int,
    run_ms      int,
    created_at  timestamptz  not null default now(),
    finished_at timestamptz
);
create index aws_lab_run_user_ix on aws_lab_run (user_id, lab, created_at desc);
create index aws_lab_run_created_ix on aws_lab_run (created_at);

insert into feature_flag (key, audience, note) values ('aws_labs', 'OWNER', 'AWS labs on aws-emulator; owner tests first');
