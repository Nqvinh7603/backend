---
title: "Lost update và write skew là gì? Isolation level nào chặn được và ứng dụng phải retry ra sao?"
level: senior
access: pro
order: 40
tags: [lost-update, write-skew, serializable, retry]
posts: [transaction-isolation-locking, transaction-ben-trong-mvcc-undo-log]
related: [isolation-levels-read-anomalies, optimistic-vs-pessimistic-locking, jpa-lock-mode-types-pessimistic-write]
---

## Trả lời ngắn

Lost update: hai transaction cùng đọc một giá trị, cùng tính rồi ghi đè, một cập nhật bị mất. Write skew: hai transaction đọc cùng một tập dữ liệu, mỗi bên ghi vào dòng khác nhau, riêng lẻ thì hợp lệ nhưng cộng lại phá bất biến (hai bác sĩ cùng xin nghỉ khi "phải còn ít nhất một người trực"). PostgreSQL REPEATABLE READ chặn lost update (báo lỗi serialization), MySQL REPEATABLE READ thì không. Write skew chỉ SERIALIZABLE hoặc khoá tường minh chặn được.

## Giải thích sâu

MySQL REPEATABLE READ: `UPDATE` là current read, nên mẫu đọc-sửa-ghi trong app (`SELECT` snapshot rồi `UPDATE ... SET balance = ?`) ghi đè im lặng. PostgreSQL REPEATABLE READ phát hiện dòng đã bị transaction khác sửa sau snapshot và ném `could not serialize access due to concurrent update`.

Cách chống lost update ở mọi DB: cập nhật nguyên tử (`SET balance = balance - 100 WHERE balance >= 100`), `SELECT ... FOR UPDATE`, hoặc optimistic locking bằng version.

Write skew cần khoá cả tập đã đọc (`FOR UPDATE` trên các dòng liên quan, hoặc một dòng "điều phối" chung), ràng buộc ở DB, hoặc SERIALIZABLE. PostgreSQL SERIALIZABLE (SSI) không khoá thêm mà theo dõi phụ thuộc đọc-ghi và abort một bên với SQLSTATE `40001`.

Chọn SERIALIZABLE thì ứng dụng phải chuẩn bị:

- Retry toàn bộ transaction khi gặp `40001` (và deadlock `40P01`), có giới hạn số lần và backoff ngẫu nhiên.
- Vòng retry nằm ngoài transaction: transaction đã abort không dùng lại được, phải bắt đầu transaction mới và đọc lại dữ liệu. Trong Spring, retry ở lớp gọi method `@Transactional` (Spring Retry `@Retryable` bọc ngoài), không phải bên trong.
- Transaction ngắn, khai báo `READ ONLY` khi có thể để giảm false positive.
- Tác dụng phụ không lặp lại được (gửi email, gọi API) phải ở ngoài hoặc qua outbox.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: tỷ lệ abort cao thì sao? Đo, giảm phạm vi transaction, cân nhắc khoá tường minh cho điểm nóng.
- Ý Senior: phân biệt rõ hành vi MySQL và PostgreSQL ở cùng tên isolation level.
- **Hiểu lầm thường gặp:** SERIALIZABLE nghĩa là chạy tuần tự từng transaction. Nó chỉ đảm bảo kết quả tương đương một thứ tự tuần tự nào đó.
