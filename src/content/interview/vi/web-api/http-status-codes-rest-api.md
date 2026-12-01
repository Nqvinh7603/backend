---
title: "REST API nên trả status code nào cho tạo mới, xoá, lỗi xác thực và lỗi server?"
level: junior
access: free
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
---

## Trả lời ngắn

Tạo mới trả **`201 Created`** kèm **`Location`**, xoá thành công trả **`204 No Content`**. **`401`** là chưa xác thực, **`403`** là đã biết bạn là ai nhưng không có quyền.

```mermaid
flowchart TD
  R["kết quả request"] -->|"tạo mới"| C["201 + Location"]
  R -->|"xoá xong"| D["204 No Content"]
  R -->|"thiếu hoặc sai token"| A["401"]
  R -->|"không có quyền"| F["403"]
  R -->|"lỗi phía server"| S["5xx: retry + backoff"]
```

**3 ý phải nói:**

1. **`201`** kèm header `Location` trỏ tới tài nguyên mới; **`204`** khi thành công mà không có body.
2. **`401`** thiếu/sai token; **`403`** đã xác thực nhưng **không có quyền**.
3. **`4xx`** client sửa rồi mới gửi lại; **`5xx`** có thể **retry với backoff**; `429` kèm **`Retry-After`**.

## 1. Những code hay dùng?

| Code | Khi nào |
|---|---|
| 200 OK | Đọc/cập nhật thành công có body |
| 201 Created | Tạo tài nguyên, kèm `Location: /bookings/123` |
| 202 Accepted | Nhận việc, xử lý bất đồng bộ |
| 204 No Content | Thành công, không body (DELETE, PUT) |
| 400 / 422 | Sai cú pháp / sai nghiệp vụ, validation |
| 401 / 403 | Chưa xác thực / không có quyền |
| 404 / 409 | Không tồn tại / xung đột trạng thái (trùng email, version) |
| 429 | Vượt rate limit, kèm `Retry-After` |
| 500 / 502 / 503 / 504 | Lỗi app / upstream hỏng / quá tải / upstream timeout |

## 2. Trả 201 trong Spring thế nào?

```java
@PostMapping("/bookings")
ResponseEntity<BookingResponse> create(@Valid @RequestBody CreateBookingRequest req) {
    BookingResponse b = service.create(req);
    return ResponseEntity.created(URI.create("/bookings/" + b.id())).body(b);   // 201 + Location
}
```

## 3. DELETE lần hai trả gì?

DELETE idempotent **về trạng thái**: sau lần hai tài nguyên vẫn không còn. Response có thể khác: **`404`** là hợp lệ, hoặc **`204`** để client retry không phải xử lý đặc biệt. Chọn một quy ước và ghi vào tài liệu.

## 4. Code nào retry được?

- **Retry được**: `502`, `503`, `504`, `429` (theo `Retry-After`), lỗi mạng; với method idempotent hoặc có idempotency key.
- **Không retry**: `400/401/403/404/422`.
- **`500`**: chỉ retry nếu thao tác idempotent.

## Câu hỏi nối tiếp

- **Sao không để `statusCode` trong body?** Trùng với HTTP status, dễ lệch nhau; client, gateway, monitoring chỉ đọc status thật.
- **Tài nguyên của người khác: `403` hay `404`?** `404`, để không lộ sự tồn tại.
- **`400` khác `422`?** `400` không parse được; `422` parse được nhưng vi phạm quy tắc. Client hiển thị lỗi đúng hơn.
- **Controller trả object thẳng thì status là gì?** Luôn `200`. Muốn `201`/`204` thì trả `ResponseEntity`, hoặc đặt `@ResponseStatus(HttpStatus.CREATED)` lên method.
- **Bẫy:** "Trả `200` kèm `"success": false` cho mọi lỗi." Phá vỡ retry, cache, alert và metric theo status.
