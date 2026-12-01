---
title: "Validate request DTO trong Spring thế nào, và vì sao validation ở tầng API chưa đủ?"
level: mid
access: pro
order: 270
subtopic: rest-design
tags: [validation, spring, dto]
posts: [dto-response-va-validation-rest-spring]
related: [jpa-entity-vs-dto-api-response, put-vs-patch-rest-api, spring-api-error-response-design, database-constraints-vs-app-validation, check-then-act-race-get-or-create]
quiz:
  question: "DTO có `@NotBlank @Email email`, service gọi `existsByEmail` trước khi lưu. Hai request cùng email đến đồng thời. Cái gì chặn trùng chắc chắn?"
  options:
    - "Constraint `UNIQUE` trong DB, lỗi vi phạm map thành `409`"
    - "`@Valid` trên DTO, vì Bean Validation kiểm cả tính duy nhất"
    - "`existsByEmail` trong service, vì nó chạy trước khi insert"
    - "`@Transactional` trên method, vì nó cho các request chạy tuần tự"
  answer: 0
  why: "Bean Validation chỉ kiểm cú pháp; `existsByEmail` có race vì hai request cùng thấy chưa có. Chỉ `UNIQUE` của DB chặn nguyên tử, rồi map lỗi thành `409`."
---

## Trả lời ngắn

**`@Valid`** + Bean Validation trên DTO chặn dữ liệu **sai hình dạng** sớm, trả `400` kèm field lỗi. Quy tắc phụ thuộc dữ liệu kiểm ở **service**, còn tính duy nhất do **constraint `UNIQUE` của DB** chốt.

```mermaid
flowchart TD
  R["request JSON"] --> D["@Valid DTO<br/>kiểm hình dạng"]
  D -->|"sai"| E1["400 + field lỗi"]
  D --> S["service<br/>quy tắc nghiệp vụ"]
  S --> DB["DB UNIQUE<br/>nguồn sự thật"]
  DB -->|"trùng"| E2["409 Conflict"]
```

**3 ý phải nói:**

1. `@NotBlank`, `@Size`, `@Email` + **`@Valid`** chỉ là **kiểm tra cú pháp**, trả `400` có danh sách field lỗi.
2. Quy tắc nghiệp vụ (email chưa tồn tại, id tham chiếu có thật) kiểm ở **service**.
3. `existsByEmail` vẫn có race: **`UNIQUE` của DB** mới bảo đảm, map thành `409`; create/update dùng **hai DTO riêng**.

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

## Câu hỏi nối tiếp

- **Validate path/query param?** Đặt `@Validated` trên controller để `@Min` trên `@RequestParam` có hiệu lực.
- **Ba lớp kiểm tra là gì?** Hình dạng (DTO), nghiệp vụ (service/domain), toàn vẹn (constraint DB); DB là nguồn sự thật.
- **Lỗi validate tham số method ném gì?** `HandlerMethodValidationException` (Spring 6.1+).
- **Bẫy:** "Validate ở frontend là đủ." Mọi client đều gọi thẳng API được; server phải tự validate.
