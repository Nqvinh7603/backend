**Request changes.** Chuyển tác vụ phụ sang event là hướng đúng, nhưng các listener chạy sai pha của transaction: mail sập thì dừng bán hàng, còn điểm thưởng không bao giờ được lưu.

**Chặn merge**
- `OrderEventListeners.java:28-30`: `@EventListener` thường gửi email ngay trong transaction của đơn; lỗi SMTP rollback đơn, relay chậm giữ connection DB, commit lỗi thì khách vẫn có email xác nhận.
- `LoyaltyService.java:25` (gọi ở `OrderEventListeners.java:37`): `REQUIRED` gọi từ listener `AFTER_COMMIT` tham gia transaction đã commit, nên câu insert vào sổ điểm không bao giờ được flush. Dùng `REQUIRES_NEW`.

**Nên sửa**
- `AsyncConfig.java:16`: `newCachedThreadPool()` không giới hạn số thread; collector analytics chậm là thành hàng nghìn thread. Dùng `ThreadPoolTaskExecutor` có giới hạn.

**Điểm tốt**
- Event mang id và giá trị chứ không mang entity `Order`, listener không bao giờ đụng entity đã detach.
- `order_id` unique trên sổ điểm làm việc cộng điểm idempotent.

**Test nên thêm**
- `@SpringBootTest` với database thật (không mock repository): đặt đơn rồi kiểm tra `loyaltyService.balance(...)` đã tăng.
- Test cho `OrderMailer` ném exception, kiểm tra đơn vẫn được commit.
