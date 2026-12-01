---
title: "PUT và PATCH khác nhau thế nào, và ảnh hưởng gì tới thiết kế DTO?"
level: junior
access: free
order: 240
subtopic: rest-design
tags: [rest, http, dto]
posts: [web-va-rest-api, dto-response-va-validation-rest-spring]
related: [safe-vs-idempotent-http-methods, bean-validation-request-dto, jpa-entity-vs-dto-api-response]
quiz:
  question: "User có `nickname` đang là `Vin`. Client gửi PATCH dạng JSON Merge Patch, body chỉ có field `name`. `nickname` sẽ thế nào?"
  options:
    - "Giữ nguyên: field vắng mặt là không đổi, chỉ gửi `null` mới là xoá"
    - "Bị xoá thành `null` vì không có trong body"
    - "Request bị `400` vì thiếu field bắt buộc `nickname`"
    - "Về giá trị mặc định, vì PATCH thay toàn bộ tài nguyên"
  answer: 0
  why: "PATCH chỉ đổi phần được gửi; Merge Patch phân biệt vắng mặt (không đổi) với `null` (xoá). Thay toàn bộ và coi field thiếu là xoá là ngữ nghĩa của PUT."
---

## Trả lời ngắn

**PUT** gửi **toàn bộ biểu diễn mới** và thay thế tài nguyên: field không gửi coi như bị xoá hoặc về mặc định. **PATCH** chỉ gửi **phần cần đổi**, nên phải phân biệt **"không gửi"** với **"gửi `null` để xoá"**.

```mermaid
flowchart TD
  R["user: name, phone, email"] -->|"PUT name + phone"| P["email mất<br/>hoặc về mặc định"]
  R -->|"PATCH"| M{"field phone?"}
  M -->|"có giá trị"| U["cập nhật phone"]
  M -->|"gửi null"| X["xoá phone"]
  M -->|"không gửi"| K["giữ nguyên"]
```

**3 ý phải nói:**

1. **PUT** thay toàn bộ và **idempotent**: DTO đầy đủ, validation `@NotNull` chặt.
2. **PATCH** sửa một phần; phân biệt vắng mặt với `null` bằng **JSON Merge Patch** hoặc **`JsonNullable`**.
3. Sửa đồng thời thì dùng **`If-Match`/version** để chống ghi đè.

## 1. PUT thay thế nghĩa là gì?

```json
PUT /users/42
{"name": "An", "phone": "0901", "address": null}
```

Server thay **cả tài nguyên**. Quên gửi `phone` là `phone` bị xoá. Hợp khi client có sẵn toàn bộ object (form sửa đầy đủ), hoặc với tập con như `PUT /roles/1/permissions` thay cả danh sách.

## 2. PATCH có những định dạng nào?

| Định dạng | Ví dụ | Đặc điểm |
|---|---|---|
| JSON Merge Patch (RFC 7386) | `{"phone": null}` = xoá phone; field vắng = giữ | Đơn giản, không thao tác được phần tử mảng |
| JSON Patch (RFC 6902) | `[{"op":"replace","path":"/phone","value":"0902"}]` | Mạnh hơn, phức tạp hơn |

Content type: `application/merge-patch+json` và `application/json-patch+json`.

## 3. DTO cho PATCH khó ở đâu?

Với Jackson, `String phone` **không phân biệt vắng mặt và `null`**. Giải pháp:

- **`JsonNullable<String>`** (thư viện openapi-jackson-nullable).
- Nhận **`JsonNode`/`Map`** rồi áp từng field.
- Tách thành **endpoint hành động** rõ ràng (`POST /users/42/deactivate`).

Validation cũng khác: field PATCH không thể `@NotNull`, nhưng **nếu có mặt thì phải hợp lệ**.

## 4. Sửa đồng thời thì sao?

Cả hai nên dùng **`ETag`/`If-Match`** hoặc `@Version` để tránh lost update khi hai người sửa cùng lúc.

## Câu hỏi nối tiếp

- **PATCH có idempotent không?** Tuỳ: merge patch "đặt giá trị" thì có, thao tác "tăng thêm" thì không.
- **Tạo bằng PUT?** `PUT /files/{uuid}` với id do client chọn là cách tạo idempotent tự nhiên.
- **Có nên luôn dùng PATCH?** Nhiều API làm vậy vì client hiếm khi có đủ object; nói rõ đánh đổi thay vì giáo điều.
- **Bẫy:** "Dùng chung một DTO cho PUT và PATCH, bỏ qua field `null`." Khi đó client không thể xoá giá trị một field.
