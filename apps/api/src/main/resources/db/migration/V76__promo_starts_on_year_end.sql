-- Ưu đãi có ngày bắt đầu (13/12/2026) và ưu đãi cuối năm chủ dự án đã duyệt: Pro 12 tháng 149.000đ từ 00:00 28/12 tới
-- 23:59 31/12/2026 (giờ Việt Nam). Expand-only: cột mới cho phép null, null = áp ngay như trước.

alter table pro_promo add column starts_on date;
alter table pro_promo add constraint pro_promo_window check (starts_on is null or ends_on is null or starts_on <= ends_on);

-- Không giới hạn suất (cap = Promo.UNLIMITED): trang giá hiện đồng hồ đếm ngược, không hiện "còn N suất". Lúc viết
-- migration này không có ưu đãi nào đang chạy (GET /api/pro/plans: promo = null ở mọi gói), nên ghi đè dòng duy nhất.
-- Ưu đãi ra mắt Max (mã MAXLAUNCH, tới 18/12) và các mã giảm giá là voucher, không nằm ở bảng này nên không đổi.
update pro_promo
set plan_code = 'PRO_12M', price_vnd = 149000, cap = 1000000, starts_on = date '2026-12-28', ends_on = date '2026-12-31',
    active = true, updated_at = now(), updated_by = null
where id = 1;
