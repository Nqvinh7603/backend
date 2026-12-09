# Hai index một cột không phục vụ được truy vấn

Truy vấn là `WHERE merchant_id = ? AND status = ? ORDER BY created_at DESC LIMIT 20`. Index trên `status` gần như vô dụng: 5 giá trị, `PAID` chiếm 60% số dòng. Với `idx_orders_created_at`, Postgres đi ngược cả bảng 50 triệu dòng rồi lọc theo merchant: merchant nhỏ có 300 đơn buộc nó duyệt gần hết bảng, mất hàng chục giây. Merchant lớn thì plan đổi: lấy hết 400.000 đơn `PAID` của merchant rồi sort mỗi lần mở trang. Staging nhanh vì chỉ có vài nghìn dòng.

Sửa: một composite index theo đúng truy vấn, cột so sánh bằng trước, cột sắp xếp cuối: `(merchant_id, status, created_at DESC)`. Postgres đọc thẳng 20 dòng đầu đã đúng thứ tự, không sort. Bỏ hai index một cột, mỗi index làm chậm mọi lần ghi.
