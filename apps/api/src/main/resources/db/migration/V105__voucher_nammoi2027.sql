-- Ưu đãi đầu năm, chủ dự án duyệt 31/12/2026: giảm 20% cho Pro 3 tháng và ba gói Pro Max, 00:00 01/01 tới 23:59:59 10/01/2027
-- giờ Việt Nam, mỗi người một lần, không giới hạn số suất (max_redemptions null), tự áp ở trang thanh toán
-- (PaymentService.AUTO_VOUCHERS). Mã phần trăm làm tròn xuống nghìn đồng (Voucher.priceFor): Pro 3 tháng và Max 1 tháng
-- 149.000 → 119.000, Max 3 tháng 349.000 → 279.000, Max 12 tháng 899.000 → 719.000. Gói khác giữ giá.
-- Banner cho thành viên free, nối ngay sau banner cuối năm (V83, hết 31/12). Thẻ Hôm nay tự lấy mã trong link này.

insert into pro_voucher (code, percent_off, plan_codes, starts_at, ends_at, max_redemptions, per_user_limit, active)
values ('NAMMOI2027', 20, 'PRO_3M,MAX_1M,MAX_3M,MAX_12M', timestamptz '2027-01-01 00:00:00+07', timestamptz '2027-01-10 23:59:59+07', null, 1, true)
on conflict do nothing;

insert into site_banner (text_vi, text_en, link, audiences, active, starts_at, ends_at)
values ('Đầu năm 2027: giảm 20% Pro 3 tháng và mọi gói Pro Max với mã NAMMOI2027 (tự áp sẵn), tới 23:59 10/01.',
        'New Year 2027: 20% off Pro for 3 months and every Pro Max plan with code NAMMOI2027 (applied for you), until 23:59 Jan 10.',
        '/me/pro/?voucher=NAMMOI2027', '{FREE}', true, timestamptz '2027-01-01 00:00:00+07', timestamptz '2027-01-10 23:59:59+07');
