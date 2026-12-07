-- "Hồ sơ dự án" (/me/projects, 07/12/2026): one JSONB document per project a member tells in interviews (stack codes,
-- story fields, which matched questions they can answer). Private to its owner: every query carries user_id, nothing is
-- public or indexed, and deleting the account deletes the dossiers (on delete cascade, like user_progress and board).
-- The pasted build files are never sent here; the browser keeps only the technology codes.
-- Writes replace the whole document under optimistic locking (version, same pattern as user_progress). The app caps a
-- document at 64 KB and a member at 1 dossier (free) or 20 (Pro). The summary columns are computed on every write so the
-- list page never reads the JSON.
create table project_dossier (
    id           bigserial    primary key,
    user_id      bigint       not null references app_user (id) on delete cascade,
    title        varchar(100) not null,
    data         jsonb        not null,
    version      bigint       not null default 1,
    stack        text[]       not null default '{}',
    story_filled smallint     not null default 0,
    answered_ok  integer      not null default 0,
    answered_no  integer      not null default 0,
    pitch_words  integer      not null default 0,
    created_at   timestamptz  not null default now(),
    updated_at   timestamptz  not null default now()
);

-- The list (newest first), the per-member cap and "only the newest is editable after Pro ends" read the same rows.
create index project_dossier_user_created_idx on project_dossier (user_id, created_at desc, id desc);
