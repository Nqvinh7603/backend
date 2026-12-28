---
title: "ResponseEntity là gì? Khi nào trả ResponseEntity, khi nào trả object thẳng hoặc dùng @ResponseStatus?"
level: junior
access: pro
order: 330
subtopic: web-mvc
tags: [spring-mvc, response-entity, http-status]
posts: [thiet-ke-rest-api-spring-boot, dto-response-va-validation-rest-spring]
related: [http-status-codes-rest-api, spring-controller-vs-restcontroller, spring-restcontrolleradvice-exception-handling]
quiz:
  question: "Endpoint tạo đơn cần trả `201` kèm header `Location` chứa id vừa tạo. Cách nào hợp nhất?"
  options:
    - "Trả object thẳng; Spring tự đặt 201 cho mọi POST"
    - "Trả `ResponseEntity.created(uri).body(dto)`"
    - "Chỉ đánh `@ResponseStatus(HttpStatus.CREATED)`, header tự sinh"
    - "Ném một exception có `@ResponseStatus(HttpStatus.CREATED)`"
  answer: 1
  why: "Header `Location` phụ thuộc kết quả (id mới) nên cần `ResponseEntity`. Trả object thẳng luôn là 200, còn `@ResponseStatus` chỉ đặt status cố định, không thêm header."
  wrong:
    - "Trả object thẳng thì status là `200`, với POST cũng vậy. Và cũng không có chỗ nào để đặt header `Location`."
    - "`@ResponseStatus` chỉ đặt status cố định. `Location` chứa id vừa tạo nên phải tự đặt, không có gì sinh hộ."
    - "Exception dành cho luồng lỗi. Ném nó thì method không trả được body, và vẫn không có header `Location`."
---

## Trả lời ngắn

`ResponseEntity<T>` là cả HTTP response: status, header, body. Trả object thẳng thì status là `200`. Status hay header phụ thuộc kết quả thì dùng `ResponseEntity`; status cố định thì `@ResponseStatus` gọn hơn.

```mermaid
flowchart TD
  Q["Response cần gì?"] -->|"luôn 200"| O["Trả object thẳng"]
  Q -->|"status cố định, 201"| S["@ResponseStatus"]
  Q -->|"tuỳ kết quả, có header"| R["ResponseEntity"]
  Q -->|"lỗi, 404"| E["Ném exception<br/>advice xử lý"]
```

**3 ý phải nói:**

1. Trả object thẳng thì luôn 200.
2. 201 + `Location` cần `ResponseEntity`.
3. 404 thì ném exception cho advice xử lý.

## 1. `POST` trả `201` kèm header `Location`

Client vừa tạo user xong cần biết user mới nằm ở URL nào. REST trả lời bằng status `201` và header `Location: /api/users/57`. Số 57 chỉ có sau khi lưu, nên method phải tự ghép header:

```java
@PostMapping
ResponseEntity<UserResponse> create(@Valid @RequestBody CreateUserRequest req) {
    UserResponse u = service.create(req);
    return ResponseEntity.created(URI.create("/api/users/" + u.id())).body(u); // 201 + Location
}
@DeleteMapping("/{id}")
ResponseEntity<Void> delete(@PathVariable long id) { service.delete(id); return ResponseEntity.noContent().build(); }
```

`DELETE` ở dưới trả `204` không có body, cũng viết bằng `ResponseEntity`.

## 2. Status cố định thì dùng `@ResponseStatus`

Nếu API không cần `Location`, đặt `@ResponseStatus(HttpStatus.CREATED)` lên method rồi trả DTO như thường là đủ `201`. Annotation này chỉ đặt một status biết trước, không thêm được header và không đổi theo kết quả.

Với `GET` luôn trả `200` thì cả hai đều thừa, trả thẳng DTO cho dễ đọc. Spring không tự đổi sang `201` cho `POST`: trả object thẳng thì vẫn là `200`.

## 3. Lỗi 404 nên đi qua `@RestControllerAdvice`

`ResponseEntity.notFound().build()` trả đúng status nhưng body rỗng, trong khi các lỗi khác của API có mã và thông báo. Để service ném `NotFoundException`, rồi `@RestControllerAdvice` đổi thành 404 kèm `ProblemDetail`. Client chỉ phải đọc một format lỗi, và controller không cần nhánh `if` nào.

## Câu hỏi nối tiếp

- **Thêm header cache thế nào?** `ResponseEntity.ok().eTag(v).cacheControl(...).body(dto)`.
- **`ResponseEntity<?>` có vấn đề gì?** Công cụ sinh tài liệu OpenAPI không biết body có những field nào.
- **Bẫy:** Bọc mọi method trong `ResponseEntity.ok(...)` cho đồng bộ chỉ làm code dài thêm, response client nhận được không khác gì.
