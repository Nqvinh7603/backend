---
title: "Validate request DTO trong Spring thế nào, và vì sao validation ở tầng API chưa đủ?"
level: mid
access: pro
order: 270
subtopic: rest-design
tags: [validation, spring, dto]
posts: [dto-response-va-validation-rest-spring]
related: [jpa-entity-vs-dto-api-response, put-vs-patch-rest-api, spring-api-error-response-design, database-constraints-vs-app-validation, check-then-act-race-get-or-create]
---

## Trả lời ngắn

Dùng **Bean Validation** (`@NotBlank`, `@Size`, `@Email`…) trên DTO kèm **`@Valid`** ở controller để chặn dữ liệu sai hình dạng sớm và trả `400` có danh sách field lỗi. Nhưng đó chỉ là **kiểm tra cú pháp**. Quy tắc phụ thuộc dữ liệu (email chưa tồn tại, id tham chiếu có thật) kiểm ở **service**, và tính duy nhất cuối cùng do **constraint `UNIQUE` của database** bảo đảm.

## 1. Validate DTO viết thế nào?

```java
public record CreateUserRequest(
    @NotBlank @Email String email,
    @NotBlank @Size(min = 8, max = 72) String password) {}

@PostMapping("/users")
ResponseEntity<UserDto> create(@Valid @RequestBody CreateUserRequest req) { ... }  // sai → 400
```

Gom lỗi bằng `@RestControllerAdvice` xử lý `MethodArgumentNotValidException`, trả Problem Details với mảng `errors[{field, message}]`.

## 2. Create và update: groups hay hai DTO?

**Validation groups** (`@NotNull(groups = Create.class)`) gom vào một class nhưng khó đọc, dễ sai. **Hai DTO riêng** (`CreateUserRequest`, `UpdateUserRequest`) rõ hơn, ràng buộc riêng, tiến hoá độc lập: nên chọn mặc định.

## 3. Đã `existsByEmail` sao vẫn cần UNIQUE?

Hai request đồng thời có thể cùng qua `existsByEmail` rồi cùng insert, nên `UNIQUE` index mới là chốt chặn thật; bắt `DataIntegrityViolationException` và trả `409`. Chi tiết ở câu [Constraint DB và validate ở Java](/interview/data-modeling/database-constraints-vs-app-validation/) và [Check-then-act và get-or-create](/interview/transactions/check-then-act-race-get-or-create/).

## 4. Còn bẫy nào?

- **Id tham chiếu không tồn tại**: `findAllById(ids)` âm thầm bỏ id sai. Nhận `Set`, so kích thước kết quả với đầu vào, thiếu thì trả `404`/`422` nêu rõ id nào.
- **Mật khẩu và BCrypt**: BCrypt chỉ dùng **72 byte** đầu. `@Size(max=72)` đếm ký tự, không phải byte UTF-8; cần constraint đếm byte hoặc dùng Argon2. Luôn có giới hạn trên để tránh DoS bằng chuỗi cực dài.

## Tóm tắt

- `@Valid` + Bean Validation chặn sai hình dạng, trả 400.
- Quy tắc nghiệp vụ kiểm ở service.
- Tính duy nhất do `UNIQUE` của DB, map thành 409.
- Create/update: hai DTO riêng.

## Câu hỏi nối tiếp

- **Validate path/query param?** Đặt `@Validated` trên controller để `@Min` trên `@RequestParam` có hiệu lực.
- **Ba lớp kiểm tra là gì?** Hình dạng (DTO), nghiệp vụ (service/domain), toàn vẹn (constraint DB); DB là nguồn sự thật.
- **Lỗi validate tham số method ném gì?** `HandlerMethodValidationException` (Spring 6.1+).
- **Bẫy:** "Validate ở frontend là đủ." Mọi client đều gọi thẳng API được; server phải tự validate.
