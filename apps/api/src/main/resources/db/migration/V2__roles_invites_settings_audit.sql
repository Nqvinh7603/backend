alter table app_user
    add column role   varchar(16) not null default 'MEMBER'
        constraint app_user_role_check check (role in ('OWNER', 'ADMIN', 'EDITOR', 'MEMBER')),
    add column status varchar(16) not null default 'ACTIVE'
        constraint app_user_status_check check (status in ('ACTIVE', 'DISABLED'));

create index app_user_email_lower_ix on app_user (lower(email));
create index app_user_last_login_ix on app_user (last_login_at desc nulls last, id desc);

create table app_setting (
    key   text primary key,
    value text not null
);

insert into app_setting (key, value) values ('signup_mode', 'OPEN');

create table invite (
    id          uuid primary key,
    email       text        not null constraint invite_email_lower_check check (email = lower(email)),
    role        varchar(16) not null constraint invite_role_check check (role in ('ADMIN', 'EDITOR', 'MEMBER')),
    token_hash  char(64)    not null unique, -- hex SHA-256 of the token; the token itself is never stored
    invited_by  bigint      not null references app_user (id),
    created_at  timestamptz not null default now(),
    expires_at  timestamptz not null,
    accepted_at timestamptz,
    accepted_by bigint references app_user (id),
    revoked_at  timestamptz
);

create index invite_email_ix on invite (email);
create index invite_created_ix on invite (created_at desc);

create table audit_log (
    id       bigint generated always as identity primary key,
    actor_id bigint references app_user (id) on delete set null,
    action   varchar(64) not null,
    target   varchar(255),
    detail   jsonb,
    at       timestamptz not null default now()
);

create index audit_log_at_ix on audit_log (at desc, id desc);
