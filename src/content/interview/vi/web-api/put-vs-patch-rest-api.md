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

PUT gửi toàn bộ dữ liệu mới, field nào thiếu coi như bị xoá. PATCH chỉ gửi phần cần đổi, nên DTO phải phân biệt được field không gửi với field gửi `null`.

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

## 1. PUT thiếu `phone` làm mất số điện thoại

Màn hình đổi tên chỉ có ô tên, nên frontend gửi `PUT /users/42` với mỗi `name`. Lưu xong, cột `phone` thành `NULL`. Server làm đúng nghĩa của PUT: body là toàn bộ user mới. Muốn giữ số điện thoại thì phải gửi đủ:

```http
PUT /users/42
{"name": "An", "phone": "0901", "address": null}
```

Chỉ sửa một field thì nên dùng PATCH.

## 2. JSON Merge Patch và JSON Patch

Merge Patch gửi một object giống dữ liệu thật. Body `{"phone": null}` là xoá `phone`, còn `name` vắng mặt thì giữ nguyên. JSON Patch gửi danh sách thao tác, ví dụ `[{"op":"replace","path":"/phone","value":"0902"}]`, và sửa được từng phần tử trong mảng.

Hầu hết API nên chọn Merge Patch vì client dễ viết. Điểm yếu của nó là muốn sửa một phần tử thì phải gửi lại cả mảng.

## 3. `String phone` không phân biệt vắng mặt và `null`

Jackson đọc `{}` hay `{"phone": null}` vào DTO thì `phone` đều là `null`, service không biết nên giữ hay xoá. Có thể khai `JsonNullable<String>` để hỏi được field có mặt hay không, hoặc nhận `JsonNode` rồi áp từng field. Thao tác riêng thì tách endpoint, như `POST /users/42/deactivate`.

Hai người cùng sửa một user thì bản lưu sau đè bản trước. Yêu cầu client gửi ETag trong `If-Match`, lệch thì trả `412`.

## Câu hỏi nối tiếp

- **PATCH có idempotent không?** Tuỳ thao tác. Đặt `phone` thành `0902` thì có, thêm một phần tử vào cuối mảng thì không.
- **Tạo mới bằng PUT được không?** Được, khi client tự chọn id, như `PUT /files/{uuid}`.
- **Bẫy:** Dùng chung một DTO cho PUT và PATCH rồi bỏ qua mọi field `null` thì client không còn cách nào xoá số điện thoại.
