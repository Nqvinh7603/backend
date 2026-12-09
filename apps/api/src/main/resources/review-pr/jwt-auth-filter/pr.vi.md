Các API giờ nhận JWT do `/api/auth/login` trả về, thay cho HTTP Basic.

**Thay đổi**
- `JwtService.parse`: tách token thành 3 phần, đọc payload (`sub`, `roles`) và báo lỗi khi token sai định dạng hoặc thiếu subject.
- `JwtAuthFilter`: đọc header `Authorization: Bearer ...`, dựng `Authentication` với các role `ROLE_*` rồi đặt vào `SecurityContext`. Token lỗi thì xoá context, request đi tiếp như chưa đăng nhập.
- `SecurityConfig`: bỏ `httpBasic`, gắn filter trước `UsernamePasswordAuthenticationFilter`, chưa đăng nhập trả 401.
- `application.yml`: thêm giá trị mặc định cho `security.jwt.secret` để chạy local không cần đặt biến môi trường.

**Kiểm thử**
- Login lấy token, gọi `GET /api/orders` được 200; không gửi token được 401.
- Token của user thường gọi `/api/admin/users` bị 403.
