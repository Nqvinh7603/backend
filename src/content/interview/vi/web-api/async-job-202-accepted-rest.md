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

`POST /exports` chỉ tạo job rồi trả lời ngay, worker chạy nền làm file. Client theo dõi trạng thái job và tải file khi xong.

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

## 1. `POST /exports` trả 202 trước khi có file

Người dùng bấm xuất file 500 MB. Nếu request chờ tới khi file xong, load balancer dễ cắt nó giữa chừng, client thử lại và server chạy thêm một lần export nữa. Tách việc tạo job khỏi việc hỏi trạng thái thì request nào cũng ngắn:

```http
POST /exports            → 202 Accepted  Location: /exports/exp_123
GET  /exports/exp_123    → 200 {"status":"RUNNING","progress":42}
GET  /exports/exp_123    → 200 {"status":"SUCCEEDED","downloadUrl":"https://..."}
```

`201` nói tài nguyên đã tạo xong, client sẽ tưởng tải được ngay. `202` chỉ nói server đã nhận việc.

## 2. Giữ job không bị trùng, mất hoặc treo

- Idempotency key: bấm hai lần vẫn chỉ có một job.
- Outbox: lưu job và message trong cùng transaction, nên job đã lưu thì chắc chắn được gửi cho worker.
- Đọc dữ liệu theo lô và ghi dần ra file, để worker không hết bộ nhớ.
- Heartbeat: worker chết thì worker khác nhận lại job.

## 3. Chọn polling, webhook hay SSE để báo kết quả

Bắt đầu bằng polling, vì client nào cũng làm được và server không phải giữ kết nối. Bên nhận là một server khác thì gửi webhook khi job xong. SSE hợp với trang web cần hiện tiến độ liên tục.

## Câu hỏi nối tiếp

- **Sao không trả thẳng file trong response?** Kết nối im lặng vài phút dễ bị load balancer cắt (AWS ALB mặc định 60 giây), đứt giữa chừng thì phải làm lại từ đầu.
- **Bảo vệ webhook thế nào?** Ký HMAC, kèm timestamp để chặn gửi lại, lọc trùng theo event id.
- **Bẫy:** Trả `200` kèm `"status":"processing"`. Client và công cụ giám sát chỉ nhìn mã HTTP sẽ coi như việc đã xong.
