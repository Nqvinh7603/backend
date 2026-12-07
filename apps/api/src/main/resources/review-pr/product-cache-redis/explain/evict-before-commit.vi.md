# Xoá cache trước khi transaction đổi giá commit

`redis.delete` chạy bên trong `@Transactional`, tức trước commit. Trong khoảng giữa xoá và commit, một request đọc miss, đọc DB (READ COMMITTED chưa thấy giá mới) và ghi giá cũ vào Redis. Transaction commit xong, cache vẫn giữ giá cũ; cộng với key không TTL thì giá cũ hiện mãi. Transaction rollback thì việc xoá cũng không hoàn tác được, nhưng đó chỉ tốn một lần miss.

Sửa: xoá sau khi commit: `TransactionSynchronization.afterCommit` hoặc phát event rồi xử lý bằng `@TransactionalEventListener(phase = AFTER_COMMIT)`. Vẫn còn cửa sổ nhỏ (reader đọc DB trước commit, ghi cache sau lần xoá), nên giữ TTL làm lưới an toàn; cần chặt hơn thì xoá lần hai sau vài trăm ms hoặc theo CDC.
