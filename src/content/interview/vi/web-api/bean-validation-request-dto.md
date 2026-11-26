---
title: "Validate request DTO trong Spring thế nào, và vì sao validation ở tầng API chưa đủ?"
level: mid
access: pro
order: 90
tags: [validation, spring, dto]
posts: [dto-response-va-validation-rest-spring]
related: [rest-dto-vs-jpa-entity, put-vs-patch-rest-api, rest-error-response-format]
---

## Trả lời ngắn

Dùng Bean Validation (`@NotBlank`, `@Size`, `@Email`…) trên DTO kèm `@Valid` ở controller để chặn dữ liệu sai hình dạng sớm và trả `400` có danh sách field lỗi. Nhưng đó chỉ là kiểm tra cú pháp; quy tắc phụ thuộc dữ liệu (email chưa tồn tại, id tham chiếu có thật) phải kiểm ở service, và tính duy nhất cuối cùng phải do constraint `UNIQUE` của database bảo đảm vì kiểm tra trước rồi insert có race condition.

## Giải thích sâu

### Create và update: groups hay hai DTO?
Validation groups (`@NotNull(groups = Create.class)`) gom vào một class nhưng khó đọc và dễ sai. Hai DTO riêng (`CreateUserRequest`, `UpdateUserRequest`) rõ ràng hơn, mỗi cái có ràng buộc riêng, và tiến hoá độc lập — đó là lựa chọn mặc định nên đề xuất.

### existsByEmail vẫn cần UNIQUE
```java
if (repo.existsByEmail(req.email())) throw new EmailTakenException();
repo.save(user); // hai request đồng thời đều qua được dòng trên
```
Hai request cùng lúc đều thấy "chưa tồn tại" rồi cùng insert. `UNIQUE` index là chốt chặn thật; bắt `DataIntegrityViolationException` và map thành `409 Conflict`. Kiểm tra trước vẫn có ích để trả thông báo thân thiện trong trường hợp thường.

### Tham chiếu id không tồn tại
`findAllById(permissionIds)` âm thầm bỏ qua id sai, client nhận `200` dù dữ liệu thiếu. Nhận ids bằng `Set`, so kích thước kết quả với đầu vào, thiếu thì trả `404`/`422` nêu rõ id nào.

### Mật khẩu và BCrypt
BCrypt chỉ dùng 72 byte đầu. `@Size(max=72)` đếm ký tự, không phải byte UTF-8 — cần constraint đếm byte hoặc dùng Argon2. Luôn đặt giới hạn trên để tránh DoS bằng chuỗi cực dài.

## Mẹo trả lời / Câu hỏi nối tiếp

- Gom lỗi bằng `@RestControllerAdvice` xử lý `MethodArgumentNotValidException`, trả Problem Details với mảng `errors[{field, message}]`.
- Validate path/query param: đặt `@Validated` trên controller để `@Min` trên `@RequestParam` có hiệu lực.
- Senior: tách ba lớp — hình dạng (DTO), nghiệp vụ (service/domain), toàn vẹn (constraint DB) — và giải thích lớp nào là nguồn sự thật.
- **Hiểu lầm thường gặp:** validate ở frontend là đủ. Mọi client đều gọi thẳng API được; server phải tự validate.
