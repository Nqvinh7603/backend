-- Chủ dự án duyệt 14/12/2026: từ khi hết RAMAT (39k, 12/12) gói 3 tháng về 109.000đ và không còn đơn nào. Mở lại giá vào
-- cửa: Pro 3 tháng 59.000đ (giảm 50.000đ) tới hết 23:59 20/12 giờ Việt Nam, mỗi người một lần, tự áp ở trang thanh toán
-- (PaymentService.AUTO_VOUCHERS). Banner cho khách và thành viên free; banner combo 179k (cùng đối tượng) dừng sớm để
-- người mới chỉ thấy một lời mời. Không đụng pro_promo (ưu đãi 12 tháng 149k cuối năm vẫn chạy 28–31/12).

insert into pro_voucher (code, amount_off_vnd, plan_codes, starts_at, ends_at, max_redemptions, per_user_limit, active)
values ('PRO59K', 50000, 'PRO_3M', timestamptz '2026-12-14 00:00:00+07', timestamptz '2026-12-20 23:59:59+07', 200, 1, true)
on conflict do nothing;

update site_banner set ends_at = now() where link = '/me/pro/?plan=COMBO_3M_NB_ALL' and ends_at > now();

insert into site_banner (text_vi, text_en, link, audiences, active, starts_at, ends_at)
values ('Pro 3 tháng chỉ 59.000đ với mã PRO59K (tự áp sẵn), tới 23:59 20/12. Giá thường 109.000đ.',
        'Pro for 3 months at 59,000đ with code PRO59K (applied for you), until 23:59 Dec 20. Regular price 109,000đ.',
        '/me/pro/?voucher=PRO59K', '{GUEST,FREE}', true, timestamptz '2026-12-14 00:00:00+07', timestamptz '2026-12-20 23:59:59+07');
