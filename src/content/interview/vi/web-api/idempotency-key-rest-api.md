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

Client sinh **một mã duy nhất** cho mỗi thao tác, gửi qua **`Idempotency-Key`** và **giữ nguyên khi retry**. Server lưu mã với **`UNIQUE`**, lần lặp **nhận lại kết quả cũ**.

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

## 1. Vì sao cần?

Giống mã vận đơn: bạn gọi hỏi hai lần về cùng một mã, bưu cục không gửi thêm gói thứ hai.

Mạng chập chờn: client gửi `POST /orders`, bị timeout, **không biết đơn đã tạo chưa**. Gửi lại mà không có mã thì tạo **đơn thứ hai**.

## 2. Server xử lý ra sao?

1. `INSERT` mã với trạng thái `PROCESSING`. Thành công: đây là lần đầu, xử lý tiếp.
2. Mã đã có:
   - Body khác lần đầu → **`422`**.
   - Đang chạy → **`409`**.
   - Đã xong → trả **nguyên response đã lưu**.
3. Tạo đơn và lưu response **trong cùng transaction**; mã hết hạn sau khoảng **24 giờ**.

## 3. Ví dụ đặt phòng?

App mobile retry 3 lần `POST /bookings` cùng `Idempotency-Key`: vẫn **chỉ một booking**, cả ba lần nhận `201` cùng `bookingId`.

## Câu hỏi nối tiếp

- **Dùng Redis `SET NX` được không?** Được cho nhanh, nhưng lưu mã cùng DB trong một transaction mới chắc.
- **Mã có cần gắn người gọi?** Có (`client_id`), tránh trùng giữa các khách hàng.
- **Bẫy:** "`SELECT` kiểm mã rồi mới insert." Hai retry đồng thời đều qua; phải dựa vào UNIQUE.
