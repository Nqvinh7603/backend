-- Chủ dự án 16/12/2026: lấp khoảng 21–27/12 giữa PRO59K (hết 20/12) và ưu đãi cuối năm (Pro 12 tháng 149k, 28–31/12).
-- Pro 3 tháng 69.000đ (giảm 40.000đ từ 109.000đ), 00:00 21/12 tới 23:59:59 27/12 giờ Việt Nam, mỗi người một lần, tự áp ở
-- trang thanh toán (PaymentService.AUTO_VOUCHERS). Banner cho thành viên free: khách giữ banner kiểm tra trình độ (một
-- banner mỗi nhóm cùng lúc). Thẻ Hôm nay (ưu đãi chung, và thẻ "Giữ Pro" cho người có Pro tặng) tự lấy mã trong link này.

insert into pro_voucher (code, amount_off_vnd, plan_codes, starts_at, ends_at, max_redemptions, per_user_limit, active)
values ('NOEL69K', 40000, 'PRO_3M', timestamptz '2026-12-21 00:00:00+07', timestamptz '2026-12-27 23:59:59+07', 200, 1, true)
on conflict do nothing;

insert into site_banner (text_vi, text_en, link, audiences, active, starts_at, ends_at)
values ('Quà Giáng sinh: Pro 3 tháng 69.000đ với mã NOEL69K (tự áp sẵn), tới 23:59 27/12. Giá thường 109.000đ.',
        'Christmas deal: Pro for 3 months at 69,000đ with code NOEL69K (applied for you), until 23:59 Dec 27. Regular price 109,000đ.',
        '/me/pro/?voucher=NOEL69K', '{FREE}', true, timestamptz '2026-12-21 00:00:00+07', timestamptz '2026-12-27 23:59:59+07');
