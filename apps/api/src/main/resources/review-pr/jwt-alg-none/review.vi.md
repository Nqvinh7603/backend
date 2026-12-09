**Request changes.** Với code hiện tại, ai cũng giả được token admin mà không cần secret, và không token nào hết hạn; tự viết bước verify JWT thì phải chặt hơn nhiều.

**Chặn merge**
- `JwtService.java:49` và `:64`: thuật toán lấy từ header của token, còn `"none"` map thành chữ ký rỗng, nên token không ký với `"roles":["ADMIN"]` vẫn được nhận.
- `JwtService.java:35` và `:54`: `exp` phát bằng mili giây nhưng so với epoch tính bằng giây, nên bước kiểm hết hạn không bao giờ fail.

**Nên sửa**
- `JwtService.java:101`: so chữ ký bằng `String.equals`; dùng `MessageDigest.isEqual` để so constant-time.

**Điểm tốt**
- `split("\\.", -1)`, lỗi base64 và lỗi JSON đều quy về `InvalidTokenException`, nên input hỏng trả 401 chứ không phải 500.
- Filter được tạo trong `SecurityConfig` thay vì khai báo thành bean, nên không bị đăng ký thêm lần nữa làm servlet filter, và khi bỏ HTTP Basic vẫn có entry point riêng để request chưa xác thực nhận 401 thay vì 403 mặc định của Spring.

**Test nên thêm**
- Tự tạo token với `{"alg":"none"}` và chữ ký rỗng: mong nhận 401.
- Phát token với `Clock` cố định, đẩy đồng hồ lên 16 phút, mong `InvalidTokenException`.
