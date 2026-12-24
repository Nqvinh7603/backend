---
title: "PUT và PATCH khác nhau thế nào, và ảnh hưởng gì tới thiết kế DTO?"
level: junior
access: pro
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
  wrong:
    - "Vắng mặt nghĩa là không đổi. Coi field thiếu là bị xoá là ngữ nghĩa của PUT."
    - "PATCH sinh ra để gửi một phần, nên không field nào bắt buộc phải có trong body."
    - "Thay toàn bộ tài nguyên là việc của PUT. PATCH chỉ sửa những field có trong body."
---

## Trả lời ngắn

**PUT** gửi **toàn bộ dữ liệu mới**: field không gửi coi như bị xoá. **PATCH** chỉ gửi **phần cần đổi**, phải phân biệt **không gửi** với **gửi `null`**.

```mermaid
flowchart TD
  R["user: name, phone, email"] -->|"PUT name + phone"| P["email mất<br/>hoặc về mặc định"]
  R -->|"PATCH"| M{"field phone?"}
  M -->|"có giá trị"| U["cập nhật phone"]
  M -->|"gửi null"| X["xoá phone"]
  M -->|"không gửi"| K["giữ nguyên"]
```




**3 ý phải nói:**

1. PUT thay toàn bộ, idempotent.
2. PATCH: vắng mặt khác `null`.
3. Sửa đồng thời dùng `If-Match`.

## 1. PUT thay thế nghĩa là gì?

Giống nộp lại cả tờ khai mới (PUT) so với gửi giấy "chỉ sửa số điện thoại" (PATCH).

```http
PUT /users/42
{"name": "An", "phone": "0901", "address": null}
```

Quên gửi `phone` là `phone` bị xoá.

## 2. PATCH có những định dạng nào?

| Định dạng | Ví dụ | Đặc điểm |
|---|---|---|
| JSON Merge Patch | `{"phone": null}` = xoá; field vắng = giữ | Đơn giản |
| JSON Patch | `[{"op":"replace","path":"/phone","value":"0902"}]` | Mạnh hơn, phức tạp hơn |

## 3. DTO cho PATCH khó ở đâu?

Với Jackson, `String phone` **không phân biệt vắng mặt và `null`**. Cách xử lý: dùng `JsonNullable<String>`, nhận `JsonNode` rồi áp từng field, hoặc tách thành endpoint hành động (`POST /users/42/deactivate`).

## Câu hỏi nối tiếp

- **PATCH có idempotent không?** Tuỳ: "đặt giá trị" thì có, "tăng thêm" thì không.
- **Tạo bằng PUT được không?** Được, `PUT /files/{uuid}` với id do client chọn.
- **Bẫy:** "Dùng chung DTO cho PUT và PATCH, bỏ qua field `null`." Khi đó client không xoá được field nào.
