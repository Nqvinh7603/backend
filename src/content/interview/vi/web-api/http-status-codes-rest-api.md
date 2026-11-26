---
title: "REST API nên trả status code nào cho tạo mới, xoá, lỗi xác thực và lỗi server?"
level: junior
access: free
order: 40
tags: [http, status-code, rest]
posts: [web-va-rest-api, dto-response-va-validation-rest-spring, thiet-ke-rest-api-spring-boot]
related: [http-methods-get-post-put-delete, rest-error-response-format, async-job-202-accepted-rest]
---

## Trả lời ngắn

Tạo mới trả `201 Created` kèm header `Location` trỏ tới tài nguyên mới và thường kèm body; xoá thành công trả `204 No Content`. `401` là chưa xác thực (thiếu/sai token), `403` là đã biết bạn là ai nhưng không có quyền. `4xx` là lỗi phía client — sửa request rồi mới gửi lại; `5xx` là lỗi server — có thể retry với backoff.

## Giải thích sâu

### Nhóm hay dùng
| Code | Khi nào |
|---|---|
| 200 OK | Đọc/cập nhật thành công có body |
| 201 Created | Tạo tài nguyên, kèm `Location: /bookings/123` |
| 202 Accepted | Nhận việc, xử lý bất đồng bộ |
| 204 No Content | Thành công, không body (DELETE, PUT) |
| 400 / 422 | Request sai cú pháp / sai nghiệp vụ, validation |
| 401 / 403 | Chưa xác thực / không có quyền |
| 404 / 409 | Không tồn tại / xung đột trạng thái (trùng email, version) |
| 429 | Vượt rate limit, kèm `Retry-After` |
| 500 / 502 / 503 / 504 | Lỗi app / upstream hỏng / quá tải / upstream timeout |

```java
@PostMapping("/bookings")
ResponseEntity<BookingResponse> create(@Valid @RequestBody CreateBookingRequest req) {
    BookingResponse b = service.create(req);
    URI location = URI.create("/bookings/" + b.id());
    return ResponseEntity.created(location).body(b);
}
```

### DELETE lần hai
DELETE là idempotent về **trạng thái**: sau lần hai tài nguyên vẫn không còn. Response có thể khác: lần hai trả `404` là hợp lệ, hoặc `204` nếu muốn client retry không phải xử lý đặc biệt. Chọn một quy ước và ghi vào tài liệu.

### Retry
Retry an toàn: `502`, `503`, `504`, `429` (theo `Retry-After`), lỗi mạng — với method idempotent hoặc có idempotency key. Không retry `400/401/403/404/422`. `500` chỉ retry nếu thao tác idempotent.

## Mẹo trả lời / Câu hỏi nối tiếp

- Vì sao không đặt `statusCode` trong body? Trùng lặp với HTTP status và dễ lệch nhau; client, gateway, monitoring chỉ đọc status thật.
- `403` hay `404` cho tài nguyên của người khác? Trả `404` để không lộ sự tồn tại.
- Senior: phân biệt `400` (không parse được) và `422` (parse được nhưng vi phạm quy tắc) giúp client hiển thị lỗi đúng.
- **Hiểu lầm thường gặp:** trả `200` kèm `"success": false` cho mọi lỗi. Làm vậy phá vỡ retry, cache, alert và metric theo status.
