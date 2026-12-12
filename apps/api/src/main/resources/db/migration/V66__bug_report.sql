-- "Góp ý & báo lỗi" (12/12/2026): a reader (guest or member) sends feedback or a bug report from the floating button,
-- the companion panel or the footer. Admins (contributions.review) triage it: NEW → IN_PROGRESS → FIXED / IGNORED, with a
-- note. Context is attached by the browser (page path without secrets, locale, viewport, last console errors) and the
-- server (user agent, signed-in user). ip_hash is a keyed SHA-256 of the client IP, only for the 5-per-hour limit; it is
-- never returned by the API. (V64: Max credit, V65: banners, V66: AI interview, in PRs opened the same day.)
create table bug_report (
    id             bigserial     primary key,
    kind           varchar(16)   not null constraint bug_report_kind_check check (kind in ('FEEDBACK', 'BUG')),
    status         varchar(16)   not null default 'NEW'
        constraint bug_report_status_check check (status in ('NEW', 'IN_PROGRESS', 'FIXED', 'IGNORED')),
    message        varchar(2000) not null,
    expected       varchar(2000),
    steps          varchar(1000),
    email          varchar(254),
    user_id        bigint        references app_user (id) on delete set null,
    page_url       varchar(1000),
    locale         varchar(8),
    viewport       varchar(32),
    user_agent     varchar(500),
    app_version    varchar(64),
    console_errors varchar(2000),
    has_screenshot boolean       not null default false,
    ip_hash        varchar(64)   not null,
    admin_note     varchar(2000),
    handled_by     bigint        references app_user (id) on delete set null,
    handled_at     timestamptz,
    created_at     timestamptz   not null default now()
);

-- Admin list, newest first; the "Mới" badge count; the per-IP / per-user hourly limit.
create index bug_report_created_ix on bug_report (created_at desc, id desc);
create index bug_report_new_ix on bug_report (created_at) where status = 'NEW';
create index bug_report_ip_created_ix on bug_report (ip_hash, created_at);
create index bug_report_user_created_ix on bug_report (user_id, created_at) where user_id is not null;

-- One optional screenshot per report (PNG / JPEG / WebP, at most 2 MB, metadata stripped), served to admins only.
create table bug_report_screenshot (
    report_id    bigint      primary key references bug_report (id) on delete cascade,
    content_type varchar(16) not null constraint bug_report_screenshot_type_check
        check (content_type in ('image/png', 'image/jpeg', 'image/webp')),
    bytes        bytea       not null
);
