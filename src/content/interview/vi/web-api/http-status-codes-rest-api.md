---
title: "REST API nên trả status code nào cho tạo mới, xoá, lỗi xác thực và lỗi server?"
level: junior
access: pro
order: 220
subtopic: rest-design
tags: [http, status-code, rest]
posts: [web-va-rest-api, dto-response-va-validation-rest-spring, thiet-ke-rest-api-spring-boot]
related: [http-methods-get-post-put-delete, spring-api-error-response-design, async-job-202-accepted-rest]
quiz:
  question: "User đã đăng nhập với token hợp lệ gọi API xoá đơn hàng của người khác, và không có quyền đó. API nên trả gì?"
  options:
    - "`403 Forbidden`"
    - "`401 Unauthorized`"
    - "`400 Bad Request`"
    - "`500 Internal Server Error`"
  answer: 0
  why: "Server đã biết user là ai nhưng user không có quyền, nên là `403`. `401` dành cho thiếu hoặc sai token, tức chưa xác thực được."
  wrong:
    - "`401` là khi thiếu hoặc sai token, tức chưa biết user là ai. Ở đây token hợp lệ, chỉ thiếu quyền."
    - "`400` dành cho request sai định dạng hoặc dữ liệu. Request này hợp lệ, vấn đề nằm ở quyền."
    - "`500` là server gặp lỗi. Ở đây server chạy đúng và chủ động từ chối, nên phải là mã 4xx."
---

## Trả lời ngắn

Tạo mới trả `201 Created` kèm header `Location`, xoá xong trả `204 No Content`. Thiếu hoặc sai token là `401`, đăng nhập rồi mà không có quyền là `403`.

```mermaid
flowchart TD
  R["kết quả request"] -->|"tạo mới"| C["201 + Location"]
  R -->|"xoá xong"| D["204 No Content"]
  R -->|"thiếu hoặc sai token"| A["401"]
  R -->|"không có quyền"| F["403"]
  R -->|"lỗi phía server"| S["5xx: retry + backoff"]
```

**3 ý phải nói:**

1. `201` kèm `Location`, `204` khi không có body.
2. `401` chưa đăng nhập, `403` không có quyền.
3. `4xx` client sửa; `5xx` có thể retry.

## 1. Tạo booking trả `201` kèm `Location`

Method dưới đây lưu booking xong thì trả `201`, và header `Location` chỉ tới địa chỉ của booking vừa tạo. Client đọc header đó là biết gọi `GET` ở đâu.

```java
@PostMapping("/bookings")
ResponseEntity<BookingResponse> create(@Valid @RequestBody CreateBookingRequest req) {
    BookingResponse b = service.create(req);
    return ResponseEntity.created(URI.create("/bookings/" + b.id())).body(b); // 201 + Location
}
```

## 2. Bảng tra status code hay dùng

| Code | Khi nào |
|---|---|
| 200 / 201 / 204 | Thành công / đã tạo / không có body |
| 400 / 422 | Sai cú pháp / sai quy tắc |
| 401 / 403 | Chưa xác thực / không có quyền |
| 404 / 409 | Không tồn tại / xung đột (trùng, sai version) |
| 429 | Vượt giới hạn, kèm `Retry-After` |
| 500 / 503 | Lỗi app / quá tải |

## 3. Status code nào được retry

`400`, `401`, `403`, `404` và `422` gửi lại y nguyên thì vẫn hỏng, client phải sửa request trước. `429` thì chờ đúng số giây trong `Retry-After` rồi gửi lại.

`502`, `503`, `504` và lỗi mạng thường là tạm thời nên retry được, có giãn cách. Riêng `POST` gặp `502`, `504` hay lỗi mạng thì server có thể đã xử lý xong, chỉ retry khi có idempotency key. `500` cũng chỉ retry nếu thao tác idempotent.

## Câu hỏi nối tiếp

- **Đơn của người khác thì trả `403` hay `404`?** `403` là đúng nghĩa. Trả `404` khi không muốn lộ rằng đơn đó tồn tại.
- **DELETE lần hai trả gì?** `404` hoặc `204` đều được, miễn ghi rõ trong tài liệu.
- **Bẫy:** Lỗi nào cũng trả `200` kèm `"success": false` thì cảnh báo theo status không kêu, client không biết để retry, còn cache có thể giữ luôn response lỗi.
