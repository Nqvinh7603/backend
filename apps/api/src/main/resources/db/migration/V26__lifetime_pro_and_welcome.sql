-- Lifetime Pro and new-member activation (05/12/2026). Expand-only (blue-green safe): new nullable / defaulted columns
-- and one new plan row; an older API image ignores all of them.

-- A lifetime plan grants Pro with no end date. months stays NOT NULL (1–36) so an older image still reads the row; it
-- is ignored when lifetime is true (36 is only a placeholder, never used to compute an end date by the new image).
alter table pro_plan add column lifetime boolean not null default false;

insert into pro_plan (code, name_vi, name_en, price_vnd, months, lifetime, sort_order)
values ('PRO_LIFE', 'Pro trọn đời', 'Lifetime Pro', 299000, 36, true, 3)
on conflict (code) do nothing;

-- Vouchers apply only to the plans they name. A voucher with no plan list (= every plan) keeps covering the plans that
-- existed when it was made, never the new lifetime plan. RAMAT is a PRO_3M voucher.
update pro_voucher set plan_codes = 'PRO_3M,PRO_12M' where plan_codes is null;
update pro_voucher set plan_codes = 'PRO_3M' where code = 'RAMAT';

-- Welcome step (/welcome/), per member, on the onboarding row.
--   level      what the member studies for (junior | middle | senior); null = not answered or skipped
--   welcome_at the welcome step was answered or skipped
alter table onboarding add column level varchar(8)
    constraint onboarding_level_check check (level in ('junior', 'middle', 'senior'));
alter table onboarding add column welcome_at timestamptz;

-- The transactional welcome mail: one row per member who got it. The primary key is the "at most once" guarantee (the
-- sender claims the row with insert ... on conflict do nothing in the transaction that queues the mail), like
-- reengage_mail.
create table welcome_mail (
    user_id bigint      primary key references app_user (id) on delete cascade,
    sent_at timestamptz not null default now()
);
