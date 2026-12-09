`POST /auth/login` đã trả JWT từ `JwtService.issue` cho app mobile, nhưng API vẫn chỉ nhận HTTP Basic. PR này cho API nhận `Authorization: Bearer <jwt>` và bỏ HTTP Basic.

**Thay đổi**
- `JwtService.verify`: tách 3 phần, kiểm chữ ký HMAC theo `alg` trong header (hỗ trợ HS256 và HS512 để sau này đổi thuật toán không phải sửa code), rồi kiểm `exp`.
- Không thêm thư viện JWT nào: chỉ dùng `javax.crypto.Mac` của JDK, ít dependency hơn.
- `Clock` được inject để test được thời điểm hết hạn.
- `JwtAuthenticationFilter` đặt `Authentication` với role lấy từ claim `roles`; token sai trả 401.

**Kiểm thử**
- Unit test: token do `issue` tạo verify thành công; sửa một ký tự ở payload thì bị từ chối.
- Gọi `/admin/reports` bằng token của user thường: 403; của admin: 200.
