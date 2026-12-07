-- New Pro prices from 13/12/2026 00:00 Asia/Ho_Chi_Minh (owner decision 08/12), switched by the clock, not a deploy.
-- Expand-only (blue-green safe): nullable / defaulted columns and one new plan row.
--
--   pro_plan.next_price_vnd / next_price_from  a scheduled price: from next_price_from on it is the plan's price (the
--                                              API reads it at request time). An admin price edit after that instant
--                                              folds it into price_vnd and clears both.
--   pro_plan.available_from                    the plan is not sold (nor listed) before this instant; null = always.
--   payment_order.bonus_months                 launch-week bonus months granted for this order (0 = none). Also the
--                                              marker that makes the grant, and its catch-up job, run once per order.
alter table pro_plan add column next_price_vnd int
    constraint pro_plan_next_price_range check (next_price_vnd between 1000 and 10000000);
alter table pro_plan add column next_price_from timestamptz;
alter table pro_plan add constraint pro_plan_next_price_pair
    check ((next_price_vnd is null) = (next_price_from is null));
alter table pro_plan add column available_from timestamptz;

alter table payment_order add column bonus_months smallint not null default 0
    constraint payment_order_bonus_months_range check (bonus_months between 0 and 12);

-- 1 month: 45.000đ, on sale from 13/12. An older image ignores available_from: only during the blue-green swap of
-- this deploy (seconds) could it list the plan early.
insert into pro_plan (code, name_vi, name_en, price_vnd, months, sort_order, available_from)
values ('PRO_1M', 'Pro 1 tháng', 'Pro 1 month', 45000, 1, 0, timestamptz '2026-12-13 00:00:00+07')
on conflict (code) do update set price_vnd = excluded.price_vnd, months = excluded.months,
    available_from = excluded.available_from, updated_at = now();

-- 3 months: 109.000đ list price from 13/12 (the RAMAT launch voucher keeps its own end date, 12/12).
update pro_plan set next_price_vnd = 109000, next_price_from = timestamptz '2026-12-13 00:00:00+07', updated_at = now()
where code = 'PRO_3M';

-- Lifetime: 299.000đ from 13/12 (499.000đ before). 12 months stays 199.000đ.
update pro_plan set next_price_vnd = 299000, next_price_from = timestamptz '2026-12-13 00:00:00+07', updated_at = now()
where code = 'PRO_LIFE';
