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
  why: "Mỗi idempotency key gắn với một ý định thanh toán. Cùng key mà hash payload khác là lỗi client; không được áp dụng body mới lên giao dịch cũ. Chỉ trả kết quả lần 1 khi payload khớp."
  wrong:
    - "Key gắn với một ý định thanh toán. Charge thêm dưới cùng key là đúng kiểu trừ tiền hai lần mà key sinh ra để chặn."
    - "Client tưởng đã charge 200k trong khi thực tế là 100k. Lỗi của client bị che đi thay vì lộ ra."
    - "Dùng lại key với cùng payload là retry hợp lệ và được trả kết quả cũ. Lỗi ở đây là payload khác, không phải việc dùng lại."
---

## Trả lời ngắn

Lưu key kèm hash payload. Hash khớp thì trả response đã lưu, hash lệch thì trả 422, request đầu còn chạy thì trả 409.

```mermaid
flowchart TD
  R["Key + hash"] --> L{"Đã có?"}
  L -->|"khớp"| S["Response cũ"]
  L -->|"lệch"| E["422"]
```

**3 ý phải nói:**

1. So hash payload, không chỉ so key.
2. Hash lệch là lỗi client, không áp body mới.
3. Lớp cuối là UNIQUE theo `order_id`; xem [TTL và PROCESSING](https://steelreed.com/interview/microservices/payment-idempotency-key-failures-ttl/).

## 1. Lưu `request_hash` cùng key để phát hiện body đã đổi

Hai request cùng mang `Idempotency-Key: abc` cho order 42, lần đầu 100k, lần sau 200k. Nếu chỉ so key, server trả lại kết quả lần đầu và client tưởng đã thu được 200k. Vì vậy phải lưu thêm hash của body lần đầu:

```sql
CREATE TABLE idempotency_keys (
  client_id TEXT NOT NULL,
  key TEXT NOT NULL,
  request_hash BYTEA NOT NULL,
  status TEXT NOT NULL,
  response_status INT,
  response_body JSONB,
  created_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (client_id, key)
);
```

Chỉ hash các field quyết định khoản tiền, như số tiền và `order_id`. Bỏ trace id và timestamp vì chúng đổi theo từng lần gửi.

## 2. Mã HTTP cho từng trường hợp dùng lại key

[Idempotency key REST](https://steelreed.com/interview/web-api/idempotency-key-rest-api/) mô tả luồng chung. API thanh toán bắt buộc kiểm thêm payload, vì trừ sai là phải hoàn tiền.

| Tình huống | HTTP |
|---|---|
| Key mới | `201` / `200` sau charge |
| Key cũ, body giống | đúng status và body lần đầu (kể cả lỗi đã lưu) |
| Key cũ, body khác | `422 Unprocessable Content` |
| Key cũ, request đầu chưa xong | `409 Conflict`, client thử lại sau |

## 3. App mobile hay tạo key sai thời điểm

App tạo một key cho cả phiên, khách quay lại đổi số tiền rồi bấm trả, thế là nhận 422. Hãy tạo key mới mỗi lần khách xác nhận thanh toán, và giữ nguyên khi retry.

Server cũng cần chuẩn hoá trước khi hash, vì khác thứ tự field hay `100` với `100.0` vẫn là cùng một yêu cầu.

## Câu hỏi nối tiếp

- **Key do client tạo hay server cấp?** UUID ngẫu nhiên từ client là ổn.
- **Webhook của cổng chống trùng bằng gì?** Bằng `transaction_id` của cổng, vì webhook không mang header của client.
- **Bẫy:** Trả 200 cho mọi request trùng key sẽ giấu lỗi. Lần đầu bị từ chối thì retry cũng nhận lỗi đó.
