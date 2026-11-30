---
title: "Làm sao để client retry POST tạo đơn hàng mà không tạo trùng (idempotency key)?"
level: mid
access: pro
order: 250
subtopic: rest-design
tags: [idempotency, rest, reliability]
posts: [web-va-rest-api, pet-project-api-va-trien-khai, rest-api-async-job-va-idempotency-key]
related: [safe-vs-idempotent-http-methods, async-job-202-accepted-rest, timeout-budget-sync-service-calls, idempotency-distributed-systems]
---

## Trả lời ngắn

Client sinh **một key duy nhất** (UUID) cho mỗi thao tác nghiệp vụ, gửi trong header **`Idempotency-Key`**, và **giữ nguyên key khi retry**. Server lưu key với **`UNIQUE` constraint** cùng hash của body và response lần đầu; request lặp lại với cùng key **nhận lại đúng response đã lưu** thay vì xử lý lần nữa. Đây là cách Stripe và hầu hết API thanh toán làm. Idempotency nói chung và các ngữ nghĩa giao nhận ở câu [Idempotency là gì](/interview/microservices/idempotency-distributed-systems/); câu này chỉ bàn phía server của REST API.

## 1. Bảng lưu key trông thế nào?

```sql
CREATE TABLE idempotency_keys (
  client_id     BIGINT      NOT NULL,
  idem_key      VARCHAR(64) NOT NULL,
  request_hash  CHAR(64)    NOT NULL,
  status        VARCHAR(16) NOT NULL,   -- PROCESSING | DONE
  response_code INT,
  response_body JSON,
  created_at    TIMESTAMP   NOT NULL,
  PRIMARY KEY (client_id, idem_key)
);
```

## 2. Luồng xử lý ra sao?

1. **`INSERT ... status=PROCESSING`**. Thành công: request đầu tiên, xử lý tiếp.
2. **Vi phạm khoá chính**, tức đã có:
   - `request_hash` khác → **`422`**: dùng lại key cho request khác là lỗi client.
   - `PROCESSING` → **`409`** (hoặc chờ ngắn): request trước đang chạy.
   - `DONE` → trả nguyên `response_code` + `response_body`.
3. Tạo đơn và cập nhật `DONE` + response **trong cùng transaction**, không có trạng thái "đã tạo đơn nhưng chưa lưu response".
4. Lỗi validation (`4xx`) có thể không lưu để client sửa và gửi lại; lỗi hạ tầng giữa chừng thì rollback, xoá key để retry được.
5. Key hết hạn sau **khoảng 24 giờ** (job dọn hoặc TTL).

## 3. Ví dụ đặt phòng?

`POST /bookings` với `Idempotency-Key`: mạng chập chờn, app mobile retry 3 lần vẫn **chỉ một booking**, cả ba lần nhận `201` cùng `bookingId`. Key do client sinh **khi người dùng bấm "Đặt"**, không phải mỗi lần gửi HTTP.

## Tóm tắt

- Client sinh key mỗi thao tác, giữ nguyên khi retry.
- Server lưu key với UNIQUE, hash body, response.
- Lặp lại: trả response cũ; body khác: 422; đang chạy: 409.
- Lưu response cùng transaction với nghiệp vụ.

## Câu hỏi nối tiếp

- **Dùng Redis `SET NX` được không?** Được cho tốc độ, nhưng nghiệp vụ ghi DB thì lưu key cùng DB trong một transaction mới chắc chắn.
- **Không đổi được client?** Natural key (`order_ref` unique từ phía client), hoặc PUT với id do client chọn.
- **Key có cần gắn người gọi?** Có (`client_id`), tránh xung đột và rò response giữa các tenant. Gọi sang payment provider cũng phải truyền idempotency key xuống.
- **Bẫy:** "`SELECT` kiểm key rồi mới insert." Hai retry đồng thời đều qua; phải dựa vào `UNIQUE` constraint.
