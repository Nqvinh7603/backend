-- Incident labs (09/12/2026, owner-only until launch): a member is "on call" for a simulated production incident,
-- answers the root-cause question, fixes the service and verifies it in the code-runner sandbox. Labs live in the API
-- jar (classpath:incident-labs/), so slug is plain text.

-- One row per try at a lab. At most one ACTIVE try per member and lab (partial unique index); a finished try keeps its
-- score and the next one starts a new row.
create table incident_lab_attempt (
    id                 uuid        primary key,
    user_id            bigint      not null references app_user (id) on delete cascade,
    slug               text        not null,
    status             varchar(10) not null default 'ACTIVE'
        constraint incident_lab_attempt_status_check check (status in ('ACTIVE', 'RESOLVED', 'ABANDONED')),
    started_at         timestamptz not null default now(),
    hints_used         smallint    not null default 0 check (hints_used between 0 and 3),
    root_cause         varchar(20),
    root_cause_correct boolean,
    root_cause_at      timestamptz,
    fixed_at           timestamptz,
    verify_runs        int         not null default 0,
    score              smallint    check (score between 0 and 100),
    finished_at        timestamptz,
    constraint incident_lab_attempt_finished check ((status = 'ACTIVE') = (finished_at is null))
);

create unique index incident_lab_attempt_one_active on incident_lab_attempt (user_id, slug) where status = 'ACTIVE';
-- List page (best score, tries per lab) and "latest try of this lab".
create index incident_lab_attempt_user_slug on incident_lab_attempt (user_id, slug, started_at desc);

-- One row per verification queued in code_job (no foreign key: code_job rows are purged after 30 days, the verdict is
-- copied here when first read). nonce authenticates the harness' verdict lines; it never leaves the API. files: the
-- submitted editable files, kept until graded to map compiler errors back to the member's files, then dropped.
create table incident_lab_run (
    job_id     uuid        primary key,
    attempt_id uuid        not null references incident_lab_attempt (id) on delete cascade,
    nonce      varchar(64) not null,
    files      jsonb,
    passed     boolean,
    result     jsonb,
    created_at timestamptz not null default now()
);

create index incident_lab_run_attempt on incident_lab_run (attempt_id, created_at desc);
