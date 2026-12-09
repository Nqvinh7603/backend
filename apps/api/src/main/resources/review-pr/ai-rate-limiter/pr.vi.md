Team security yêu cầu chống brute force cho login và OTP sau đợt credential stuffing tuần trước. PR này thêm rate limit theo IP, nhẹ, đặt trước `/api/auth/**`, không cần hạ tầng mới: không Redis, không thêm thư viện.

**Thay đổi**
- `AuthRateLimitFilter`: fixed window theo IP client (mặc định 10 request mỗi phút), vượt thì trả `429` kèm `Retry-After`. Bộ đếm nằm trong `ConcurrentHashMap` nên filter thread-safe và chỉ tốn vài micro giây, không thêm lượt gọi mạng.
- IP client đọc từ `X-Forwarded-For` vì service chạy sau load balancer.
- `RateLimitProperties` + `app.rate-limit.auth` trong `application.yml`, validate lúc khởi động.

**Kiểm thử**
- MockMvc test: 10 lần login qua, lần thứ 11 nhận `429`, sang window mới thì đếm lại.
- k6 với một instance local: 2.000 req/s, độ trễ không tăng đáng kể.
