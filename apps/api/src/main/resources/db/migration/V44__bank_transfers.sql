-- Money safety (08/12/2026): a bank transfer the feed cannot match to an order is never just logged and forgotten.
--
--   bank_transfer   one row per incoming transfer that did not confirm an order on its own: no / unknown code in the
--                   memo, amount different from the order, or a second payment of an order already paid. Unique on
--                   the provider's transaction id, so a webhook retry never adds a second row. The admin queue
--                   "Giao dịch chưa khớp" lists OPEN rows; an admin matches one to an order (confirming it) or marks
--                   it handled with a note (refunded, ignored…).
--   pro_alert       new kind DUPLICATE_PAY: a member has two paid orders created within a day of each other (paid the
--                   old QR after switching plan, then the new one too). Both are confirmed; the admin decides on a refund.
--
-- Expand-only (blue-green safe): a new table, and a CHECK that only widens.
create table bank_transfer (
    id            bigint generated always as identity primary key,
    provider_ref  varchar(200) not null unique,
    amount_vnd    bigint       not null,
    memo          varchar(500),
    order_code    varchar(16),
    reason        varchar(16)  not null
        constraint bank_transfer_reason_check check (reason in ('NO_CODE', 'UNKNOWN_CODE', 'AMOUNT', 'ALREADY_PAID')),
    status        varchar(8)   not null default 'OPEN'
        constraint bank_transfer_status_check check (status in ('OPEN', 'MATCHED', 'HANDLED')),
    received_at   timestamptz  not null,
    handled_at    timestamptz,
    handled_by    bigint references app_user (id) on delete set null,
    matched_order varchar(16),
    note          varchar(500)
);

create index bank_transfer_open_ix on bank_transfer (received_at desc) where status = 'OPEN';
create index bank_transfer_list_ix on bank_transfer (received_at desc, id desc);

alter table pro_alert drop constraint pro_alert_kind_check;
alter table pro_alert add constraint pro_alert_kind_check
    check (kind in ('LIMIT_HIT', 'MULTI_COUNTRY', 'MULTI_SESSION', 'BURST', 'DUPLICATE_PAY'));
