# Trả toàn bộ bảng đơn hàng, không phân trang

`findAll(Sort)` không có giới hạn: bảng `orders` có 2 triệu dòng thì endpoint nạp 2 triệu entity vào persistence context, giữ hết trên heap rồi serialize thành một mảng JSON. Một lần gọi đủ làm đầy heap hoặc giữ connection hàng chục giây; trang quản trị cũng chỉ hiện 20 dòng.

API danh sách luôn cần trang và giới hạn trên. Nhận `Pageable` (mặc định 20, sắp theo `createdAt`), đặt `spring.data.web.pageable.max-page-size` (Spring mặc định cho phép tối đa 2.000) và trả `PagedModel` thay cho `PageImpl`. Bảng lớn, người dùng chỉ bấm "Xem thêm" thì dùng keyset (`where created_at < :cursor`) thay cho OFFSET.
