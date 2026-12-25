---
title: "Client gửi cùng idempotency key nhưng body khác (số tiền, order_id)? API thanh toán xử lý thế nào?"
level: senior
access: max
order: 360
subtopic: resilience
tier: extended
tags: [idempotency, payment, api-design, rest]
posts: [rest-api-async-job-va-idempotency-key, idempotency-trong-he-thong-phan-tan]
related: [payment-idempotency-key-failures-ttl, idempotency-key-rest-api, idempotency-distributed-systems, payment-reconciliation-late-ipn]
quiz:
  question: "Lần 1: `Idempotency-Key: abc`, charge 100k cho order 42. Lần 2: cùng key, charge 200k cho order 42. Bạn trả gì?"
  options:
    - "200 OK và charge thêm 100k vì key chỉ chống trùng request"
    - "422: key đã gắn payload khác, không được đổi ý định thanh toán"
    - "200 OK trả kết quả lần 1, bỏ qua body mới im lặng"
    - "400 vì không được reuse key trong 24 giờ"
  answer: 1
  why: "Idempotency key là hợp đồng cho một ý định. Cùng key + hash payload khác = lỗi client; không được áp dụng body mới lên giao dịch cũ. Trả kết quả lần 1 chỉ khi payload khớp."
  wrong:
    - "Key gắn với một ý định thanh toán. Charge thêm dưới cùng key là đúng kiểu trừ tiền hai lần mà key sinh ra để chặn."
    - "Client tưởng đã charge 200k trong khi thực tế là 100k. Lỗi của client bị che đi thay vì lộ ra."
    - "Dùng lại key với cùng payload là retry hợp lệ và được trả kết quả cũ. Lỗi ở đây là payload khác, không phải việc dùng lại."
---

## Trả lời ngắn

Key kèm **hash payload**: hash lệch → **422**; khớp → trả response đã lưu; request đầu còn chạy → **409**.

```mermaid
flowchart TD
  R["Key + hash"] --> L{"Đã có?"}
  L -->|"khớp"| S["Response cũ"]
  L -->|"lệch"| E["422"]
```

**3 ý phải nói:**

1. So hash payload, không chỉ so key.
2. Mismatch là lỗi client, không “merge” body mới.
3. Lớp cuối vẫn là UNIQUE theo `order_id` / ledger; xem [TTL và PROCESSING](https://steelreed.com/interview/microservices/payment-idempotency-key-failures-ttl/).

## 1. Lưu gì trong DB?

Giống biên lai có mã giao dịch: cùng mã mà số tiền khác thì từ chối, không ghi đè.

```sql
CREATE TABLE idempotency_keys (
  key TEXT PRIMARY KEY,
  request_hash BYTEA NOT NULL,
  status TEXT NOT NULL,
  response_status INT,
  response_body JSONB,
  created_at TIMESTAMPTZ NOT NULL
);
```

Hash chỉ gồm field **quyết định charge**: bỏ header trace, timestamp client.

## 2. Khác header REST chung?

[Idempotency key REST](https://steelreed.com/interview/web-api/idempotency-key-rest-api/) mô tả luồng chung; API thanh toán **bắt buộc** kiểm payload vì tiền không undo bằng cache response.

| Tình huống | HTTP |
|---|---|
| Key mới | `201` / `200` sau charge |
| Key cũ, body giống | đúng status và body lần đầu (kể cả lỗi đã lưu) |
| Key cũ, body khác | `422 Unprocessable Content` |
| Key cũ, request đầu chưa xong | `409 Conflict`, client thử lại sau |

## 3. Mobile / SDK hay sai gì?

- Tạo key theo **session** rồi đổi amount giữa chừng → mismatch; hướng dẫn key per **user action**.
- Retry sau crash: các field đem hash phải giống lần đầu; chuẩn hoá trước khi hash (thứ tự field, `100` và `100.0`).
- Webhook IPN: idempotency theo `transaction_id` cổng, không dùng chung header client.

## Câu hỏi nối tiếp

- **Key do client random hay server cấp?** Random UUID ổn nếu lưu server-side; tránh key đoán được.
- **GET có idempotency key không?** Không cần; safe method.
- **Bẫy:** "Cùng key thì luôn 200." Payload khớp thì trả lại đúng status lần đầu; payload khác thì `422`.
