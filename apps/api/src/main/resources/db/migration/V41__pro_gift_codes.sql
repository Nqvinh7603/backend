-- Pro gift codes ("mã tặng Pro", 08/12/2026): an admin-made code worth `days` of Pro, for a campaign post. A member
-- redeems it on /me/pro; when unlock_after_cards > 0 the redemption only RESERVES a slot, and Pro is granted (source
-- GIFT) once the member has learned that many new interview questions (user_progress cards kb-* not in the snapshot
-- taken at redemption). A reservation not unlocked within 7 days EXPIRES and frees its slot.
-- Expand-only: new tables and one more allowed entitlement source; an older API image never writes either.

alter table entitlement drop constraint entitlement_source_check;
alter table entitlement add constraint entitlement_source_check
    check (source in ('MANUAL', 'INVITE', 'PAYMENT', 'REFERRAL', 'CONTRIBUTION', 'GIFT'));

-- slots_taken = RESERVED + UNLOCKED redemptions. Taken with one conditional update
-- (slots_taken < max_redemptions), so concurrent redemptions can never oversubscribe; the check repeats the rule.
create table pro_gift_code (
    id                 bigint generated always as identity primary key,
    code               varchar(20)  not null constraint pro_gift_code_uq unique
        constraint pro_gift_code_format check (code ~ '^[A-Z0-9]{4,20}$'),
    days               int          not null constraint pro_gift_code_days_range check (days between 1 and 366),
    max_redemptions    int          not null constraint pro_gift_code_max_range check (max_redemptions between 1 and 100000),
    valid_from         timestamptz,
    valid_until        timestamptz,
    unlock_after_cards int          not null default 5
        constraint pro_gift_code_unlock_range check (unlock_after_cards between 0 and 200),
    -- true: only members who never had any Pro entitlement (paid, gifted, revoked or expired) may redeem.
    new_members_only   boolean      not null default true,
    campaign           varchar(80),
    note               varchar(300),
    active             boolean      not null default true,
    slots_taken        int          not null default 0,
    created_at         timestamptz  not null default now(),
    created_by         bigint references app_user (id) on delete set null,
    constraint pro_gift_code_period check (valid_until is null or valid_from is null or valid_until > valid_from),
    constraint pro_gift_code_slots check (slots_taken between 0 and max_redemptions)
);

-- One redemption per member and code, whatever its status (an expired hold cannot be redeemed again).
-- baseline_cards: JSON array of the kb-* card keys the member already had at redemption (they never count).
create table pro_gift_redemption (
    id             bigint generated always as identity primary key,
    code_id        bigint       not null references pro_gift_code (id),
    user_id        bigint       not null references app_user (id) on delete cascade,
    status         varchar(16)  not null constraint pro_gift_redemption_status_check
        check (status in ('RESERVED', 'UNLOCKED', 'EXPIRED')),
    redeemed_at    timestamptz  not null,
    hold_until     timestamptz  not null,
    baseline_cards text         not null default '[]',
    unlocked_at    timestamptz,
    pro_until      timestamptz,
    expired_at     timestamptz,
    constraint pro_gift_redemption_once unique (code_id, user_id)
);

-- The unlock/expiry sweep walks the reserved rows by id; /me/pro reads a member's latest redemption.
create index pro_gift_redemption_reserved_ix on pro_gift_redemption (id) where status = 'RESERVED';
create index pro_gift_redemption_user_ix on pro_gift_redemption (user_id, id);
