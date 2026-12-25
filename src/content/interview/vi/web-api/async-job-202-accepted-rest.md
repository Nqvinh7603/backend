---
status: hidden
title: "Thiết kế API cho tác vụ chạy lâu như export file vài trăm MB thế nào?"
level: senior
access: pro
order: 290
subtopic: rest-design
tier: extended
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
  wrong:
    - "`201` nói tài nguyên đã tạo xong, client sẽ tưởng tải được ngay. Việc đã nhận nhưng chưa xong thì là `202`."
    - "Request mở vài phút sẽ bị timeout của LB, proxy hoặc client cắt, rồi client retry và tạo thêm lần export nữa."
    - "Vẫn là giữ request chờ vài phút, lại thêm GET có side effect: prefetch hay retry sẽ chạy export nhiều lần."
---

## Trả lời ngắn

Việc chạy lâu thì **không giữ request chờ**: `POST /exports` tạo job, trả **`202 Accepted`** kèm **`Location`** để theo dõi; xong thì tải file qua **link có hạn**.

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

1. Trả `202` + `Location`, không phải `201`.
2. File lên storage, trả link có hạn.
3. Báo kết quả: polling, webhook, SSE.

## 1. Luồng API trông thế nào?

Giống gửi đồ đi giặt: tiệm đưa bạn phiếu hẹn (`202` + mã job), bạn quay lại hỏi theo phiếu, không đứng chờ ở quầy.

```http
POST /exports            → 202 Accepted  Location: /exports/exp_123
GET  /exports/exp_123    → 200 {"status":"RUNNING","progress":42}
GET  /exports/exp_123    → 200 {"status":"SUCCEEDED","downloadUrl":"https://..."}
```

## 2. Phía server cần gì?

- **Idempotency key**: bấm hai lần không tạo hai job.
- **Outbox**: lưu job và gửi message trong cùng transaction, không mất job.
- **Đọc dữ liệu theo từng lô**, không nạp hết vào bộ nhớ.
- **Heartbeat**: job treo thì worker khác nhận lại.

## 3. Báo kết quả bằng cách nào?

| Cách | Hợp khi |
|---|---|
| Polling | Đơn giản, mọi client |
| Webhook | Server gọi server |
| SSE | Trình duyệt cần xem tiến độ |

## Câu hỏi nối tiếp

- **Sao không trả thẳng file trong response?** Request vài phút dễ bị load balancer cắt (timeout 60 giây) và không tải tiếp được.
- **Bảo vệ webhook thế nào?** Ký HMAC, kèm timestamp chống gửi lại, lọc trùng theo event id.
- **Bẫy:** "Trả `200` kèm `"status":"processing"` là đủ." `202` + `Location` mới là hợp đồng chuẩn.
