`OrderService.placeOrder` giờ publish `OrderPlacedEvent`, mỗi tác vụ phụ của một đơn mới nằm trong listener riêng thay vì nhồi thêm vào service.

**Thay đổi**
- `OrderService`: publish `OrderPlacedEvent` sau khi lưu đơn.
- `OrderEventListeners`: email xác nhận; cộng điểm ở `AFTER_COMMIT` để chỉ đơn đã commit mới được điểm; analytics ở `AFTER_COMMIT` và `@Async` vì collector chậm.
- `LoyaltyService.awardForOrder`: 1 điểm cho mỗi 10.000 đ, ghi vào sổ điểm (`order_id` unique).
- `AsyncConfig`: `eventExecutor` cho các listener async; số thread tăng theo tải, nên lúc traffic tăng đột biến analytics không phải xếp hàng sau một pool cố định.

**Kiểm thử**
- `@SpringBootTest` đặt một đơn với `OrderMailer` và `AnalyticsClient` mock: email gửi một lần, analytics gọi một lần.
- Đơn có dòng không hợp lệ (exception trong `placeOrder`): không cộng điểm.
