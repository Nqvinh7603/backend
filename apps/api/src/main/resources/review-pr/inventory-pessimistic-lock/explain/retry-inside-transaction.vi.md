# Retry lỗi lock ngay trong transaction đó thì không bao giờ thành công

`lockStock` bắt `PessimisticLockingFailureException` rồi chạy lại query, nhưng transaction đang chạy đã chết. Khi deadlock, PostgreSQL huỷ transaction, MySQL rollback toàn bộ bên bị chọn, Hibernate đánh dấu rollback-only. Trên PostgreSQL lần retry lỗi `current transaction is aborted, commands ignored until end of transaction block`; ở DB khác thì commit lỗi. Lock và hàng đã giữ của các dòng trước đều mất, nên người dùng vẫn nhận lỗi, chỉ muộn hơn và kèm log "retrying" gây hiểu nhầm.

Sửa: bỏ vòng lặp bên trong. Retry từ ngoài transaction: bắt exception quanh lời gọi method `@Transactional`, ở một bean khác, rồi chạy lại cả checkout trong transaction mới, 2 đến 3 lần với backoff ngắn ngẫu nhiên.
