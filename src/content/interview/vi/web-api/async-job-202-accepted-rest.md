---
title: "Thiết kế API cho tác vụ chạy lâu như export file vài trăm MB thế nào?"
level: senior
access: pro
order: 170
tags: [async, rest, api-design, webhook]
posts: [rest-api-async-job-va-idempotency-key]
related: [idempotency-key-rest-api, http-status-codes-rest-api, timeout-budget-sync-service-calls]
---

## Trả lời ngắn

Không giữ request đồng bộ: `POST /exports` tạo job, trả `202 Accepted` kèm `Location: /exports/{id}`; client theo dõi trạng thái bằng polling, webhook hoặc SSE. Worker xử lý từ queue, ghi file lên object storage (S3), và khi xong trạng thái chứa pre-signed URL có hạn để client tải trực tiếp từ storage. `201` dùng khi tài nguyên đã thực sự tồn tại lúc trả về; `202` khi mới chỉ nhận việc.

## Giải thích sâu

### Luồng
```http
POST /exports  {"type":"orders","from":"2026-01-01"}
Idempotency-Key: 6f1c...
→ 202 Accepted
  Location: /exports/exp_123
  {"id":"exp_123","status":"PENDING"}

GET /exports/exp_123
→ 200 {"status":"RUNNING","progress":42}
→ 200 {"status":"SUCCEEDED","downloadUrl":"https://s3...&X-Amz-Expires=900"}
```
- Lưu job vào DB và publish message trong cùng transaction (outbox) để không mất job.
- Worker stream dữ liệu theo cursor, không load hết vào heap; ghi multipart upload.
- Trạng thái: `PENDING → RUNNING → SUCCEEDED | FAILED | CANCELLED`, có `error` khi thất bại.
- Idempotency key để bấm hai lần không tạo hai job; giới hạn số job đồng thời mỗi user.

### Báo kết quả: chọn cách nào
| Cách | Hợp khi | Nhược |
|---|---|---|
| Polling | Đơn giản, mọi client | Tốn request; gợi ý `Retry-After` |
| Webhook | Server-to-server | Receiver phải public, xử lý retry/trùng |
| SSE | Browser cần cập nhật tiến độ | Giữ connection, một chiều |
| WebSocket | Tương tác hai chiều | Phức tạp, overkill cho thông báo job |

### Bảo vệ webhook receiver
Xác thực chữ ký HMAC trên raw body bằng secret chung, kèm timestamp trong chữ ký và từ chối sự kiện cũ hơn ~5 phút (chống replay); so sánh constant-time. Dedupe theo event id vì sender retry at-least-once; trả `2xx` nhanh và xử lý bất đồng bộ.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: vì sao không stream file trực tiếp trong response? Request vài phút dễ bị LB/proxy cắt (timeout 60s), chiếm thread, và không resume được.
- Senior: đặt lifecycle rule xoá file sau N ngày, kiểm quyền khi cấp URL, ghi audit vì export là kênh rò rỉ dữ liệu.
- Job treo: heartbeat + timeout để worker khác nhận lại; đếm số lần thử.
- **Hiểu lầm thường gặp:** trả `200` kèm `"status":"processing"` là đủ. `202` + `Location` là hợp đồng chuẩn mà client và gateway hiểu.
