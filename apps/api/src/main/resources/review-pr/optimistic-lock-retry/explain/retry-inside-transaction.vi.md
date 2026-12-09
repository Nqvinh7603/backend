# Retry nằm bên trong transaction đã hỏng

Cả vòng lặp nằm trong một `@Transactional`. Lần `saveAndFlush` đầu gặp xung đột version: transaction thành rollback-only, voucher cũ (version 5) vẫn nằm trong persistence context. `findById` lần sau trả lại đúng object đó từ first-level cache, nên lần retry nào cũng gửi `where version = 5` và thất bại. Mỗi lần thử còn gọi `redeemOne()` trên object đó: voucher còn 800 lượt thì request gửi 800 câu UPDATE thất bại rồi ném `VoucherExhaustedException`. User nhận 409 "hết lượt" trong khi voucher vẫn còn 800 lượt.

Sửa: mỗi lần thử là một transaction mới. Đặt retry ở ngoài (method không `@Transactional`, dùng `TransactionTemplate`), tối đa 3 lần. Với bộ đếm bị tranh chấp nhiều thế này, nên dùng `update voucher set remaining = remaining - 1 where id = ? and remaining > 0`: không cần retry.
