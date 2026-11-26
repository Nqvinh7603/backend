---
title: "PUT và PATCH khác nhau thế nào, và ảnh hưởng gì tới thiết kế DTO?"
level: junior
access: free
order: 60
tags: [rest, http, dto]
posts: [web-va-rest-api, dto-response-va-validation-rest-spring]
related: [safe-vs-idempotent-http-methods, bean-validation-request-dto, rest-dto-vs-jpa-entity]
---

## Trả lời ngắn

PUT gửi toàn bộ biểu diễn mới và thay thế tài nguyên — field không gửi coi như bị xoá hoặc về mặc định, và PUT idempotent. PATCH chỉ gửi phần cần đổi. Với DTO, PUT dùng DTO đầy đủ với validation `@NotNull` chặt; PATCH cần phân biệt "không gửi field" với "gửi `null` để xoá", nên thường dùng JSON Merge Patch hoặc wrapper như `Optional`/`JsonNullable`.

## Giải thích sâu

### PUT: thay thế
```json
PUT /users/42
{"name": "An", "phone": "0901", "address": null}
```
Server thay cả tài nguyên. Client phải gửi đủ field, nếu quên `phone` thì `phone` bị xoá. Ngữ nghĩa này phù hợp khi client vốn có toàn bộ object (form sửa đầy đủ) hoặc với tập con như `PUT /roles/1/permissions` thay toàn bộ danh sách.

### PATCH: sửa một phần
Hai định dạng chuẩn:
- **JSON Merge Patch** (RFC 7386, `application/merge-patch+json`): `{"phone": null}` nghĩa là xoá phone, field vắng mặt thì giữ nguyên. Đơn giản, không thao tác được trên phần tử mảng.
- **JSON Patch** (RFC 6902): danh sách thao tác `[{"op":"replace","path":"/phone","value":"0902"}]`, mạnh hơn nhưng phức tạp.

### Vấn đề DTO cho PATCH
Với Jackson, `String phone` không phân biệt vắng mặt và `null`. Giải pháp: `JsonNullable<String>` (openapi-jackson-nullable), nhận `JsonNode`/`Map`, hoặc tách thành endpoint hành động rõ ràng (`POST /users/42/deactivate`). Validation cũng khác: field PATCH không thể `@NotNull` nhưng nếu có mặt thì phải hợp lệ.

### Đồng thời
Cả hai đều nên dùng `ETag`/`If-Match` hoặc `@Version` để tránh ghi đè mất cập nhật (lost update) khi hai người sửa cùng lúc.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: PATCH có idempotent không? Tuỳ — merge patch "đặt giá trị" là idempotent, thao tác "tăng thêm" thì không.
- Senior: PUT để tạo với id do client chọn (`PUT /files/{uuid}`) là cách tạo idempotent tự nhiên.
- Thực tế nhiều API dùng PATCH cho mọi cập nhật vì client ít khi có đủ object; nói rõ trade-off thay vì giáo điều.
- **Hiểu lầm thường gặp:** dùng chung một DTO cho PUT và PATCH rồi bỏ qua field `null`. Khi đó client không thể xoá giá trị một field.
