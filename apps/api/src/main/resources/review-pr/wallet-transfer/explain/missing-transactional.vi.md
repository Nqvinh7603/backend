# Hai lần save không nằm trong một transaction

`transfer` không có `@Transactional`. Mỗi lời gọi repository chạy transaction riêng của `SimpleJpaRepository`: `save(from)` commit việc trừ tiền ngay, rồi mới tới `credit` và `save(to)`. Lỗi xảy ra giữa hai bước (mất kết nối DB, timeout, pod bị kill khi deploy) thì ví gửi đã mất tiền mà ví nhận không được cộng. Atomicity của ACID bị phá ở tầng ứng dụng.

Sửa: đặt `@Transactional` lên `transfer` để hai thay đổi commit hoặc rollback cùng nhau. Trong transaction, entity được dirty checking nên không cần gọi `save`. Khi nhiều người chuyển cùng lúc, khoá hai ví theo thứ tự id (`PESSIMISTIC_WRITE`) để tránh lost update và deadlock.
