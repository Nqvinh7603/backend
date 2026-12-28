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

`@Valid` cùng `@NotBlank`, `@Email` chặn dữ liệu sai định dạng và trả `400`. Nó không biết database đang có gì, nên chống trùng phải nhờ `UNIQUE`.

```mermaid
flowchart TD
  R["request JSON"] --> D["@Valid DTO<br/>kiểm hình dạng"]
  D -->|"sai"| E1["400 + field lỗi"]
  D --> S["service<br/>quy tắc nghiệp vụ"]
  S --> DB["DB UNIQUE<br/>nguồn sự thật"]
  DB -->|"trùng"| E2["409 Conflict"]
```

**3 ý phải nói:**

1. `@Valid` chỉ kiểm định dạng.
2. Quy tắc nghiệp vụ ở service.
3. Chống trùng là `UNIQUE` ở DB.

## 1. `@Valid` trả `400` trước khi vào method controller

Client gửi `{"email": "", "password": "123"}` tới endpoint này:

```java
public record CreateUserRequest(
    @NotBlank @Email String email,
    @NotBlank @Size(min = 8, max = 72) String password) {}
@PostMapping("/users")
ResponseEntity<UserDto> create(@Valid @RequestBody CreateUserRequest req) { ... } // sai → 400
```

Jackson đọc JSON thành record, sau đó Spring kiểm các annotation. Email rỗng, mật khẩu có 3 ký tự, cả hai field đều sai nên client nhận `400` và thân method `create` không chạy. Quên `@Valid` thì các annotation trong record không được kiểm, dữ liệu sai đi thẳng xuống service.

## 2. `existsByEmail` không chặn được hai request đồng thời

Người dùng bấm đăng ký hai lần liền. Cả hai request gọi `existsByEmail` khi chưa bên nào commit, cùng nhận `false` rồi cùng insert. Chỉ `UNIQUE` index chặn được lần insert thứ hai. Spring ném `DataIntegrityViolationException`, bạn đổi nó thành `409`.

Nên đổi trong `@RestControllerAdvice`, vì với JPA lỗi này có thể tới lúc commit mới xuất hiện, sau khi code trong service đã chạy xong. Vẫn giữ `existsByEmail` để báo lỗi dễ hiểu trong đa số trường hợp.

## 3. Tách DTO cho create và update

Tạo tài khoản bắt buộc có mật khẩu, còn sửa hồ sơ thì không. Dùng chung một DTO thì `@NotBlank` trên `password` luôn sai với một trong hai. Nên viết hai record riêng, chấp nhận lặp vài field. Validation groups gộp được về một class nhưng khó đọc hơn.

## Câu hỏi nối tiếp

- **Validate tham số đường dẫn, query?** Spring 6.1+ (Boot 3.2+) tự kiểm `@Min` trên `@RequestParam`, lỗi trả `400`; bản cũ hơn cần `@Validated` trên class.
- **Trả lỗi cho client thế nào?** `@RestControllerAdvice` bắt lỗi validate, trả danh sách `{field, message}`.
- **Bẫy:** Form phía frontend đã kiểm thì server vẫn phải kiểm lại. Ai cũng có thể gọi thẳng API bằng `curl` và gửi dữ liệu sai.
