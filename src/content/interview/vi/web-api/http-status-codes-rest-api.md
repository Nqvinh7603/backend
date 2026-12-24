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

Tạo mới trả **`201 Created`** kèm header **`Location`**, xoá xong trả **`204 No Content`**. **`401`** là chưa biết bạn là ai, **`403`** là biết rồi nhưng bạn **không có quyền**.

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

## 1. Những code hay dùng?

Giống đèn giao thông cho client: xanh (2xx) đi tiếp, vàng (4xx) tự sửa rồi đi, đỏ (5xx) chờ rồi thử lại.

| Code | Khi nào |
|---|---|
| 200 / 201 / 204 | Thành công / đã tạo / không có body |
| 400 / 422 | Sai cú pháp / sai quy tắc |
| 401 / 403 | Chưa xác thực / không có quyền |
| 404 / 409 | Không tồn tại / xung đột (trùng, sai version) |
| 429 | Vượt giới hạn, kèm `Retry-After` |
| 500 / 503 | Lỗi app / quá tải |

## 2. Trả 201 trong Spring thế nào?

```java
@PostMapping("/bookings")
ResponseEntity<BookingResponse> create(@Valid @RequestBody CreateBookingRequest req) {
    BookingResponse b = service.create(req);
    return ResponseEntity.created(URI.create("/bookings/" + b.id())).body(b); // 201 + Location
}
```

## 3. Code nào retry được?

- **Được**: `502`, `503`, `504`, `429` (theo `Retry-After`), lỗi mạng. Với `POST`, `502`, `504` và lỗi mạng chỉ retry khi có idempotency key: server có thể đã xử lý.
- **Không**: `400`, `401`, `403`, `404`, `422`.
- **`500`**: chỉ retry nếu thao tác idempotent.

## Câu hỏi nối tiếp

- **Đơn của người khác: `403` hay `404`?** `403` là đúng nghĩa; trả `404` khi không muốn lộ là nó tồn tại.
- **DELETE lần hai trả gì?** `404` hoặc `204` đều được, miễn ghi rõ trong tài liệu.
- **Bẫy:** "Trả `200` kèm `"success": false` cho mọi lỗi." Phá retry, cache và cảnh báo theo status.
