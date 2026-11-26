---
title: "Safe và idempotent khác nhau thế nào? Cho ví dụ method idempotent nhưng không safe?"
level: junior
access: free
order: 50
tags: [http, idempotency, rest]
posts: [web-va-rest-api, thiet-ke-rest-api-nang-cao]
related: [http-methods-get-post-put-delete, put-vs-patch-rest-api, idempotency-key-rest-api]
---

## Trả lời ngắn

Safe nghĩa là request không thay đổi trạng thái server theo ý client (GET, HEAD, OPTIONS). Idempotent nghĩa là gửi một lần hay N lần thì trạng thái cuối cùng như nhau (mọi method safe, cộng PUT và DELETE). PUT và DELETE là ví dụ idempotent nhưng không safe; POST thì không có cả hai.

## Giải thích sâu

### Vì sao quan trọng
Mạng không tin được: client timeout không biết server đã xử lý hay chưa. Với method idempotent, client, proxy, service mesh có thể retry tự động mà không gây hậu quả. Với POST, retry có thể tạo đơn hàng trùng — cần idempotency key.

### Ví dụ
- `PUT /users/42/email {"email":"a@x.com"}` gửi 3 lần → email vẫn là `a@x.com`. Idempotent, không safe.
- `DELETE /carts/7` gửi 2 lần → giỏ vẫn bị xoá. Response lần hai có thể là `404`; idempotent nói về trạng thái, không về response.
- `POST /orders` gửi 2 lần → 2 đơn. Không idempotent.
- `PATCH /accounts/1 {"op":"increment","balance":100}` → không idempotent; `PATCH` dạng "đặt field = giá trị" thì idempotent.

### Safe không có nghĩa là không có side effect nào
GET vẫn được ghi log, tăng metric, cập nhật cache. "Safe" là client không yêu cầu và không chịu trách nhiệm về thay đổi trạng thái. Vì vậy GET tăng `view_count` chấp nhận được; GET trừ tiền thì không.

### Idempotent tự cài
Method idempotent theo spec nhưng code có thể phá vỡ: PUT mà sinh `id` mới hoặc gửi email mỗi lần gọi thì không còn idempotent. Đây là trách nhiệm của implementation.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: làm POST idempotent thế nào? Idempotency key + bảng lưu kết quả có UNIQUE constraint.
- Senior: idempotency phải đúng cả khi chạy đồng thời — hai request PUT giống nhau tới cùng lúc vẫn phải ra một kết quả.
- Liên hệ retry policy: Spring Retry / Resilience4j chỉ nên bật retry mặc định cho method idempotent.
- **Hiểu lầm thường gặp:** idempotent nghĩa là response giống hệt nhau. Chỉ trạng thái server phải giống; status code có thể khác.
