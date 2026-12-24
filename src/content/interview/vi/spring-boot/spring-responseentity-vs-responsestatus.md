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

**`ResponseEntity<T>`** là cả HTTP response: **status, header, body**. Trả object thẳng thì luôn **`200`**; status hay header **phụ thuộc kết quả** thì dùng `ResponseEntity`, status cố định thì **`@ResponseStatus`** gọn hơn.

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

## 1. Ba cách khác nhau thế nào?

Giống gửi hàng: gửi thường (object, luôn 200), gửi có dán nhãn cố định (`@ResponseStatus`), hay tự viết phiếu gửi đầy đủ (`ResponseEntity`).

| Cách | Status | Header |
|---|---|---|
| Trả object | Luôn 200 | Không đặt được |
| `@ResponseStatus(CREATED)` | Cố định | Không |
| `ResponseEntity` | Theo kết quả | Đặt được |

## 2. Viết các trường hợp hay gặp?

```java
@PostMapping
ResponseEntity<UserResponse> create(@Valid @RequestBody CreateUserRequest req) {
    UserResponse u = service.create(req);
    return ResponseEntity.created(URI.create("/api/users/" + u.id())).body(u); // 201 + Location
}
@DeleteMapping("/{id}")
ResponseEntity<Void> delete(@PathVariable long id) { service.delete(id); return ResponseEntity.noContent().build(); }
```

## 3. Có nên dùng `ResponseEntity` để trả 404?

Được, nhưng 404 sẽ **không có body**, lệch format lỗi chung. Tốt hơn: service ném `NotFoundException`, `@RestControllerAdvice` trả 404 kèm `ProblemDetail`.

## Câu hỏi nối tiếp

- **Thêm header cache?** `ResponseEntity.ok().eTag(v).cacheControl(...).body(dto)`.
- **`ResponseEntity<?>` có vấn đề gì?** Tài liệu OpenAPI không biết body trông thế nào.
- **Bẫy:** "Lúc nào cũng trả `ResponseEntity` cho chuẩn." Với GET trả 200 nó chỉ thêm code thừa.
