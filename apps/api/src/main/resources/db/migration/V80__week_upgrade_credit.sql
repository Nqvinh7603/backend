-- V80: upgrade credit from the 7-day plan (13/12/2026). A member who paid for PRO_7D and buys PRO_1M / 3M / 12M / LIFE
-- within 7 days of that payment gets what they paid for the week off the new order (credit_vnd), once per 7-day order:
-- credit_order_id is the PRO_7D order the credit came from. The API checks at order creation that no CONFIRMED or
-- PAID_CLAIMED order already used it. No unique constraint: money that arrives for a replaced order is still honoured.
alter table payment_order add column credit_order_id bigint references payment_order (id);
create index payment_order_credit_order_ix on payment_order (credit_order_id) where credit_order_id is not null;
