-- Chủ dự án 23/12/2026: ưu đãi Noel của Pro 3 tháng còn 59.000đ (giảm 50.000đ từ 109.000đ), vẫn tới 23:59:59 27/12.
-- Giữ mã NOEL69K vì link và mail đã gửi mang mã này: ai mở link cũ cũng được giá mới. Câu trên banner không nhắc tên mã.
update pro_voucher set amount_off_vnd = 50000 where code = 'NOEL69K';

update site_banner
set text_vi = 'Quà Giáng sinh: Pro 3 tháng còn 59.000đ, tới 23:59 27/12. Giá thường 109.000đ.',
    text_en = 'Christmas deal: Pro for 3 months at 59,000đ, until 23:59 Dec 27. Regular price 109,000đ.',
    updated_at = now()
where link = '/me/pro/?voucher=NOEL69K';
