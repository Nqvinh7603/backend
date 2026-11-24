-- ShedLock: one row per scheduled job; the instance holding the row runs the job (multi-replica safety).
-- Plain timestamp on purpose: with usingDbTime() ShedLock stores UTC wall-clock values (its documented DDL);
-- timestamptz would shift them by the session time zone.
create table shedlock (
    name       varchar(64)  primary key,
    lock_until timestamp    not null,
    locked_at  timestamp    not null,
    locked_by  varchar(255) not null
);

-- Admin user search uses lower(email|name) LIKE '%q%': trigram GIN indexes serve infix matches.
create extension if not exists pg_trgm;
create index app_user_email_trgm_ix on app_user using gin (lower(email) gin_trgm_ops);
create index app_user_name_trgm_ix on app_user using gin (lower(name) gin_trgm_ops);

-- Review queue without a status filter, newest first.
create index contribution_created_ix on contribution (created_at desc, id);

-- Invite list filtered to pending (the common admin view).
create index invite_open_created_ix on invite (created_at desc) where accepted_at is null and revoked_at is null;
