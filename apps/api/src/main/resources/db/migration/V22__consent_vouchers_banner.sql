-- Marketing consent, the monthly marketing-mail cap, Pro voucher codes and the site banner (05/12/2026).
-- Expand-only: new nullable columns and new tables; an older API image ignores all of them (blue-green safe).

-- Explicit prior consent to marketing email (Decree 91/2020, Decree 13/2023): set by the unticked sign-up box, the
-- one-time prompt on the home page or the /me toggle; cleared, with marketing_opt_out_at set, by any opt-out
-- (unsubscribe link, /me, "Không, cảm ơn"). Null = never asked, or withdrawn.
alter table app_user add column marketing_consent_at timestamptz;
alter table app_user add column marketing_consent_source varchar(16)
    constraint app_user_marketing_consent_source_check check (marketing_consent_source in ('signup', 'prompt', 'settings'));
-- The X on the home consent card: the card stays hidden for 30 days after this.
alter table app_user add column marketing_prompt_dismissed_at timestamptz;

-- Newsletter subscribers explicitly opted in (the box was always unticked): they count as consented. Time of the
-- last "resubscribe" if the audit log has one, otherwise the time of this backfill.
update app_user u
set marketing_consent_at = coalesce((select max(a.at) from audit_log a
                                     where a.actor_id = u.id and a.action = 'newsletter.resubscribe'), now()),
    marketing_consent_source = 'settings'
where u.notify_new_posts and u.marketing_consent_at is null;

create index app_user_consented_ix on app_user (id) where marketing_consent_at is not null;

-- One row per marketing mail queued to a member (newsletter, re-engagement, offers): the 2-per-calendar-month cap
-- counts these. Kept apart from mail_outbox, which purges finished rows after 30 days.
create table marketing_send (
    id        bigint generated always as identity primary key,
    user_id   bigint      not null references app_user (id) on delete cascade,
    kind      varchar(32) not null,
    queued_at timestamptz not null default now()
);

create index marketing_send_user_ix on marketing_send (user_id, queued_at);

-- Voucher codes for Pro checkout. Exactly one of percent_off / amount_off_vnd. plan_codes: comma-separated plan
-- codes, null = every plan. Redemptions are counted from confirmed orders (payment_order.voucher_code).
create table pro_voucher (
    id              bigint generated always as identity primary key,
    code            varchar(16)  not null constraint pro_voucher_code_uq unique
        constraint pro_voucher_code_format check (code ~ '^[A-Z0-9]{4,16}$'),
    percent_off     int constraint pro_voucher_percent_range check (percent_off between 5 and 90),
    amount_off_vnd  int constraint pro_voucher_amount_range check (amount_off_vnd between 1000 and 10000000),
    plan_codes      varchar(200),
    starts_at       timestamptz,
    ends_at         timestamptz,
    max_redemptions int constraint pro_voucher_max_range check (max_redemptions between 1 and 1000000),
    per_user_limit  int          not null default 1 constraint pro_voucher_per_user_range check (per_user_limit between 1 and 100),
    active          boolean      not null default true,
    created_at      timestamptz  not null default now(),
    created_by      bigint references app_user (id) on delete set null,
    constraint pro_voucher_one_discount check ((percent_off is null) <> (amount_off_vnd is null)),
    constraint pro_voucher_period check (ends_at is null or starts_at is null or ends_at > starts_at)
);

-- Voucher checks at checkout (GET /api/pro/vouchers/{code}), counted per member to stop code guessing; rows older
-- than a day are purged by the Pro retention job.
create table pro_voucher_check (
    id         bigint generated always as identity primary key,
    user_id    bigint      not null references app_user (id) on delete cascade,
    checked_at timestamptz not null default now()
);

create index pro_voucher_check_user_ix on pro_voucher_check (user_id, checked_at);

-- The voucher an order was priced with (null = none); amount_vnd already holds the discounted price, which is
-- what the bank feed matches on.
alter table payment_order add column voucher_code varchar(16);
create index payment_order_voucher_ix on payment_order (voucher_code, user_id)
    where voucher_code is not null and status = 'CONFIRMED';

-- Site-wide top banner, edited by admins. At most one active row (the unique partial index decides).
create table site_banner (
    id         bigint generated always as identity primary key,
    text_vi    varchar(300) not null,
    text_en    varchar(300) not null,
    link       varchar(300) constraint site_banner_link_relative check (link ~ '^/([^/\\].*)?$'),
    starts_at  timestamptz,
    ends_at    timestamptz,
    active     boolean      not null default false,
    created_at timestamptz  not null default now(),
    updated_at timestamptz  not null default now(),
    updated_by bigint references app_user (id) on delete set null,
    constraint site_banner_period check (ends_at is null or starts_at is null or ends_at > starts_at)
);

create unique index site_banner_one_active_uq on site_banner ((true)) where active;
