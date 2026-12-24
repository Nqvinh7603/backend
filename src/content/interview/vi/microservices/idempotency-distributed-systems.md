---
title: "Idempotency là gì và vì sao hệ thống phân tán cần nó?"
level: junior
access: pro
order: 320
subtopic: resilience
tags: [idempotency, delivery-semantics, distributed-systems]
posts: [idempotency-trong-he-thong-phan-tan]
related: [idempotency-key-external-call-timeout, timeout-retry-backoff-jitter, webhook-handler-security-ordering]
quiz:
  question: "Handler `SELECT` xem `payment_id` đã có chưa, chưa có thì `INSERT`. Hai bản retry của cùng request tới cùng lúc. Kết quả?"
  options:
    - "An toàn, vì `SELECT` trước `INSERT` đã đủ chặn trùng"
    - "An toàn nếu có distributed lock, không cần thêm gì khác"
    - "Cả hai có thể cùng thấy chưa có rồi cùng insert; cần unique constraint"
    - "DB tự gộp hai insert giống hệt nhau nên chỉ có một dòng"
  answer: 2
  why: "Check-then-insert có race condition: cả hai cùng đọc thấy trống. Unique constraint trong DB mới chặn chắc; distributed lock chỉ giảm contention, retry tới sau khi lock nhả vẫn chạy lại."
  wrong:
    - "Giữa `SELECT` và `INSERT` có khe hở: hai request cùng đọc thấy trống trước khi bên nào kịp ghi."
    - "Lock có thể hết hạn khi bên giữ bị pause, lúc đó cả hai lại cùng insert. Unique constraint vẫn phải là chốt cuối."
    - "DB không tự gộp dòng. Không có unique constraint thì hai `INSERT` giống hệt nhau cho ra hai dòng."
---

## Trả lời ngắn

Thao tác **idempotent** cho **cùng kết quả** dù chạy nhiều lần. Timeout thì bên gửi phải retry, nên mọi kênh đều có thể **trùng**. Chặn chắc nhất bằng **unique constraint trong DB**.

```mermaid
flowchart TD
  S["Gửi request"] -->|"timeout"| Q["Mất request hay response?"]
  Q -->|"không biết, retry"| D["Bên nhận thấy 2 lần"]
  D --> U["UNIQUE chặn bản thứ hai"]
  U --> R["Trả lại kết quả cũ"]
```

**3 ý phải nói:**

1. Retry là bắt buộc, nên sẽ có trùng.
2. Check rồi insert có race condition.
3. Lock không thay được idempotency.

## 1. Idempotent nghĩa là gì?

Giống nút gọi thang máy: bấm 1 lần hay 10 lần thang vẫn chỉ đến một lần. Nút "Thanh toán" không idempotent thì bấm đúp là trừ tiền hai lần.

| Ngữ nghĩa | Cách làm | Rủi ro |
|---|---|---|
| At-most-once | không retry | mất |
| At-least-once | retry tới khi có ack | trùng |
| Exactly-once | at-least-once + bên nhận khử trùng | tốn công thiết kế |

## 2. Vì sao check rồi insert không đủ?

```java
if (!repo.existsByRequestId(id)) repo.save(order); // hai request cùng thấy "chưa có"
```

- Chỉ **unique constraint** (`UNIQUE (user_id, request_id)`) mới chặn được bản thứ hai khi hai request tới cùng lúc.
- Bắt `DataIntegrityViolationException` rồi **trả kết quả cũ**.

## 3. Distributed lock có thay được không?

**Không.** Lock chỉ ngăn hai lần chạy **cùng lúc**. Retry tới **sau khi** lock nhả vẫn chạy lại, và lock còn có thể hết hạn giữa chừng. Idempotency cần **bản ghi bền** rằng việc đã làm.

Cách khác: `UPDATE ... WHERE status = 'PENDING'`, hoặc `SET x = 5` thay vì `x = x + 1`.

## Câu hỏi nối tiếp

- **HTTP method nào idempotent?** GET, PUT, DELETE theo spec; POST cần idempotency key.
- **Request trùng tới khi bản đầu chưa xong?** Trả 409 để client thử lại sau, không chạy song song.
- **Bẫy:** "Bật exactly-once của Kafka là hết trùng." Nó chỉ áp dụng trong Kafka, không gồm DB hay API bên ngoài.
