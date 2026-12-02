-- Personal access tokens for the IntelliJ / VS Code plugins (02/12/2026). The plugin sends `Authorization: Bearer sr_…`
-- on /api/code/** only; nothing else accepts it. Only the SHA-256 of the secret is stored, the prefix is for display.
create table ide_token (
    id           bigserial    primary key,
    user_id      bigint       not null references app_user (id) on delete cascade,
    name         varchar(60)  not null,
    token_hash   char(64)     not null constraint ide_token_hash_key unique,
    prefix       varchar(12)  not null,
    created_at   timestamptz  not null default now(),
    expires_at   timestamptz  not null,
    last_used_at timestamptz,
    revoked_at   timestamptz
);

-- "My tokens" lists a member's live tokens; the cap (5 active) counts the same rows.
create index ide_token_user_idx on ide_token (user_id) where revoked_at is null;
