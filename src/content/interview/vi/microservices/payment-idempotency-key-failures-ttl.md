---
title: "API thanh toán có idempotency key: lỗi 500 có lưu lại không, key kẹt `PROCESSING` khi pod chết, client retry sau khi key hết hạn thì xử lý sao?"
level: senior
access: pro
order: 350
subtopic: resilience
tier: extended
tags: [idempotency, payment, reliability, api-design]
posts: [idempotency-trong-he-thong-phan-tan, rest-api-async-job-va-idempotency-key, idempotency-kafka-va-ipn-thanh-toan]
related: [idempotency-key-rest-api, idempotency-key-external-call-timeout, idempotency-distributed-systems, payment-reconciliation-late-ipn]
quiz:
  question: "Key hết hạn sau 24 giờ. App mobile xếp hàng một lần thanh toán lúc mất mạng, 30 giờ sau mới retry với cùng key. Server làm gì để không trừ tiền hai lần?"
  options:
    - "Không cần làm gì: cùng key thì luôn được nhận ra"
    - "Key đã bị xoá nên đây là request mới; phải có ràng buộc nghiệp vụ như UNIQUE theo `order_id` chặn lần trừ thứ hai"
    - "Tăng TTL lên vĩnh viễn để mọi key luôn còn"
    - "Từ chối mọi request có key lạ bằng 404"
  answer: 1
  why: "Hết TTL thì server không còn nhớ key, nên idempotency key không chặn được nữa. Lớp chặn thứ hai là ràng buộc theo đơn hàng: một đơn chỉ có một khoản trừ thành công."
  wrong:
    - "Sau 24 giờ key đã bị xoá, server không còn gì để so, nên lần retry ở giờ thứ 30 trông như một request mới."
    - "Giữ mọi key mãi mãi làm kho key lớn lên không ngừng. Và key chỉ là một lớp, vẫn cần ràng buộc theo đơn hàng."
    - "Request đầu tiên nào cũng mang key lạ, nên từ chối key lạ là chặn mọi thanh toán hợp lệ."
---

## Trả lời ngắn

Đã xử lý thì lưu kết quả và trả lại y như cũ, kể cả lỗi. Chỉ xoá key khi lỗi xảy ra trước mọi tác dụng phụ.

```mermaid
flowchart TD
  R["Request + key"] --> I{"INSERT key<br/>ON CONFLICT?"}
  I -->|"mới"| P["PROCESSING,<br/>locked_until"]
  I -->|"đang chạy"| C["409 + Retry-After"]
  I -->|"đã xong"| S["Trả kết quả đã lưu"]
  P --> X{"Lỗi trước khi<br/>gọi cổng thanh toán?"}
  X -->|"có"| F["Xoá key, cho retry"]
  X -->|"không"| D["Lưu kết quả cuối"]
```

**3 ý phải nói:**

1. Chỉ nhả key khi chưa có tác dụng phụ.
2. Tiếp quản `PROCESSING` phải hỏi cổng trước.
3. Sau TTL, UNIQUE theo đơn chặn trừ hai lần.

## 1. Lưu hay xoá key tuỳ lỗi xảy ra trước hay sau khi gọi cổng

DB lỗi trước khi gọi cổng thì chưa trừ tiền, chạy lại là an toàn. Lỗi sau khi gọi thì có thể đã trừ, nên phải giữ key.

| Lỗi xảy ra lúc | Làm gì với key |
|---|---|
| Validate, thiếu tiền (4xx) | lưu, trả lại y như cũ |
| Trước khi gọi cổng thanh toán (DB tạm lỗi) | xoá key, cho retry chạy lại |
| Sau khi đã gọi cổng | giữ key, trạng thái `UNKNOWN`, hỏi cổng hoặc đối soát |

## 2. `locked_until` cho retry tiếp quản key kẹt `PROCESSING`

```sql
INSERT INTO idem_keys (client_id, key, req_hash, status, locked_until)
VALUES (:c, :k, :h, 'PROCESSING', now() + interval '30 seconds')
ON CONFLICT (client_id, key) DO NOTHING;
```

Pod chết thì key nằm lại ở `PROCESSING`. Sau 30 giây, retry tiếp quản key bằng câu `UPDATE` có điều kiện `locked_until < now()`, nên chỉ một request giành được.

Request đó hỏi cổng xem đã trừ tiền chưa rồi mới gọi lại. Luôn gửi kèm key để cổng cũng chặn trùng.

## 3. Hết TTL 24 giờ, ràng buộc theo `order_id` chặn trừ tiền lần hai

TTL phải dài hơn khoảng thời gian client còn retry. Sau đó key đã bị xoá, nên retry thành request mới.

Lớp chặn còn lại là partial unique index trên bảng thanh toán: `(order_id) WHERE status IN ('PROCESSING', 'UNKNOWN', 'SUCCEEDED')`. Insert dòng thanh toán trước khi gọi cổng, trùng đơn thì dừng.

## Câu hỏi nối tiếp

- **Redis hay DB?** DB: lưu key và kết quả cùng transaction. Redis nhanh nhưng có thể mất key khi failover.
- **Gọi ra cổng ngoài bị timeout?** Xem [claim key khi có lời gọi ra ngoài](https://steelreed.com/interview/microservices/idempotency-key-external-call-timeout/).
- **Bẫy:** Cứ gặp 500 là xoá key thì có lúc cổng đã trừ tiền, và retry trừ thêm lần nữa.
