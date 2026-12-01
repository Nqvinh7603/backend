---
title: "Thiết kế API cho tác vụ chạy lâu như export file vài trăm MB thế nào?"
level: senior
access: pro
order: 290
subtopic: rest-design
tags: [async, rest, api-design, webhook]
posts: [rest-api-async-job-va-idempotency-key]
related: [idempotency-key-rest-api, http-status-codes-rest-api, timeout-budget-sync-service-calls]
quiz:
  question: "API export file 500 MB mất vài phút mới xong. `POST /exports` nên trả về gì?"
  options:
    - "`201 Created` ngay lập tức, dù file chưa được tạo"
    - "`200 OK` và giữ request mở tới khi file xong"
    - "`202 Accepted` kèm `Location: /exports/{id}` để client theo dõi job"
    - "Chuyển sang `GET /exports/run` trả thẳng file cho browser tải"
  answer: 2
  why: "`202` nói đã nhận việc nhưng chưa xong, `Location` trỏ tới trạng thái job. `201` chỉ dùng khi tài nguyên đã tồn tại lúc trả về; giữ request mở thì dính timeout của LB và proxy."
---

## Trả lời ngắn

Việc dài thì **không giữ request đồng bộ**: `POST /exports` tạo job, trả **`202 Accepted`** kèm **`Location: /exports/{id}`**. Xong việc, client tải file thẳng từ storage qua **pre-signed URL có hạn**.

```mermaid
flowchart TD
  C["POST /exports"] -->|"202 + Location"| Q["job vào queue"]
  Q --> W["worker xử lý"]
  W --> S["file lên S3"]
  C -->|"polling / webhook / SSE"| G["GET trạng thái job"]
  S --> G
  G -->|"pre-signed URL"| D["client tải thẳng"]
```

**3 ý phải nói:**

1. `POST` tạo job, trả **`202` + `Location`**; `201` chỉ dùng khi tài nguyên **đã tồn tại** lúc trả về.
2. Worker ghi file lên **object storage**, trạng thái job chứa **pre-signed URL có hạn**.
3. Báo kết quả bằng **polling, webhook hoặc SSE** tuỳ client; chống trùng bằng **idempotency key**, outbox, heartbeat cho job.

## 1. Luồng API trông thế nào?

```http
POST /exports  {"type":"orders","from":"2026-01-01"}
Idempotency-Key: 6f1c...
→ 202 Accepted   Location: /exports/exp_123   {"id":"exp_123","status":"PENDING"}

GET /exports/exp_123
→ 200 {"status":"RUNNING","progress":42}
→ 200 {"status":"SUCCEEDED","downloadUrl":"https://s3...&X-Amz-Expires=900"}
```

Trạng thái: `PENDING → RUNNING → SUCCEEDED | FAILED | CANCELLED`, có `error` khi thất bại.

## 2. Phía server cần gì?

- **Outbox**: lưu job và publish message trong cùng transaction, không mất job.
- **Stream theo cursor**: không load hết vào heap; ghi bằng multipart upload.
- **Idempotency key**: bấm hai lần không tạo hai job; giới hạn số job đồng thời mỗi user.
- **Job treo**: heartbeat + timeout để worker khác nhận lại, đếm số lần thử.

## 3. Báo kết quả bằng cách nào?

| Cách | Hợp khi | Nhược |
|---|---|---|
| Polling | Đơn giản, mọi client | Tốn request; gợi ý `Retry-After` |
| Webhook | Server-to-server | Receiver phải public, xử lý retry/trùng |
| SSE | Browser cần cập nhật tiến độ | Giữ connection, một chiều |
| WebSocket | Tương tác hai chiều | Phức tạp, quá sức cho thông báo job |

## 4. Bảo vệ webhook receiver thế nào?

- Xác thực **chữ ký HMAC** trên raw body bằng secret chung, so sánh constant-time (thời gian không phụ thuộc dữ liệu).
- **Timestamp** trong chữ ký, từ chối sự kiện cũ hơn ~5 phút (chống replay).
- **Dedupe theo event id**: sender retry at-least-once (ít nhất một lần).
- Trả `2xx` nhanh, xử lý bất đồng bộ.

## Câu hỏi nối tiếp

- **Sao không stream file thẳng trong response?** Request vài phút dễ bị LB/proxy cắt (timeout 60s), chiếm thread, không resume được.
- **Dọn file và bảo mật?** Lifecycle rule xoá file sau N ngày, kiểm quyền khi cấp URL, ghi audit vì export là kênh rò rỉ dữ liệu.
- **Huỷ job?** `DELETE /exports/{id}` hoặc `POST .../cancel`; worker kiểm cờ huỷ giữa các lô.
- **Bẫy:** "Trả `200` kèm `"status":"processing"` là đủ." `202` + `Location` là hợp đồng chuẩn mà client và gateway hiểu.
