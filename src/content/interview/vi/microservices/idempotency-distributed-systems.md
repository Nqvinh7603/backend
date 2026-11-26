---
title: "Idempotency là gì và vì sao hệ thống phân tán cần nó?"
level: junior
access: free
order: 90
tags: [idempotency, delivery-semantics, distributed-systems]
posts: [idempotency-trong-he-thong-phan-tan]
related: [idempotency-key-external-call-timeout, timeout-retry-backoff-jitter, webhook-handler-security-ordering]
---

## Trả lời ngắn

Thao tác idempotent cho cùng trạng thái cuối dù chạy một hay nhiều lần. Hệ thống phân tán cần nó vì bên gửi không phân biệt được "request bị mất" với "response bị mất", nên phải retry, và retry biến mọi kênh thành at-least-once. Bên nhận idempotent thì retry không gây hại. Cách chắc chắn nhất là unique constraint trong DB, không phải kiểm tra bằng code.

## Giải thích sâu

### Delivery semantics

| Ngữ nghĩa | Cách làm | Rủi ro |
|---|---|---|
| At-most-once | Không retry | Mất |
| At-least-once | Retry tới khi có ack | Trùng |
| Exactly-once | At-least-once + bên nhận khử trùng | Tốn công thiết kế |

Exactly-once delivery qua mạng không tin cậy là không đạt được; cái làm được là **exactly-once processing**: idempotent consumer, dedupe store, unique constraint.

### Vì sao check-then-insert không đủ

```java
if (!repo.existsByRequestId(id)) repo.save(order); // race
```

Hai request đồng thời cùng thấy "chưa có" rồi cùng insert. Chỉ unique constraint (`UNIQUE (user_id, request_id)`) mới thấy mọi request song song và chặn bản ghi thứ hai; bắt `DuplicateKeyException` rồi trả kết quả cũ.

### Distributed lock không thay được idempotency

Lock chỉ ngăn hai lần chạy cùng lúc. Retry tới sau khi lần đầu nhả lock vẫn chạy lại; lock còn có thể hết hạn khi lần đầu chưa xong. Idempotency cần bản ghi **bền** rằng việc đã làm; lock chỉ là tối ưu giảm tranh chấp.

Các kỹ thuật khác: UPDATE có điều kiện trên trạng thái (`WHERE status = 'PENDING'`), thao tác tự nhiên idempotent (`SET x = 5` thay vì `x = x + 1`), version.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "HTTP method nào idempotent?" → GET, PUT, DELETE theo spec; POST cần idempotency key.
- Kafka idempotent producer chỉ chống trùng giữa producer và broker, consumer vẫn phải khử trùng.
- Ý Senior: chọn khoá dedupe theo nghiệp vụ (event id, `campaign_id + user_id`), không theo thời gian.
- **Hiểu lầm thường gặp:** dùng exactly-once của Kafka là hết trùng. Nó chỉ áp dụng trong phạm vi đọc-xử lý-ghi trên Kafka, không bao gồm DB hay API bên ngoài.
