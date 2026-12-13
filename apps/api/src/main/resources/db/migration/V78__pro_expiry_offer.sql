-- Ưu đãi khi Pro miễn phí hết hạn (chủ dự án duyệt 13/12/2026): thành viên chưa từng trả tiền, Pro được tặng / cấp vừa
-- hết, được mua Pro 3 tháng 79.000đ trong 48 giờ kể từ lúc hết, mỗi người một lần. Expand-only: bảng mới.

-- Một dòng mỗi người đã dùng cửa sổ ưu đãi (tạo đơn với giá ưu đãi, hoặc được gửi email): khoá chính giữ "mỗi người một
-- lần"; Pro tặng lần sau không mở cửa sổ mới. expired_at = lúc Pro miễn phí hết, cửa sổ tới expired_at + 48 giờ.
create table pro_expiry_offer (
    user_id    bigint      primary key references app_user (id) on delete cascade,
    expired_at timestamptz not null,
    created_at timestamptz not null default now(),
    order_id   bigint      references payment_order (id) on delete set null,
    mailed_at  timestamptz
);

create index pro_expiry_offer_mailed_ix on pro_expiry_offer (mailed_at) where mailed_at is not null;
