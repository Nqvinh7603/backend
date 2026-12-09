# Email gửi trong transaction, trước khi commit

`@EventListener` chạy đồng bộ ngay trong `publishEvent`, nên `sendConfirmation` chạy giữa transaction của `placeOrder`. Kéo theo ba chuyện. SMTP relay chết thì exception lan ra khỏi `placeOrder` và rollback đơn: mail sập là dừng bán hàng. Relay chậm 5 giây thì mỗi checkout giữ connection DB thêm 5 giây. Và Hibernate thường chỉ insert row đơn hàng khi flush lúc commit; commit lỗi (vi phạm constraint, failover) thì khách đã nhận xác nhận cho một đơn không tồn tại.

Sửa: `@TransactionalEventListener(phase = AFTER_COMMIT)` cộng `@Async` trên executor có giới hạn, để mail chạy sau commit, ngoài thread của request, lỗi của nó không đụng tới đơn. Nếu email không được phép mất, ghi một row outbox trong transaction của đơn rồi gửi từ đó, có retry.
