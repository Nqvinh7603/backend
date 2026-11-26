-- Pro tier: entitlements (MANUAL / INVITE / PAYMENT), free "request Pro" approvals, paid orders over VietQR with a
-- launch promo, per-day question view log (daily limit, account-sharing alerts) and alerts for admins.
-- V12 (V11 belongs to the code runner).

insert into permission (key, description) values ('members.approve', 'Approve Pro requests, grant or revoke Pro, confirm payments');

insert into role_permission (role_id, permission_key)
select r.id, 'members.approve' from role r where r.key in ('OWNER', 'ADMIN');

-- Paid plans, editable by admins. Prices are whole VND.
create table pro_plan (
    code       varchar(16)  primary key constraint pro_plan_code_format check (code ~ '^[A-Z0-9_]{2,16}$'),
    name_vi    varchar(80)  not null,
    name_en    varchar(80)  not null,
    price_vnd  int          not null constraint pro_plan_price_range check (price_vnd between 1000 and 10000000),
    months     int          not null constraint pro_plan_months_range check (months between 1 and 36),
    active     boolean      not null default true,
    sort_order int          not null default 0,
    updated_at timestamptz  not null default now(),
    updated_by bigint references app_user (id) on delete set null
);

insert into pro_plan (code, name_vi, name_en, price_vnd, months, sort_order) values
    ('PRO_3M', 'Pro 3 tháng', 'Pro 3 months', 79000, 3, 1),
    ('PRO_12M', 'Pro 12 tháng', 'Pro 12 months', 199000, 12, 2);

-- Launch promo (a single row): promo price on one plan for the first `cap` confirmed orders, until ends_on.
create table pro_promo (
    id         int          primary key default 1 constraint pro_promo_single check (id = 1),
    plan_code  varchar(16)  not null references pro_plan (code),
    price_vnd  int          not null constraint pro_promo_price_range check (price_vnd between 1000 and 10000000),
    cap        int          not null constraint pro_promo_cap_range check (cap between 0 and 1000000),
    ends_on    date,
    active     boolean      not null default true,
    updated_at timestamptz  not null default now(),
    updated_by bigint references app_user (id) on delete set null
);

insert into pro_promo (plan_code, price_vnd, cap) values ('PRO_3M', 49000, 100);

-- One order = one bank transfer; `code` is the transfer memo. An order keeps the price it was created with.
create table payment_order (
    id            bigint generated always as identity primary key,
    code          char(7)      not null unique constraint payment_order_code_format check (code ~ '^SR[2-9A-HJKMNP-Z]{5}$'),
    user_id       bigint       not null references app_user (id) on delete cascade,
    plan_code     varchar(16)  not null references pro_plan (code),
    amount_vnd    int          not null constraint payment_order_amount_positive check (amount_vnd > 0),
    regular_vnd   int          not null,
    months        int          not null,
    promo         boolean      not null default false,
    status        varchar(16)  not null default 'PENDING' constraint payment_order_status_check
        check (status in ('PENDING', 'PAID_CLAIMED', 'CONFIRMED', 'EXPIRED', 'CANCELLED')),
    created_at    timestamptz  not null default now(),
    expires_at    timestamptz  not null,
    claimed_at    timestamptz,
    confirmed_at  timestamptz,
    confirmed_by  bigint references app_user (id) on delete set null,
    cancelled_at  timestamptz,
    cancelled_by  bigint references app_user (id) on delete set null,
    cancel_reason varchar(500),
    provider_ref  varchar(200) unique,
    reminded_at   timestamptz
);

-- At most one open order per user (the database enforces it under concurrency).
create unique index payment_order_one_open_uq on payment_order (user_id) where status in ('PENDING', 'PAID_CLAIMED');
create index payment_order_status_ix on payment_order (status, id desc);
create index payment_order_list_ix on payment_order (id desc);
create index payment_order_expiry_ix on payment_order (expires_at) where status = 'PENDING';
create index payment_order_promo_ix on payment_order (plan_code) where promo and status = 'CONFIRMED';

