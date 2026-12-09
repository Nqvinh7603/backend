# Báo cáo trả mọi dòng khớp điều kiện, không giới hạn

Không có gì chặn số dòng. Quản lý chọn "từ 2020-01-01" là câu query trả 3 triệu đơn: `JdbcTemplate.query` tạo 3 triệu object `SalesRow` trong một `List`, Jackson serialize hết, một request ngốn hơn 1 GB heap và giữ connection DB hàng chục giây. Hai người cùng làm vậy là đủ đẩy pod vào OutOfMemoryError.

Sửa: màn hình xem thì phân trang: `limit ? offset ?` với kích thước trang tối đa (ví dụ 100), hoặc keyset (`where (o.order_date, o.id) < (?, ?)`) cho trang sâu; thêm `o.id` vào sort để thứ tự giữa các trang ổn định. Cần xuất toàn bộ thì stream ra CSV với `setFetchSize` thay vì gom vào `List`.
