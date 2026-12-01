---
title: "Idempotency là gì và vì sao hệ thống phân tán cần nó?"
level: junior
access: free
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
  why: "Check-then-insert có race condition: cả hai cùng đọc thấy trống. Unique constraint trong DB mới chặn chắc; distributed lock chỉ giảm tranh chấp, retry tới sau khi lock nhả vẫn chạy lại."
---

## Trả lời ngắn

Thao tác **idempotent** cho **cùng trạng thái cuối** dù chạy một hay nhiều lần. Bên gửi **không phân biệt được "request mất" với "response mất"** nên phải retry, và retry biến mọi kênh thành **at-least-once**; chặn trùng chắc nhất bằng **unique constraint trong DB**.

```mermaid
flowchart TD
  S["Gửi request"] -->|"timeout"| Q["Mất request hay response?"]
  Q -->|"không biết, retry"| D["Bên nhận thấy 2 lần"]
  D --> U["UNIQUE chặn bản thứ hai"]
  U --> R["Trả lại kết quả cũ"]
```

**3 ý phải nói:**

1. **Idempotent** = chạy nhiều lần, **cùng trạng thái cuối**; retry là bắt buộc nên mọi kênh thực chất là **at-least-once**.
2. Dùng **unique constraint** trong DB, bắt lỗi trùng rồi trả kết quả cũ; **check-then-insert** có race condition.
3. **Distributed lock** chỉ giảm tranh chấp, **không thay idempotency**: retry sau khi lock nhả vẫn chạy lại.

## 1. Có những ngữ nghĩa giao nhận nào?

| Ngữ nghĩa | Cách làm | Rủi ro |
|---|---|---|
| At-most-once | Không retry | Mất |
| At-least-once | Retry tới khi có ack | Trùng |
| Exactly-once | At-least-once + bên nhận khử trùng | Tốn công thiết kế |

Exactly-once **delivery** qua mạng không tin cậy là không đạt được; cái làm được là **exactly-once processing**: idempotent consumer, dedupe store, unique constraint.

## 2. Vì sao check-then-insert không đủ?

```java
if (!repo.existsByRequestId(id)) repo.save(order); // race: hai request cùng thấy "chưa có"
```

- Chỉ **unique constraint** (`UNIQUE (user_id, request_id)`) mới thấy mọi request song song và chặn bản thứ hai.
- Bắt `DuplicateKeyException` rồi **trả kết quả cũ**.

## 3. Distributed lock có thay được idempotency không?

- **Không**. Lock chỉ ngăn hai lần chạy **cùng lúc**.
- Retry tới **sau khi** lần đầu nhả lock vẫn chạy lại; lock còn có thể **hết hạn** khi lần đầu chưa xong.
- Idempotency cần **bản ghi bền** rằng việc đã làm; lock chỉ là tối ưu giảm tranh chấp.

## 4. Còn kỹ thuật nào khác?

- **UPDATE có điều kiện** trên trạng thái: `WHERE status = 'PENDING'`.
- Thao tác **tự nhiên idempotent**: `SET x = 5` thay vì `x = x + 1`.
- **Version** (optimistic locking).

## Câu hỏi nối tiếp

- **HTTP method nào idempotent?** GET, PUT, DELETE theo spec; POST cần idempotency key.
- **Khoá dedupe chọn theo gì?** Theo nghiệp vụ (event id, `campaign_id + user_id`), không theo thời gian.
- **Ví dụ đời thường?** Nút gọi thang máy: bấm 1 lần hay 10 lần thang vẫn chỉ đến một lần. Nút "Thanh toán" không có idempotency key thì bấm đúp là trừ tiền hai lần.
- **Request trùng tới khi request đầu chưa xong?** Bản ghi idempotency ở trạng thái `IN_PROGRESS`: trả **409** (hoặc 425/202) để client thử lại sau, không chạy song song; xong thì lưu response để trả lại y nguyên cho lần lặp.
- **Bẫy:** "Dùng exactly-once của Kafka là hết trùng." Nó chỉ áp dụng trong vòng đọc-xử lý-ghi trên Kafka, không bao gồm DB hay API bên ngoài.

::::deep[Idempotent producer của Kafka chống được gì]
`enable.idempotence=true` gắn producer id và số thứ tự cho mỗi batch, nên broker bỏ bản ghi trùng khi **producer retry gửi lên broker**. Nó không biết gì về việc consumer xử lý xong hay chưa: consumer crash trước khi commit offset sẽ đọc lại message và xử lý lần nữa. Vì vậy consumer vẫn phải tự khử trùng (bảng processed_event, upsert).
::::
