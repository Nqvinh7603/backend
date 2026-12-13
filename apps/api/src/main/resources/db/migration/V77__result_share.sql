-- V77: shareable result cards (13/12/2026). A member shares one AI-graded answer or one level test result as a public
-- page /s/<id>. The row is a snapshot of what the page shows (never the answer text, never the email); the id is 16
-- random characters (about 82 bits), so pages cannot be enumerated. display_name is set only when the member opted in.
create table result_share (
    id           varchar(16)  primary key constraint result_share_id_format check (id ~ '^[a-z0-9]{16}$'),
    user_id      bigint       not null references app_user (id) on delete cascade,
    kind         varchar(12)  not null constraint result_share_kind_check check (kind in ('AI_GRADE', 'LEVEL_TEST')),
    source_ref   varchar(80)  not null,
    show_name    boolean      not null default false,
    display_name varchar(80),
    lang         varchar(2)   not null constraint result_share_lang_check check (lang in ('vi', 'en')),
    payload      jsonb        not null constraint result_share_payload_size check (octet_length(payload::text) <= 8192),
    created_at   timestamptz  not null default now()
);
-- Sharing the same result twice (same name choice) returns the same page.
create unique index result_share_source_ux on result_share (user_id, kind, source_ref, show_name);
-- Per-member creation limit (count in the last hour).
create index result_share_user_ix on result_share (user_id, created_at desc);
