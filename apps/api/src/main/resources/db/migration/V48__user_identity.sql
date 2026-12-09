-- GitHub sign-in and "Kết nối GitHub" (09/12/2026): sign-in identities other than Google and the password, one row per
-- (user, provider). Google keeps living in app_user.google_sub; this table is for providers added from now on.
--
--   user_identity   provider ('github'), provider_user_id (GitHub's numeric id as text, never the login, which can be
--                   renamed), username / avatar_url refreshed on every GitHub sign-in, linked_at. Unique per provider id
--                   (one GitHub account belongs to one member) and per (user, provider) (one GitHub account per member).
--                   email_verified: this identity proved app_user.email (GitHub's primary verified email was that
--                   address when it was linked), so a GitHub-only account counts as verified like a Google one.
--
-- V48 because open PRs take V46 (pro_max) and V47 (level_test).
-- Expand-only (blue-green safe): a new table no older image reads.
create table user_identity (
    id               bigint       generated always as identity primary key,
    user_id          bigint       not null references app_user (id) on delete cascade,
    provider         varchar(16)  not null constraint user_identity_provider_check check (provider in ('github')),
    provider_user_id varchar(64)  not null,
    username         varchar(100) not null,
    avatar_url       varchar(500),
    email_verified   boolean      not null default false,
    linked_at        timestamptz  not null default now(),
    constraint user_identity_provider_uq unique (provider, provider_user_id),
    constraint user_identity_user_provider_uq unique (user_id, provider)
);
