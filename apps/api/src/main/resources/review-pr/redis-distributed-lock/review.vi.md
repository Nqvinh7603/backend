**Request changes.** Lock này không đảm bảo loại trừ lẫn nhau (mutual exclusion): ngay lượt cron đầu tiên trên 3 pod, một merchant có thể được trả tiền ba lần.

**Chặn merge**
- `RedisLock.java:49` và `:52`: `GET` rồi `SET` là check-then-act; các pod bắn cùng giây đều thắng. Dùng một lệnh `SET NX PX` (`setIfAbsent`).
- `PayoutService.java:11`: lease 10 giây bọc lệnh gọi ngân hàng có timeout 30 giây; lock hết hạn giữa lúc chuyển tiền và một pod đến muộn trả lại cùng số dư.

**Nên sửa**
- `RedisLock.java:58`: `DEL` không so token nên sau mỗi lần hết hạn sẽ xoá lock của người khác; so và xoá trong một Lua script.

**Điểm tốt**
- Token ngẫu nhiên cho mỗi lần giữ, lease cho mọi lock, nhả lock trong `finally`: đủ nguyên liệu đúng, chỉ là chưa ghép lại cho đúng.
- Scheduler cô lập lỗi theo từng merchant, một tài khoản hỏng không làm dừng cả lượt.

**Test nên thêm**
- Hai thread (hay hai instance) gọi `withLock` cùng key, xuất phát cùng lúc nhờ `CountDownLatch`, chạy với Redis thật trong Testcontainers: chỉ đúng một bên được chạy khối lệnh.
- Test cho việc chạy lâu hơn lease, kiểm tra key của người giữ thứ hai vẫn còn sau khi người thứ nhất nhả lock.
