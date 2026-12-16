-- Ưu đãi cuối năm chủ dự án duyệt 13/12/2026 (giá đã có từ V76: pro_promo Pro 12 tháng 149.000đ, 28–31/12 giờ Việt Nam,
-- trang giá tự hiện đồng hồ đếm ngược). Thiếu banner: PRO59K hết 20/12, banner Max hết 18/12, nên 28–31/12 không ai thấy
-- lời mời. Banner này cho khách, thành viên free và thành viên Pro (Pro mua thêm thì 12 tháng cộng nối phía sau, 16/12).
-- Mỗi nhóm một banner cùng lúc: banner kiểm tra trình độ của khách (tới 31/12) dừng ở 23:59:59 27/12 để nhường chỗ.
-- Thành viên Max giữ banner riêng của họ.

update site_banner set ends_at = timestamptz '2026-12-27 23:59:59+07'
where link = '/level-test/' and audiences = '{GUEST}' and ends_at > timestamptz '2026-12-27 23:59:59+07';

insert into site_banner (text_vi, text_en, link, audiences, active, starts_at, ends_at)
values ('Ưu đãi cuối năm: Pro 12 tháng chỉ 149.000đ thay vì 199.000đ, tới 23:59 31/12. Đang có Pro thì 12 tháng mới được cộng nối phía sau.',
        'Year-end deal: 12 months of Pro for 149,000đ instead of 199,000đ, until 23:59 Dec 31. Already on Pro? The 12 months start after it.',
        '/me/pro/?plan=PRO_12M', '{GUEST,FREE,PRO}', true, timestamptz '2026-12-28 00:00:00+07',
        timestamptz '2026-12-31 23:59:59+07');
