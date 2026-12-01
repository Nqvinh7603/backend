---
title: "ResponseEntity là gì? Khi nào trả ResponseEntity, khi nào trả object thẳng hoặc dùng @ResponseStatus?"
level: junior
access: free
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
---

## Trả lời ngắn

**`ResponseEntity<T>`** là cả HTTP response: **status, header, body**. Trả object thẳng thì luôn **`200 OK`**; status hay header **phụ thuộc kết quả** thì dùng `ResponseEntity`, status cố định thì **`@ResponseStatus`** gọn hơn.

```mermaid
flowchart TD
  Q["Response cần gì?"] -->|"luôn 200"| O["Trả object thẳng"]
  Q -->|"status cố định, 201"| S["@ResponseStatus"]
  Q -->|"tuỳ kết quả, có header"| R["ResponseEntity"]
  Q -->|"lỗi, 404"| E["Ném exception<br/>advice xử lý"]
```

**3 ý phải nói:**

1. **`ResponseEntity`** điều khiển status, header, body; trả object thẳng thì **luôn 200**.
2. Status cố định: **`@ResponseStatus`**; phụ thuộc kết quả (201 + `Location`, 204, `ETag`): **`ResponseEntity`**.
3. 404 và lỗi nói chung: **ném exception**, để advice trả format thống nhất.

## 1. Ba cách trả response khác nhau thế nào?

| Cách | Status | Header | Hợp với |
|---|---|---|---|
| Trả object | Luôn 200 | Không đặt được | GET đơn giản |
| `@ResponseStatus(CREATED)` | Cố định | Không | POST luôn trả 201 |
| `ResponseEntity` | Tuỳ theo kết quả | Đặt được | 201 + `Location`, 404, header cache |

## 2. Viết các trường hợp hay gặp thế nào?

```java
@PostMapping
ResponseEntity<UserResponse> create(@Valid @RequestBody CreateUserRequest req) {
    UserResponse u = service.create(req);
    return ResponseEntity.created(URI.create("/api/users/" + u.id())).body(u);  // 201 + Location
}
@DeleteMapping("/{id}")
ResponseEntity<Void> delete(@PathVariable long id) {
    service.delete(id);
    return ResponseEntity.noContent().build();                                  // 204
}
```

## 3. Có nên dùng `ResponseEntity` để trả 404?

Được, nhưng đừng để mỗi controller tự xử lý:

```java
return service.find(id).map(ResponseEntity::ok)
              .orElse(ResponseEntity.notFound().build());   // 404, body rỗng
```

Cách này trả 404 **không body**, lệch với format lỗi chung. Thường tốt hơn là service ném `NotFoundException`, `@RestControllerAdvice` trả 404 kèm `ProblemDetail`.

## 4. Có bẫy gì khi khai báo kiểu trả về?

- **`ResponseEntity<?>`** hay `ResponseEntity<Object>`: tài liệu OpenAPI không biết body trông thế nào; ghi kiểu cụ thể.
- **Trả `null`** từ method trả object: Spring trả `200` body rỗng, client khó phân biệt với lỗi.

## Câu hỏi nối tiếp

- **Thêm header cache thế nào?** `ResponseEntity.ok().eTag(v).cacheControl(CacheControl.maxAge(Duration.ofMinutes(5))).body(dto)`.
- **`@ResponseStatus` đặt trên exception thì sao?** Spring trả status đó khi exception thoát ra; tiện nhưng gắn class nghiệp vụ với HTTP, nên ánh xạ ở advice thì hơn.
- **WebFlux dùng gì?** Vẫn là `ResponseEntity`, bọc trong `Mono`.
- **Bẫy:** "Lúc nào cũng nên trả `ResponseEntity` cho chuẩn REST." Với GET trả 200 nó chỉ thêm code thừa; dùng khi thật sự cần status hoặc header.
