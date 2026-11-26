---
title: "Làm sao để client retry POST tạo đơn hàng mà không tạo trùng (idempotency key)?"
level: mid
access: pro
order: 140
tags: [idempotency, rest, reliability]
posts: [web-va-rest-api, pet-project-api-va-trien-khai, rest-api-async-job-va-idempotency-key]
related: [safe-vs-idempotent-http-methods, async-job-202-accepted-rest, timeout-budget-sync-service-calls]
---

## Trả lời ngắn

Client sinh một key duy nhất (UUID) cho mỗi thao tác nghiệp vụ và gửi trong header `Idempotency-Key`, giữ nguyên key khi retry. Server lưu key với `UNIQUE` constraint cùng hash của body và response lần đầu; request lặp lại với cùng key nhận lại đúng response đã lưu thay vì xử lý lần nữa. Đây là cách Stripe và hầu hết API thanh toán làm.

## Giải thích sâu

### Bảng lưu
```sql
CREATE TABLE idempotency_keys (
  client_id     BIGINT       NOT NULL,
  idem_key      VARCHAR(64)  NOT NULL,
  request_hash  CHAR(64)     NOT NULL,
  status        VARCHAR(16)  NOT NULL, -- PROCESSING | DONE
  response_code INT,
  response_body JSON,
  created_at    TIMESTAMP    NOT NULL,
  PRIMARY KEY (client_id, idem_key)
);
```

### Luồng xử lý
1. `INSERT ... status=PROCESSING`. Thành công → request đầu tiên, xử lý tiếp.
2. Vi phạm khoá chính → đã có:
   - `request_hash` khác → `422`: dùng lại key cho request khác là lỗi client.
   - `PROCESSING` → `409 Conflict` (hoặc chờ ngắn): request trước đang chạy.
   - `DONE` → trả nguyên `response_code` + `response_body`.
3. Xử lý nghiệp vụ và cập nhật `DONE` + response **trong cùng transaction** với việc tạo đơn, để không có trạng thái "đã tạo đơn nhưng chưa lưu response".
4. Lỗi validation (`4xx`) có thể không lưu để client sửa và gửi lại; lỗi hạ tầng giữa chừng thì rollback, xoá key để retry được.
5. Key hết hạn sau khoảng 24 giờ (job dọn dẹp hoặc TTL trong Redis).

### Ví dụ đặt phòng
`POST /bookings` với `Idempotency-Key`: mạng chập chờn, app mobile retry 3 lần vẫn chỉ một booking, và cả ba lần đều nhận `201` cùng `bookingId`. Key nên do client sinh khi người dùng bấm "Đặt", không phải mỗi lần gửi HTTP.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: dùng Redis `SET NX` được không? Được cho tốc độ, nhưng nếu nghiệp vụ ghi DB thì lưu key cùng DB trong một transaction mới chắc chắn.
- Thay thế khi không đổi được client: natural key (`order_ref` unique từ phía client), hoặc PUT với id do client chọn.
- Senior: key phải gắn với người gọi (`client_id`) để tránh xung đột và rò rỉ response giữa các tenant.
- Gọi sang payment provider cũng phải truyền idempotency key xuống — idempotency phải xuyên suốt cả chuỗi.
- **Hiểu lầm thường gặp:** chỉ kiểm "đã có key chưa" bằng `SELECT` rồi mới insert. Hai retry đồng thời đều qua; phải dựa vào `UNIQUE` constraint.
