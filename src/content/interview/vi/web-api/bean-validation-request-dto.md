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
  wrong:
    - "Bean Validation chỉ kiểm từng giá trị có đúng dạng không. Nó không biết trong DB đã có email đó hay chưa."
    - "Giữa lúc kiểm và lúc insert có khe hở: hai request cùng thấy chưa có rồi cùng insert."
    - "`@Transactional` không xếp hàng các request. Hai transaction vẫn chạy song song và không thấy dòng chưa commit của nhau."
---

## Trả lời ngắn

**`@Valid`** cùng `@NotBlank`, `@Email` chặn dữ liệu **sai hình dạng** ở cửa, trả `400`. Chống trùng phải do **`UNIQUE` của database** chốt.

```mermaid
flowchart TD
  R["request JSON"] --> D["@Valid DTO<br/>kiểm hình dạng"]
  D -->|"sai"| E1["400 + field lỗi"]
  D --> S["service<br/>quy tắc nghiệp vụ"]
  S --> DB["DB UNIQUE<br/>nguồn sự thật"]
  DB -->|"trùng"| E2["409 Conflict"]
```




**3 ý phải nói:**

1. `@Valid` chỉ kiểm hình dạng.
2. Quy tắc nghiệp vụ ở service.
3. Chống trùng là `UNIQUE` ở DB.

## 1. Validate DTO viết thế nào?

Giống bảo vệ soát vé ở cửa: chỉ xem vé có đúng mẫu không, còn ghế có trống không là việc bên trong.

```java
public record CreateUserRequest(
    @NotBlank @Email String email,
    @NotBlank @Size(min = 8, max = 72) String password) {}
@PostMapping("/users")
ResponseEntity<UserDto> create(@Valid @RequestBody CreateUserRequest req) { ... } // sai → 400
```

## 2. Đã `existsByEmail` sao vẫn cần UNIQUE?

Hai request cùng email đến đồng thời có thể **cùng qua `existsByEmail`** rồi cùng insert. Chỉ **`UNIQUE` index** mới chặn chắc; bắt `DataIntegrityViolationException` rồi trả **`409`**.

## 3. Create và update dùng chung DTO không?

Nên **tách hai DTO** (`CreateUserRequest`, `UpdateUserRequest`): constraint rõ ràng, sửa cái này không ảnh hưởng cái kia. Validation groups gom chung được nhưng khó đọc.

## Câu hỏi nối tiếp

- **Validate tham số đường dẫn, query?** Spring 6.1+ (Boot 3.2+) tự kiểm `@Min` trên `@RequestParam`, lỗi trả `400`; bản cũ hơn cần `@Validated` trên class.
- **Trả lỗi đẹp thế nào?** `@RestControllerAdvice` bắt lỗi validate, trả danh sách `{field, message}`.
- **Bẫy:** "Frontend đã validate là đủ." Ai cũng gọi thẳng API được; server phải tự kiểm.
