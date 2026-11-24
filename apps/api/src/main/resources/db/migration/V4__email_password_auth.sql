-- Email + password accounts next to Google. One user per email: a Google login and a password account for the
-- same (verified) email are the same app_user.
alter table app_user alter column google_sub drop not null;

drop index app_user_email_lower_ix;
create unique index app_user_email_lower_uq on app_user (lower(email));

create table password_credential (
    user_id       bigint primary key references app_user (id) on delete cascade,
    password_hash varchar(255) not null, -- DelegatingPasswordEncoder format, e.g. {bcrypt}$2a$12$...
    verified_at   timestamptz,           -- null until the email link is clicked
    created_at    timestamptz not null default now(),
    updated_at    timestamptz not null default now()
);

create table auth_token (
    id         uuid primary key,
    user_id    bigint      not null references app_user (id) on delete cascade,
    purpose    varchar(16) not null constraint auth_token_purpose_check check (purpose in ('VERIFY_EMAIL', 'RESET_PASSWORD')),
    token_hash char(64)    not null unique, -- hex SHA-256; the token itself is never stored
    created_at timestamptz not null default now(),
    expires_at timestamptz not null,
    used_at    timestamptz
);

create index auth_token_user_ix on auth_token (user_id, purpose) where used_at is null;

create table login_attempt (
    id      bigint generated always as identity primary key,
    email   varchar(320) not null,
    ip      varchar(64)  not null,
    success boolean      not null,
    at      timestamptz  not null default now()
);

create index login_attempt_email_ix on login_attempt (email, at) where not success;
create index login_attempt_ip_ix on login_attempt (ip, at) where not success;

-- Transactional outbox: rows are written in the business transaction and sent by a poller after commit.
create table mail_outbox (
    id              bigint generated always as identity primary key,
    kind            varchar(32)  not null,
    recipient       varchar(320) not null,
    subject         varchar(255) not null,
    html_body       text         not null,
    text_body       text         not null,
    status          varchar(16)  not null default 'PENDING'
        constraint mail_outbox_status_check check (status in ('PENDING', 'SENT', 'FAILED')),
    attempts        int          not null default 0,
    next_attempt_at timestamptz  not null default now(),
    last_error      varchar(1000),
    created_at      timestamptz  not null default now(),
    sent_at         timestamptz
);

create index mail_outbox_due_ix on mail_outbox (next_attempt_at, id) where status = 'PENDING';
create index mail_outbox_recipient_ix on mail_outbox (recipient, kind, created_at);
