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

Thao tác idempotent chạy mấy lần cũng để lại cùng kết quả. Gặp timeout thì bên gửi phải gửi lại, nên bên nhận có thể thấy hai lần. Chặn chắc nhất bằng unique constraint.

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

## 1. Timeout buộc bên gửi phải retry

Bấm "Thanh toán" gặp timeout, khách và app đều không biết tiền đã trừ chưa. Có thể request chưa tới nơi, cũng có thể server trừ xong rồi mà câu trả lời rớt trên đường về.

Không gửi lại thì có khi mất đơn (at-most-once). Gửi lại tới khi được xác nhận thì có khi trừ hai lần (at-least-once). Thường người ta gửi lại, rồi để bên nhận loại bản trùng; "exactly-once" thực chất là vậy.

## 2. Race condition khi hai retry cùng tới

```java
if (!repo.existsByRequestId(id)) repo.save(order); // hai request cùng thấy "chưa có"
```

Cả hai kiểm tra trước khi bên nào kịp ghi, nên đơn hàng được lưu hai lần. Thêm `UNIQUE (user_id, request_id)` thì DB chỉ nhận bản đầu. Bản sau ném `DataIntegrityViolationException`; bắt lỗi đó, đọc đơn đã lưu trong một transaction mới rồi trả về.

Gọn hơn nữa: `UPDATE ... WHERE status = 'PENDING'` chạy lần hai không sửa dòng nào, `SET x = 5` chạy lại vẫn là 5, khác `x = x + 1`.

## 3. Distributed lock không thay được idempotency

Distributed lock chỉ ngăn hai lần chạy cùng lúc. Bản retry tới muộn vài giây sẽ lấy được lock và trừ tiền lần nữa. Lock còn có thể hết hạn khi bên giữ bị pause. Phải có bản ghi trong DB rằng việc này đã làm.

## Câu hỏi nối tiếp

- **HTTP method nào idempotent?** Theo spec có GET, PUT, DELETE. POST thì cần idempotency key.
- **Bản trùng tới khi bản đầu còn đang chạy?** Trả 409 để client thử lại sau.
- **Bẫy:** Bật exactly-once của Kafka rồi yên tâm thì DB và API bên ngoài vẫn có thể bị ghi hai lần. Nó chỉ lo phần trong Kafka.
