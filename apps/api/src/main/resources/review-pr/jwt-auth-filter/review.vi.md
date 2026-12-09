**Request changes.** Filter tin một token mà chữ ký không hề được kiểm, nên ai cũng đăng nhập được thành bất kỳ user nào, kể cả admin.

**Chặn merge**
- `JwtService.java:45` giải mã payload rồi trả claim luôn, không kiểm `parts[2]`: một payload tự viết `{"sub":"admin","roles":["ADMIN"]}` vẫn qua.

**Nên sửa**
- `JwtService.java:53` trả payload mà không kiểm `exp`, token bị lộ dùng được mãi mãi.
- `application.yml:11` để secret ký thật làm giá trị mặc định; môi trường nào quên `JWT_SECRET` sẽ chạy với khoá mà ai đọc repo cũng biết.

**Điểm tốt**
- Filter dựng `SecurityContext` mới, xoá context khi token lỗi và để tầng authorization quyết định; filter chỉ gắn vào security chain (không phải `@Component`, nên không chạy thêm lần nữa như servlet filter).
- Entry point 401 thay cho 403 mặc định khi chưa đăng nhập.

**Test nên thêm**
- Token bị sửa payload hoặc chữ ký rác nhận 401 ở `/api/orders`, và claim admin giả theo cách đó không có quyền gì.
- Token phát hành cách đây 16 phút (`Clock` cố định) bị từ chối.