-- Pro access. Active = not revoked, started, not expired. PAYMENT rows stack: each starts where the last one ends.
create table entitlement (
    id                 bigint generated always as identity primary key,
    user_id            bigint       not null references app_user (id) on delete cascade,
    plan               varchar(16)  not null default 'PRO' constraint entitlement_plan_check check (plan in ('PRO')),
    source             varchar(16)  not null constraint entitlement_source_check check (source in ('MANUAL', 'INVITE', 'PAYMENT')),
    starts_at          timestamptz  not null default now(),
    expires_at         timestamptz,
    granted_by         bigint references app_user (id) on delete set null,
    note               varchar(500),
    order_id           bigint unique references payment_order (id) on delete set null,
    created_at         timestamptz  not null default now(),
    revoked_at         timestamptz,
    revoked_by         bigint references app_user (id) on delete set null,
    revoke_reason      varchar(500),
    expiry_notified_at timestamptz,
    constraint entitlement_period_check check (expires_at is null or expires_at > starts_at)
);

create index entitlement_user_ix on entitlement (user_id) where revoked_at is null;
create index entitlement_list_ix on entitlement (id desc) where revoked_at is null;
create index entitlement_expiring_ix on entitlement (expires_at)
    where revoked_at is null and expires_at is not null and expiry_notified_at is null;

-- Free "Xin mở Pro" requests: one pending per user.
create table pro_request (
    id            bigint generated always as identity primary key,
    user_id       bigint       not null references app_user (id) on delete cascade,
    status        varchar(16)  not null default 'PENDING' constraint pro_request_status_check
        check (status in ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED')),
    goal          varchar(500),
    profile_url   varchar(300),
    locale        varchar(2)   not null default 'vi' constraint pro_request_locale_check check (locale in ('vi', 'en')),
    created_at    timestamptz  not null default now(),
    decided_at    timestamptz,
    decided_by    bigint references app_user (id) on delete set null,
    decision_note varchar(500)
);

create unique index pro_request_one_open_uq on pro_request (user_id) where status = 'PENDING';
create index pro_request_status_ix on pro_request (status, id desc);
create index pro_request_list_ix on pro_request (id desc);
create index pro_request_user_ix on pro_request (user_id, created_at desc);

-- Full answers of Pro questions (access = pro) served to a Pro member: one row per (user, local day, question, session), so the daily
-- limit counts distinct questions and account sharing shows as many sessions / countries. Kept 90 days.
create table question_view (
    user_id      bigint       not null references app_user (id) on delete cascade,
    day          date         not null,
    question     varchar(200) not null constraint question_view_key_format check (question ~ '^[a-z0-9][a-z0-9-]*/[a-z0-9][a-z0-9-]*$'),
    session_hash char(64)     not null,
    first_at     timestamptz  not null default now(),
    last_at      timestamptz  not null default now(),
    hits         int          not null default 1,
    ip_hash      char(64),
    country      char(2),
    ua_hash      char(64),
    primary key (user_id, day, question, session_hash)
);

create index question_view_user_first_ix on question_view (user_id, first_at desc);
create index question_view_day_ix on question_view (day);

-- Signals for admins (deduplicated per user, kind and day); mailed in an hourly digest.
create table pro_alert (
    id              bigint generated always as identity primary key,
    user_id         bigint       not null references app_user (id) on delete cascade,
    kind            varchar(16)  not null constraint pro_alert_kind_check
        check (kind in ('LIMIT_HIT', 'MULTI_COUNTRY', 'MULTI_SESSION', 'BURST')),
    day             date         not null,
    detail          varchar(500),
    created_at      timestamptz  not null default now(),
    digested_at     timestamptz,
    acknowledged_at timestamptz,
    acknowledged_by bigint references app_user (id) on delete set null,
    constraint pro_alert_once_per_day unique (user_id, kind, day)
);

create index pro_alert_list_ix on pro_alert (id desc);
create index pro_alert_open_ix on pro_alert (id desc) where acknowledged_at is null;
create index pro_alert_undigested_ix on pro_alert (id) where digested_at is null;

-- Invites may carry Pro (days null = no expiry).
alter table invite add column grant_pro boolean not null default false;
alter table invite add column pro_days int constraint invite_pro_days_range check (pro_days between 1 and 3650);

-- Per-question access (free | pro): frontmatter default in the catalog, admin override in content_status
-- (null = inherit; a 'vi' / 'en' row overrides '*' field by field). A question with no value anywhere is pro.
alter table content_item add column fm_access varchar(8)
    constraint content_item_fm_access_check check (fm_access in ('free', 'pro'));
alter table content_status add column access varchar(8)
    constraint content_status_access_check check (access in ('free', 'pro'));
alter table content_status drop constraint content_status_not_empty;
alter table content_status add constraint content_status_not_empty
    check (status is not null or featured is not null or publish_at is not null or access is not null);
