-- Giá gốc mới từ 00:00 01/01/2027 giờ Việt Nam (chủ dự án duyệt 23/12/2026, báo trước trên site từ hôm nay). Đổi theo đồng hồ
-- như V40, không cần deploy lúc nửa đêm. Gói 7 ngày, combo, sổ tay, khoá học và các ưu đãi đã công bố giữ nguyên.
-- Blue-green an toàn: chỉ thêm một cột cho phép null; image cũ đọc cột theo tên nên bỏ qua nó, và tính giá từ next_price_* y
-- như image mới.
--
--   pro_plan.available_until   gói ngừng bán từ lúc này (null = không hẹn). Đơn đã tạo vẫn trả được, người đã mua giữ nguyên.
alter table pro_plan add column available_until timestamptz;

-- Mỗi gói chỉ hẹn được một giá, mà giá 13/12 (V40) của PRO_3M và PRO_LIFE đã có hiệu lực nhưng còn nằm ở ô hẹn: gộp vào
-- price_vnd trước, nên giá đang bán không đổi. Gói mà admin đã lưu sau 13/12 thì ô hẹn đã trống, câu này bỏ qua.
update pro_plan
set price_vnd = next_price_vnd, next_price_vnd = null, next_price_from = null, updated_at = now()
where next_price_from = timestamptz '2026-12-13 00:00:00+07';

update pro_plan p
set next_price_vnd = v.price_vnd, next_price_from = timestamptz '2027-01-01 00:00:00+07', updated_at = now()
from (values ('PRO_1M', 69000), ('PRO_3M', 149000), ('PRO_12M', 349000),
             ('MAX_1M', 149000), ('MAX_3M', 349000), ('MAX_12M', 899000)) as v (code, price_vnd)
where p.code = v.code;

update pro_plan set available_until = timestamptz '2027-01-01 00:00:00+07', updated_at = now() where code = 'PRO_LIFE';

-- Banner Noel của thành viên free (V84, V89; tới 27/12) nói thêm giá gốc sắp đổi. Vẫn một banner, khách giữ banner riêng.
update site_banner
set text_vi = 'Quà Giáng sinh: Pro 3 tháng còn 59.000đ, tới 23:59 27/12. Giá thường 109.000đ, từ 01/01/2027 là 149.000đ.',
    text_en = 'Christmas deal: Pro for 3 months at 59,000đ, until 23:59 Dec 27. Regular price 109,000đ, 149,000đ from Jan 1, 2027.',
    updated_at = now()
where link = '/me/pro/?voucher=NOEL69K';
