---
title: "Safe và idempotent khác nhau thế nào? Cho ví dụ method idempotent nhưng không safe?"
level: junior
access: free
order: 230
subtopic: rest-design
tags: [http, idempotency, rest]
posts: [web-va-rest-api, thiet-ke-rest-api-nang-cao]
related: [http-methods-get-post-put-delete, put-vs-patch-rest-api, idempotency-key-rest-api]
quiz:
  question: "`DELETE /orders/42` lần đầu trả `204`, gửi lại lần hai trả `404`. DELETE có còn idempotent không?"
  options:
    - "Không: hai lần trả response khác nhau nên không idempotent"
    - "Có: idempotent xét trạng thái cuối của server, không xét response"
    - "Chỉ idempotent nếu lần hai cũng trả `204`"
    - "Không, vì DELETE là method safe chứ không phải idempotent"
  answer: 1
  why: "Sau một lần hay N lần, đơn 42 đều đã bị xoá: trạng thái cuối như nhau, nên vẫn idempotent. Response được phép khác; và DELETE đổi trạng thái nên không safe."
---

## Trả lời ngắn

**Safe**: request **không đổi trạng thái server** theo ý client. **Idempotent**: gửi một lần hay N lần thì **trạng thái cuối như nhau**; PUT và DELETE idempotent nhưng không safe, POST không có cả hai.

| Method | Safe | Idempotent |
|---|---|---|
| GET, HEAD, OPTIONS | Có | Có |
| PUT, DELETE | Không | Có |
| POST | Không | Không |
| PATCH | Không | Tuỳ cách viết |

**3 ý phải nói:**

1. Client timeout **không biết server đã xử lý chưa**; method idempotent thì client, proxy **retry tự động** được, POST cần **idempotency key**.
2. Idempotent nói về **trạng thái**, không về response: DELETE lần hai có thể trả `404`.
3. Safe vẫn được ghi log, tăng metric; và **code có thể phá idempotent** (PUT sinh id mới hay gửi email mỗi lần).

## 1. Vì sao hai tính chất này quan trọng?

Mạng không tin được: client timeout **không biết server đã xử lý hay chưa**. Method idempotent thì client, proxy, service mesh **retry tự động** được mà không gây hậu quả. POST retry có thể tạo đơn trùng: cần idempotency key.

## 2. Ví dụ cụ thể?

```http
PUT /users/42/email {"email":"a@x.com"}   ×3 → email vẫn là a@x.com   (idempotent, không safe)
DELETE /carts/7                            ×2 → giỏ vẫn bị xoá; lần 2 có thể 404
POST /orders                               ×2 → 2 đơn                 (không idempotent)
PATCH /accounts/1 {"op":"increment","balance":100} → không idempotent
```

PATCH dạng "đặt field = giá trị" thì idempotent.

## 3. Safe có nghĩa là không side effect nào?

Không. GET vẫn được ghi log, tăng metric, cập nhật cache. "Safe" là **client không yêu cầu và không chịu trách nhiệm** về thay đổi trạng thái. GET tăng `view_count` chấp nhận được; GET trừ tiền thì không.

## 4. Idempotent theo spec là đủ?

Không, **implementation có thể phá**: PUT sinh `id` mới hoặc gửi email mỗi lần gọi thì không còn idempotent. Đó là trách nhiệm của code.

## Câu hỏi nối tiếp

- **Làm POST idempotent thế nào?** Idempotency key + bảng lưu kết quả có UNIQUE constraint.
- **Hai PUT giống nhau tới cùng lúc?** Vẫn phải ra một kết quả; idempotency phải đúng cả khi đồng thời.
- **Retry policy bật cho method nào?** Mặc định chỉ method idempotent, dù dùng Resilience4j hay `@Retryable` của Spring Framework 7.
- **Bẫy:** "Idempotent nghĩa là response giống hệt nhau." Chỉ trạng thái server phải giống; status code có thể khác.
