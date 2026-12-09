# Lệnh ghi trong AFTER_COMMIT tham gia vào transaction đã commit xong

Listener `AFTER_COMMIT` chạy sau khi database commit nhưng trước khi Spring dọn dẹp, nên `EntityManager` của đơn vẫn gắn với thread và vẫn được coi là đang active. Với `REQUIRED` mặc định, `awardForOrder` tham gia transaction đã xong đó, và lần commit của nó không làm gì vì nó không phải bên mở transaction. `ledger.save` chỉ xếp câu insert vào hàng chờ; không có flush hay commit nào sau đó, và nó bị bỏ khi `EntityManager` đóng. Không exception, không log: mọi đơn đều được 0 điểm.

Sửa: chạy lệnh ghi trong transaction riêng với `@Transactional(propagation = Propagation.REQUIRES_NEW)` trên `awardForOrder` (javadoc `afterCommit` của Spring nói đúng điều này), hoặc cho listener `@Async` để chạy ở thread khác không gắn gì. Thêm test đặt đơn rồi đọc số dư từ database.
