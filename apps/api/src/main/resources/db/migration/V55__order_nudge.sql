-- Nút "Nhắc đơn" trong admin (10/12/2026): admin gửi tay một email nhắc cho đơn Pro còn PENDING.
-- Mỗi đơn tối đa một lần: nudged_at null = chưa nhắc. Ai bấm và lúc nào nằm ở audit_log (pro.order.nudge).
alter table payment_order add column nudged_at timestamptz;
