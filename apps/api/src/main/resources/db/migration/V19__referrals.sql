-- Member referrals (05/12/2026): every member has a personal link steelreed.com/?ref=r-<code>. The web proxy keeps the
-- code in cookie sr_rf (30 days); an account created with it gets a referral row. Once that account is verified
-- (email link or Google) both sides get +7 days Pro (entitlement source REFERRAL, stacked on the current period).
-- The referrer earns at most 30 days and 10 rewards per calendar month (Asia/Ho_Chi_Minh); one row per referred account.
alter table entitlement drop constraint entitlement_source_check;
alter table entitlement add constraint entitlement_source_check
    check (source in ('MANUAL', 'INVITE', 'PAYMENT', 'REFERRAL'));

-- One code per member, created the first time they open their invite page. 8 chars base32 (a-z, 2-7).
create table referral_code (
    user_id    bigint      primary key references app_user (id) on delete cascade,
    code       varchar(16) not null constraint referral_code_code_key unique,
    created_at timestamptz not null default now()
);

-- PENDING: account created, email not verified yet. REWARDED: both sides got their days (referrer_days is 0 once the
-- referrer hit the monthly cap). BLOCKED: never rewarded (self-referral); reason says why.
create table referral (
    id               bigint generated always as identity primary key,
    referrer_id      bigint      not null references app_user (id) on delete cascade,
    referred_user_id bigint      not null constraint referral_referred_key unique references app_user (id) on delete cascade,
    status           varchar(16) not null default 'PENDING'
        constraint referral_status_check check (status in ('PENDING', 'REWARDED', 'BLOCKED')),
    reason           varchar(40),
    referrer_days    int         not null default 0 constraint referral_referrer_days_check check (referrer_days >= 0),
    referred_days    int         not null default 0 constraint referral_referred_days_check check (referred_days >= 0),
    created_at       timestamptz not null default now(),
    rewarded_at      timestamptz,
    constraint referral_self_check check (referrer_id <> referred_user_id)
);

-- Per-referrer stats and the monthly cap (rewarded rows of this month).
create index referral_referrer_ix on referral (referrer_id, rewarded_at);
-- Admin overview: rewarded this month, top referrers.
create index referral_rewarded_ix on referral (rewarded_at) where status = 'REWARDED';
