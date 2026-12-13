-- Nhắc đơn lần 2 (13/12/2026, chủ dự án duyệt): đơn đã hiện QR mà chưa trả nhận tối đa hai email nhắc,
-- lần 1 khoảng 1 giờ sau khi thấy QR, lần 2 khoảng 4 giờ trước khi đơn hết hạn (giờ thứ 20 của đơn 24 giờ).
-- seq: 1 = lần nhắc sớm, 2 = lần nhắc trước hạn. Khoá chính đổi từ order_id sang (order_id, seq).
-- Các dòng cũ (một lần nhắc 3 giờ trước hạn) giữ seq = 1.
alter table order_reminder add column seq smallint not null default 1
    constraint order_reminder_seq_check check (seq in (1, 2));
alter table order_reminder drop constraint order_reminder_pkey;
alter table order_reminder add primary key (order_id, seq);
