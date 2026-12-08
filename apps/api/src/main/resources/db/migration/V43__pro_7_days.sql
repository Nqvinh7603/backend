-- Pro 7 ngày (owner decision 08/12/2026): 19.000đ for 7 days, sold from 13/12/2026 00:00 Asia/Ho_Chi_Minh.
-- Plans were month-based; a plan (and the order that snapshots it) now lasts either `months` or `days`, never both:
--
--   pro_plan.days       > 0: the plan lasts this many days and months is 0. 0 = month-based (every older row).
--   payment_order.days  the order's snapshot of the plan's days (0 = month-based); confirming grants months + days.
--
-- Expand-only (blue-green safe): the months range only widens (0 allowed), new columns default to 0. An older image
-- reading a 7-day order sees months = 0 and would grant nothing extra, never a month; it cannot meet one anyway
-- (the plan is not sold before 13/12, long after this deploy).
alter table pro_plan drop constraint pro_plan_months_range;
alter table pro_plan add constraint pro_plan_months_range check (months between 0 and 36);
alter table pro_plan add column days smallint not null default 0
    constraint pro_plan_days_range check (days between 0 and 366);
alter table pro_plan add constraint pro_plan_duration check ((months > 0) <> (days > 0));

alter table payment_order add column days smallint not null default 0
    constraint payment_order_days_range check (days between 0 and 366);

-- First (cheapest) in the list. Vouchers with no plan list do not cover it (day plans must be named explicitly).
insert into pro_plan (code, name_vi, name_en, price_vnd, months, days, sort_order, available_from)
values ('PRO_7D', 'Pro 7 ngày', 'Pro 7 days', 19000, 0, 7, -1, timestamptz '2026-12-13 00:00:00+07')
on conflict (code) do update set price_vnd = excluded.price_vnd, months = excluded.months, days = excluded.days,
    sort_order = excluded.sort_order, available_from = excluded.available_from, updated_at = now();
