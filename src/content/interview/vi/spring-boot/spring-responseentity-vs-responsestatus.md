---
title: "ResponseEntity là gì? Khi nào trả ResponseEntity, khi nào trả object thẳng hoặc dùng @ResponseStatus?"
level: junior
access: free
order: 230
subtopic: web-mvc
tags: [spring-mvc, response-entity, http-status]
posts: [thiet-ke-rest-api-spring-boot, dto-response-va-validation-rest-spring]
related: [http-status-codes-rest-api, spring-controller-vs-restcontroller, spring-restcontrolleradvice-exception-handling]
---

## Trả lời ngắn

**`ResponseEntity<T>`** đại diện cho cả HTTP response: **status, header và body**. Trả object thẳng thì Spring luôn trả **`200 OK`** kèm body JSON. Dùng `ResponseEntity` khi status hoặc header **phụ thuộc vào kết quả** (201 kèm `Location`, 204, 404, `ETag`); status cố định thì `@ResponseStatus` gọn hơn.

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

## Tóm tắt

- `ResponseEntity` điều khiển status, header, body.
- Trả object thẳng: luôn 200.
- Status cố định: `@ResponseStatus`; phụ thuộc kết quả: `ResponseEntity`.
- 404 và lỗi nói chung: ném exception, để advice trả format thống nhất.

## Câu hỏi nối tiếp

- **Thêm header cache thế nào?** `ResponseEntity.ok().eTag(v).cacheControl(CacheControl.maxAge(Duration.ofMinutes(5))).body(dto)`.
- **`@ResponseStatus` đặt trên exception thì sao?** Spring trả status đó khi exception thoát ra; tiện nhưng gắn class nghiệp vụ với HTTP, nên ánh xạ ở advice thì hơn.
- **WebFlux dùng gì?** Vẫn là `ResponseEntity`, bọc trong `Mono`.
- **Bẫy:** "Lúc nào cũng nên trả `ResponseEntity` cho chuẩn REST." Với GET trả 200 nó chỉ thêm code thừa; dùng khi thật sự cần status hoặc header.
