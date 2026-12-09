**Request changes.** Limiter chạy đúng trong test tuần tự, nhưng kẻ tấn công vượt qua được bằng hai cách khác nhau, tức là PR mất tác dụng chính.

**Chặn merge**
- `AuthRateLimitFilter.java:43-48`: `get`, tăng, `put` không nguyên tử; một đợt 50 lần login song song cùng đọc một count và đều lọt. Dùng `compute`.
- `AuthRateLimitFilter.java:64`: giá trị đầu của `X-Forwarded-For` do client tự đặt; mỗi request một giá trị ngẫu nhiên là có bộ đếm mới. Dùng `getRemoteAddr()`, vốn đã được `forward-headers-strategy: native` xử lý đúng.

**Nên sửa**
- `AuthRateLimitFilter.java:26`: entry không bao giờ bị xoá, map tăng một entry cho mỗi IP mới (hay IP giả) tới khi đầy heap; giới hạn còn tính riêng từng replica. Dùng Caffeine có hết hạn, hoặc Redis để mọi pod dùng chung giới hạn.

**Điểm tốt**
- Chỉ giới hạn `/api/auth/` qua `getServletPath()`, trả `429` kèm `Retry-After`.
- Cấu hình có kiểu và được validate lúc khởi động thay vì chuỗi `@Value`.

**Test nên thêm**
- 50 thread gửi login qua filter, xuất phát cùng lúc nhờ `CountDownLatch`: tối đa 10 request được qua.
- Test gửi 20 request từ cùng một remote address, mỗi request một `X-Forwarded-For` khác nhau, và mong nhận `429` sau 10 lần.
