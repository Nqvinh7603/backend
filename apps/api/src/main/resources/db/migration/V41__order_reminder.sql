-- Nhắc đơn Pro chưa trả trước khi hết hạn (08/12/2026, OrderReminders, mỗi 10 phút).
-- Mỗi đơn tối đa một lần (khoá chính order_id), mỗi người tối đa một lần trong 7 ngày (tra theo user_id, sent_at).
-- variant: PENDING = đơn còn chờ chuyển khoản; CLAIMED = người mua đã bấm "Tôi đã chuyển khoản" mà tiền chưa về.
create table order_reminder (
    order_id bigint      primary key references payment_order (id) on delete cascade,
    user_id  bigint      not null references app_user (id) on delete cascade,
    variant  varchar(16) not null constraint order_reminder_variant_check check (variant in ('PENDING', 'CLAIMED')),
    sent_at  timestamptz not null default now()
);
create index order_reminder_user_ix on order_reminder (user_id, sent_at desc);
