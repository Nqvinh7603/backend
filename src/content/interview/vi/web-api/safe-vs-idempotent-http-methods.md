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

Safe là request không yêu cầu đổi dữ liệu. Idempotent là gửi một hay N lần thì trạng thái cuối như nhau. PUT, DELETE idempotent nhưng không safe, POST thiếu cả hai.

| Method | Safe | Idempotent |
|---|---|---|
| GET, HEAD, OPTIONS | Có | Có |
| PUT, DELETE | Không | Có |
| POST | Không | Không |
| PATCH | Không | Tuỳ cách viết |

**3 ý phải nói:**

1. Method idempotent thì retry tự động được.
2. Idempotent xét trạng thái, không xét response.
3. Code viết sai có thể phá idempotent.

## 1. Gửi lặp PUT, DELETE và POST cho kết quả khác nhau

```http
PUT /users/42/email {"email":"a@x.com"}  ×3 → email vẫn là a@x.com
DELETE /carts/7                           ×2 → giỏ vẫn bị xoá; lần 2 có thể 404
POST /orders                              ×2 → 2 đơn
```

`PUT` gán một giá trị cố định, nên lần thứ ba chỉ ghi lại đúng email đã có. `DELETE` lần hai trả `404` mà vẫn idempotent, vì sau lần nào giỏ số 7 cũng không còn. `POST` thì mỗi lần tạo thêm một đơn.

## 2. Timeout chỉ được retry tự động khi method idempotent

Client chờ quá hạn thì không biết server chưa nhận request, hay đã xử lý xong mà response bị mất. Với `PUT` và `DELETE`, client hoặc proxy cứ gửi lại, trạng thái cuối vẫn đúng.

Gửi lại `POST /orders` có thể tạo đơn thứ hai. Muốn retry thì phải kèm idempotency key để server nhận ra yêu cầu cũ.

## 3. GET vẫn safe khi server ghi log hoặc đếm lượt xem

Safe nói về điều client yêu cầu. Client gọi `GET /products/9` để đọc; server tự ghi log hay tăng lượt xem thì `GET` vẫn safe.

Một `GET` trừ tiền thì sai. Trình duyệt có thể tải trước link, nên tiền bị trừ dù không ai bấm.

## Câu hỏi nối tiếp

- **Làm POST idempotent thế nào?** Server lưu idempotency key cùng kết quả vào bảng có UNIQUE, gặp key trùng thì trả kết quả cũ.
- **PUT có luôn idempotent không?** Không, nếu mỗi lần gọi code lại sinh id mới hoặc gửi thêm email.
- **Bẫy:** Nhiều người thấy `204` rồi `404` liền kết luận DELETE không idempotent. Định nghĩa chỉ xét trạng thái server, hai response được phép khác nhau.
