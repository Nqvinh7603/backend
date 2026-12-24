---
title: "Safe và idempotent khác nhau thế nào? Cho ví dụ method idempotent nhưng không safe?"
level: junior
access: pro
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
  wrong:
    - "Định nghĩa không nhắc tới response. Nó chỉ đòi gửi N lần thì server ở cùng trạng thái như gửi một lần."
    - "Lần hai trả `204` cũng được nhưng không bắt buộc. `404` vẫn hợp lệ vì đơn 42 vẫn ở trạng thái đã xoá."
    - "Ngược lại: DELETE đổi dữ liệu nên không safe, nhưng gửi lặp vẫn ra cùng trạng thái nên idempotent."
---

## Trả lời ngắn

**Safe**: request **không đổi dữ liệu** trên server. **Idempotent**: gửi một lần hay N lần thì **trạng thái cuối như nhau**. PUT và DELETE idempotent nhưng không safe; POST không có cả hai.

| Method | Safe | Idempotent |
|---|---|---|
| GET, HEAD, OPTIONS | Có | Có |
| PUT, DELETE | Không | Có |
| POST | Không | Không |
| PATCH | Không | Tuỳ cách viết |

**3 ý phải nói:**

1. Idempotent thì retry tự động được.
2. Idempotent xét trạng thái, không xét response.
3. Code có thể phá idempotent.

## 1. Vì sao hai tính chất này quan trọng?

Giống bấm nút thang máy: bấm một lần hay mười lần thang vẫn chỉ tới một lần (idempotent); còn bỏ tiền vào máy bán nước mười lần là mười lon (không idempotent).

Client bị timeout **không biết server đã xử lý chưa**. Method idempotent thì client, proxy **retry tự động** được. POST thì cần **idempotency key**.

## 2. Ví dụ cụ thể?

```http
PUT /users/42/email {"email":"a@x.com"}  ×3 → email vẫn là a@x.com
DELETE /carts/7                           ×2 → giỏ vẫn bị xoá; lần 2 có thể 404
POST /orders                              ×2 → 2 đơn
```

DELETE lần hai trả `404` vẫn **idempotent**, vì trạng thái cuối giống nhau.

## 3. Safe có nghĩa là không ghi gì?

Không. GET vẫn được ghi log, tăng lượt xem. "Safe" là **client không yêu cầu thay đổi dữ liệu**. GET trừ tiền thì sai.

## Câu hỏi nối tiếp

- **Làm POST idempotent thế nào?** Idempotency key + bảng lưu kết quả có UNIQUE.
- **PUT có luôn idempotent?** Không nếu code sinh id mới hay gửi email mỗi lần gọi.
- **Bẫy:** "Idempotent nghĩa là response giống hệt nhau." Chỉ trạng thái server phải giống.
