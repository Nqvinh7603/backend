---
title: "Làm sao để client retry POST tạo đơn hàng mà không tạo trùng (idempotency key)?"
level: mid
access: pro
order: 250
subtopic: rest-design
tags: [idempotency, rest, reliability]
posts: [web-va-rest-api, pet-project-api-va-trien-khai, rest-api-async-job-va-idempotency-key]
related: [safe-vs-idempotent-http-methods, async-job-202-accepted-rest, timeout-budget-sync-service-calls, idempotency-distributed-systems]
quiz:
  question: "Client gửi `POST /orders` kèm `Idempotency-Key`, bị timeout, rồi retry. Key nên được sinh lúc nào?"
  options:
    - "Mỗi lần gửi HTTP sinh key mới để server phân biệt các lần thử"
    - "Server sinh key và trả về sau khi tạo đơn thành công"
    - "Một lần khi người dùng bấm đặt hàng, giữ nguyên cho mọi lần retry"
    - "Lấy hash của timestamp lúc gửi từng request"
  answer: 2
  why: "Key định danh thao tác của người dùng, không phải từng lần gửi; retry phải mang đúng key cũ để server trả lại response đã lưu. Key mới mỗi lần thì server coi là đơn mới."
  wrong:
    - "Key mới mỗi lần gửi thì server coi lần retry là thao tác mới và tạo thêm một đơn."
    - "Client bị timeout nên không nhận được response chứa key. Lần retry không có gì để server nhận ra là trùng."
    - "Mỗi lần gửi có timestamp khác nên hash khác: retry mang key khác và bị coi là đơn mới."
---

## Trả lời ngắn

Client sinh một mã cho mỗi thao tác, gửi trong header `Idempotency-Key` và giữ nguyên khi retry. Server lưu mã trong cột `UNIQUE`; gặp lại mã cũ thì trả response đã lưu.

```mermaid
flowchart TD
  R["request + Idempotency-Key"] --> K{"key đã có?"}
  K -->|"chưa"| P["xử lý, lưu response<br/>cùng transaction"]
  K -->|"DONE, cùng hash"| S["trả response đã lưu"]
  K -->|"hash body khác"| E["422"]
  K -->|"đang PROCESSING"| C["409"]
```

**3 ý phải nói:**

1. Sinh mã khi người dùng bấm.
2. Server lưu mã và response.
3. Lưu cùng transaction nghiệp vụ.

## 1. Timeout không cho biết đơn đã tạo hay chưa

`POST /orders` mất 3 giây trong khi client chỉ chờ 2 giây. Client báo lỗi, còn server vẫn tạo xong đơn. Client gửi lại thì có đơn thứ hai, không gửi lại thì có thể mất đơn.

Sinh mã lúc người dùng bấm Đặt hàng thì lần gửi lại mang đúng mã cũ, server nhận ra cùng một thao tác. Sinh mã mới cho từng lần gửi thì server coi là đơn mới.

## 2. Server xử lý `Idempotency-Key`

Server `INSERT` mã với trạng thái `PROCESSING` và commit ngay. Chèn được là lần đầu, xử lý tiếp. Trùng `UNIQUE` thì đọc dòng đang có:

- Hash của body khác lần đầu: trả `422`, vì client dùng lại mã cho đơn khác.
- Còn `PROCESSING`: trả `409`, client chờ rồi thử lại.
- Đã `DONE`: trả nguyên response đã lưu.

## 3. Lưu đơn và response trong cùng transaction

Tạo đơn, lưu response và đổi trạng thái sang `DONE` phải commit cùng nhau. Tách ra mà app tắt ở giữa thì đơn đã có nhưng mã chưa `DONE`.

App tắt trước khi commit thì mã kẹt ở `PROCESSING`. Đặt hạn cho trạng thái này để lần sau được xử lý lại. Mã đã xong thì giữ khoảng 24 giờ.

## Câu hỏi nối tiếp

- **Dùng Redis `SET NX` được không?** Được, nhưng Redis không commit chung với DB. Cần chắc chắn thì lưu mã trong DB.
- **Mã có cần gắn người gọi?** Có, đặt `UNIQUE (client_id, key)` để hai khách hàng không đụng mã nhau.
- **Bẫy:** `SELECT` xem có mã chưa rồi mới `INSERT`, không có `UNIQUE`, thì hai retry cùng lúc đều thấy trống và tạo hai đơn.
