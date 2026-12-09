-- Pro Max · Thực chiến (owner decision 09/12/2026): a paid tier above Pro. Expand-only (blue-green safe): new
-- defaulted columns, new tables, new plan rows and one widened check; an older API image ignores all of them.
--
-- Time model: the entitlement table already is a ledger of access periods per user. Every row now names its tier
-- (entitlement.plan = PRO | MAX; every existing row is PRO, so nobody's end date changes). The current tier is the
-- highest tier with an active row. Max runs on top of Pro: granting Max for a duration D from instant A shifts the
-- part of every time-limited Pro row after A by D (rows starting at or after A move by D; a row running across A
-- ends D later), so paid / gifted Pro time is frozen during Max, never lost. Each shift is logged in
-- entitlement_shift (old and new period), so every end date can be explained. Lifetime Pro (no end) needs no shift.

-- Plans and orders know their tier.
alter table pro_plan add column tier varchar(8) not null default 'PRO'
    constraint pro_plan_tier_check check (tier in ('PRO', 'MAX'));

insert into pro_plan (code, name_vi, name_en, price_vnd, months, sort_order, tier) values
    ('MAX_1M', 'Max 1 tháng', 'Max 1 month', 99000, 1, 10, 'MAX'),
    ('MAX_3M', 'Max 3 tháng', 'Max 3 months', 249000, 3, 11, 'MAX'),
    ('MAX_12M', 'Max 12 tháng', 'Max 12 months', 699000, 12, 12, 'MAX')
on conflict (code) do nothing;

--   payment_order.tier               snapshot of the plan's tier (the admin list shows it, confirming grants it)
--   payment_order.lifetime_discount  priced with the lifetime-Pro member discount on Max (20%)
alter table payment_order add column tier varchar(8) not null default 'PRO'
    constraint payment_order_tier_check check (tier in ('PRO', 'MAX'));
alter table payment_order add column lifetime_discount boolean not null default false;

-- Entitlement rows may be Max. Every existing row stays PRO (the column already defaulted to PRO since V12).
alter table entitlement drop constraint entitlement_plan_check;
alter table entitlement add constraint entitlement_plan_check check (plan in ('PRO', 'MAX'));

-- One row per Pro entitlement moved by a Max grant ("frozen during Max"): its period before and after.
create table entitlement_shift (
    id             bigint generated always as identity primary key,
    entitlement_id bigint       not null references entitlement (id) on delete cascade,
    max_id         bigint       not null references entitlement (id) on delete cascade,
    shift_seconds  bigint       not null constraint entitlement_shift_positive check (shift_seconds > 0),
    old_starts_at  timestamptz  not null,
    old_expires_at timestamptz  not null,
    new_starts_at  timestamptz  not null,
    new_expires_at timestamptz  not null,
    created_at     timestamptz  not null default now()
);

create index entitlement_shift_entitlement_ix on entitlement_shift (entitlement_id);

-- Gift codes may give Max days.
alter table pro_gift_code add column tier varchar(8) not null default 'PRO'
    constraint pro_gift_code_tier_check check (tier in ('PRO', 'MAX'));

-- The launch switch (one row): off = Max exists only for staff (preview), nowhere public. The owner turns it on in the
-- admin; launched_at is the first time it went on (the launch offer's 7 days run from there, never reset).
create table pro_max_launch (
    id          int          primary key default 1 constraint pro_max_launch_single check (id = 1),
    enabled     boolean      not null default false,
    launched_at timestamptz,
    updated_at  timestamptz  not null default now(),
    updated_by  bigint references app_user (id) on delete set null
);

insert into pro_max_launch (id) values (1) on conflict do nothing;

-- Launch offer: 30% off every Max plan for the first 7 days after launch. A normal voucher, off and without dates
-- until the owner launches Max (then starts_at = launch, ends_at = launch + 7 days); checkout applies it by itself.
insert into pro_voucher (code, percent_off, plan_codes, per_user_limit, active)
values ('MAXLAUNCH', 30, 'MAX_1M,MAX_3M,MAX_12M', 10, false)
on conflict (code) do nothing;

-- Max-only items a member started (Review PR, incident labs, full projects). The first start of an item is what
-- spends a trial (via = TRIAL); opening it again spends nothing. via = MAX / STAFF: started with full access.
create table feature_use (
    user_id    bigint       not null references app_user (id) on delete cascade,
    feature    varchar(16)  not null constraint feature_use_feature_check
        check (feature in ('REVIEW_PR', 'INCIDENT_LAB', 'PROJECT_FULL')),
    item       varchar(120) not null constraint feature_use_item_format check (item ~ '^[A-Za-z0-9][A-Za-z0-9._/-]*$'),
    via        varchar(8)   not null constraint feature_use_via_check check (via in ('TRIAL', 'MAX', 'STAFF')),
    started_at timestamptz  not null default now(),
    updated_at timestamptz  not null default now(),
    primary key (user_id, feature, item)
);
