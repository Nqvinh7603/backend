---
title: "DTO, response và validation cho REST API Spring Boot"
description: "Một API user trả thẳng entity: lộ mật khẩu đã băm, sửa tên thì mất địa chỉ, gán quyền không tồn tại vẫn báo thành công. Sửa từng chỗ với DTO, mã trả về đúng, ràng buộc unique, và một PATCH phân biệt được \"không gửi\" với \"gửi null\"."
date: 2026-11-18
area: api-web
level: mid
access: pro
kind: practice
series: backend-fundamentals
tags: [dto, response-entity, bean-validation, custom-constraint, mapstruct, springdoc]
---

:::summary
Đừng để entity JPA đi ra hay đi vào qua API. Nhận bằng một record có validation, trả bằng một record khác chỉ chứa những gì client được thấy. Tạo mới trả 201 kèm `Location`, trùng email thì dựa vào ràng buộc `UNIQUE` của database, và PATCH phải biết field nào client không gửi.
:::

::::sheet
### Chọn HTTP status và header Location
Trả object trực tiếp thì luôn ra 200, cần 201 hoặc 204 thì trả `ResponseEntity`. Với lỗi 4xx, ném exception để `@RestControllerAdvice` xử lý.

| Trường hợp | Trả về |
| --- | --- |
| Đọc thành công | DTO, 200 |
| Tạo mới | `created(uri)`: 201 + `Location` |
| Xoá | `noContent()`: 204, không body |
| Không tìm thấy | Ném exception, `@RestControllerAdvice` trả 404 |

### Định dạng response thành công và lỗi ProblemDetail
Body lỗi dùng **ProblemDetail** (RFC 9457), Spring có sẵn. Body thành công để trần hoặc bọc trong `data`, `meta`, cả hệ thống theo một kiểu.

- Không lặp `statusCode` trong body vì dễ lệch với HTTP status
- ProblemDetail có `type`, `title`, `status`, `detail`, thêm được `errors`
- `@JsonInclude(NON_NULL)` bỏ field null như `meta`
- Không trả thẳng `Page<T>`, hãy tạo DTO riêng

### Tách request DTO và response DTO
**Request DTO** mô tả dữ liệu client gửi lên và có validation. **Response DTO** chỉ chứa những field client được thấy.

```java
public record CreateUserRequest(
    @NotBlank @Size(max = 100) String name,
    @NotBlank @Email String email,
    @NotBlank @Size(min = 8, max = 72)
    String password) {}

public record UserResponse(Long id,
    String name, String email,
    List<String> roles) {}   // không password
```

### Lỗi khi dùng entity làm request hoặc response
Trả thẳng entity `User` ra JSON gây bốn loại sự cố. Nhận entity làm `@RequestBody` còn gây **mass assignment**, vì Jackson gán cả `"roles"` client gửi thêm.

```mermaid
flowchart TD
  E["Trả entity User ra JSON"] --> A["Lộ password hash, cột nội bộ"]
  E --> B["LazyInitializationException hoặc N+1"]
  E --> C["User → Role → User: đệ quy vô tận"]
  E --> D["Đổi tên cột là phá client"]
```

### PATCH, gán role theo id và chống trùng email
PATCH phải phân biệt field không gửi với field gửi null, DTO thường không làm được. Kiểm trùng bằng code chỉ cho thông báo dễ đọc, `UNIQUE` mới chặn được trùng.

- Làm PATCH bằng JSON Merge Patch hoặc `JsonNullable<T>`
- So số lượng id sau `findAllById`, thiếu thì trả 404
- Nhận id bằng `Set<Long>` để bỏ id trùng
- Bắt lỗi vi phạm `UNIQUE` và trả 409

### Ghi nhớ
- Validation đặt trên request DTO, không trên entity.
- Chuyển entity sang DTO trong service, khi transaction còn mở.
- Constraint tự viết trả `true` cho `null`.
- Tắt Swagger UI công khai ở production.
### Điểm phỏng vấn
- `POST` tạo mới trả gì? → Trả 201 kèm header `Location` trỏ tới bản ghi vừa tạo.
- Vì sao không trả entity? → Dễ lộ dữ liệu, lỗi lazy loading, JSON lặp vô tận, đổi cột là hỏng client.
- PUT khác PATCH? → PUT thay toàn bộ, PATCH chỉ sửa field được gửi lên.
### Lỗi thường gặp
- Tự tạo `ResponseEntity` 404 trong từng method của controller.
- Dùng `@Size(max = 72)` cho mật khẩu, trong khi BCrypt giới hạn 72 byte.
- Dùng kết quả `findAllById` mà không so số lượng id.
::::

API user chạy được một tháng thì có bốn phiếu lỗi. Đội mobile thấy trong JSON có `password`, dù đã băm. Trang danh sách thỉnh thoảng trả 500 với `LazyInitializationException`. Một khách đổi tên bằng `PATCH {"name":"An"}` rồi mất luôn địa chỉ. Admin gán quyền `[1, 2, 999]`, hệ thống báo thành công, mà quyền 999 chưa từng tồn tại.

Controller chỉ có vài dòng, nhận `User` và trả `User`. Cả bốn lỗi đều từ đó, hoặc từ những chỗ người viết tưởng Spring sẽ tự báo lỗi.

## Tách request DTO và response DTO khỏi entity

Entity `User` ánh xạ với bảng trong database. Trả thẳng nó ra thì cột nào thêm vào sau này cũng tự động có trong JSON. Jackson còn gọi lần lượt mọi getter: chạm vào quan hệ lazy khi transaction đã đóng thì lỗi, gặp `User` trỏ tới `Role` rồi `Role` trỏ ngược về `User` thì lặp mãi. Với Jackson 3 của Boot 4 bạn sẽ thấy `Document nesting depth (501) exceeds the maximum allowed`.

Dùng entity để nhận request còn nguy hiểm hơn. Client gửi thêm `"roles":[{"id":1}]` là Jackson gán luôn vào entity, và người dùng tự cấp được quyền admin cho mình. Lỗ hổng này có tên là mass assignment.

```mermaid
flowchart LR
  C["Client"] -->|"Request DTO + validate"| CT["Controller"]
  CT --> SV["Service"]
  SV --> DB["Entity + UNIQUE trong DB"]
  SV -->|"Response DTO"| CT
  CT -->|"201 + Location / 204"| C
  SV -.->|"ném exception"| AD["ControllerAdvice → ProblemDetail"]
```

Cách sửa là hai record, mỗi chiều một cái:

```java
public record CreateUserRequest(
        @NotBlank @Size(max = 100) String name,
        @NotBlank @Email @Size(max = 255) String email,
        @NotBlank @Size(min = 8, max = 72) String password) {}   // 72: BCrypt chỉ đọc 72 byte đầu

public record UserResponse(Long id, String name, String email, List<String> roles) {
    static UserResponse from(User u) {
        return new UserResponse(u.getId(), u.getName(), u.getEmail(),
                u.getRoles().stream().map(Role::getName).sorted().toList());
    }
}

@PostMapping
public ResponseEntity<UserResponse> create(@Valid @RequestBody CreateUserRequest req) {
    UserResponse created = userService.create(req);
    URI location = ServletUriComponentsBuilder.fromCurrentRequest()
            .path("/{id}").buildAndExpand(created.id()).toUri();     // .../api/v1/users/42
    return ResponseEntity.created(location).body(created);           // 201
}
```

Gọi `UserResponse.from(user)` bên trong service, khi transaction còn mở. Vài chục DTO thì viết tay như trên vẫn dễ đọc. Nhiều hơn thì dùng MapStruct, đặt `unmappedTargetPolicy = ERROR` để quên một field là không compile được.

Dòng mật khẩu có một lỗi dễ bỏ sót. `@Size` đếm ký tự còn BCrypt đếm byte, mà một chữ tiếng Việt có dấu tốn hai, ba byte. Mật khẩu 30 chữ "ậ" qua được validation rồi làm Spring Security ném `password cannot be more than 72 bytes`, khách nhận 500. Muốn chặn đúng thì viết một constraint riêng đếm byte.

## Trả 201 kèm Location khi tạo, 204 khi xoá

Trả thẳng object thì Spring luôn gửi 200. Tạo mới nên là 201 kèm header `Location` trỏ tới bản ghi vừa tạo, xoá thì 204 và không có body. Hai trường hợp này cần `ResponseEntity`. App nằm sau Nginx mà `Location` lại chứa tên máy nội bộ thì đặt `server.request.header.forwarded.strategy=framework` (trước Boot 4.2 tên là `server.forward-headers-strategy`).

Với lỗi, đừng tự tạo response trong từng method. Ném exception, để một `@RestControllerAdvice` đổi thành ProblemDetail và liệt kê hết các field sai trong một lần. [Bài về xử lý lỗi](https://steelreed.com/posts/xu-ly-loi-spring-boot/) hướng dẫn phần này từ đầu tới cuối. Response thành công thì để trần hay bọc trong `{data, meta}` đều được, miễn cả hệ thống theo một kiểu.

## Chống trùng email bằng ràng buộc UNIQUE

Gọi `existsByEmail` rồi mới `save` trông hợp lý, nhưng chưa đủ. Khi hai request đăng ký cùng một email tới cùng lúc, cả hai đều thấy email chưa tồn tại, cùng lưu, và bạn có hai tài khoản. Chỉ ràng buộc `UNIQUE` trong database chặn được. Bắt `DataIntegrityViolationException` và trả 409. Vẫn nên giữ bước `existsByEmail` để có thông báo dễ đọc.

Trước khi lưu thì bỏ khoảng trắng hai đầu và đổi về chữ thường, nếu không `An@x.com` và `an@x.com` sẽ thành hai tài khoản.

## PATCH ghi đè null và findAllById bỏ qua id không tồn tại

Khi client gửi `{"name":"An"}`, Jackson dựng DTO với `address` bằng `null`. Mapper chép đủ mọi field sang entity, trong đó có cả `null`. Với DTO thường, "không gửi" và "gửi null để xoá" trông y như nhau. PUT nghĩa là thay toàn bộ nên không vướng chuyện này. PATCH thì phải có cách phân biệt, và bài tập 2 trình bày hai cách.

Còn quyền 999 lọt qua vì `findAllById` bỏ qua id không tìm thấy mà không báo lỗi. Đưa ba id, nhận về hai quyền, không có exception. Nhận id bằng `Set<Long>`, so số lượng trước và sau, thiếu thì trả 404 kèm những id bị thiếu.

## Bài tập

### Bài 1: Tìm lỗi trong API tạo user do AI viết

AI đưa đoạn này và nói đây là "API user hoàn chỉnh, đã validate". Có ít nhất năm điều cần sửa, bạn tìm được bao nhiêu?

```java
@PostMapping("/users")
public User create(@Valid @RequestBody User user) {     // User là @Entity, có @Email, @Size trên field
    if (repo.existsByEmail(user.getEmail())) throw new DuplicateException();
    return repo.save(user);                             // trả 200
}
```

::::deep[Lời giải Bài 1]
- Nhận entity: client gửi thêm `"roles"` để tự cấp quyền, hoặc `"id": 5` để ghi đè người khác.
- Trả entity: lộ mật khẩu đã băm, dễ dính lazy loading và JSON lặp.
- Mật khẩu lưu thẳng, chưa băm. Khi thêm bước băm vào thì `@Size` trên entity lại kiểm chuỗi băm chứ không kiểm mật khẩu.
- `existsByEmail` rồi `save` vẫn lọt hai request cùng lúc. Cần `UNIQUE`, trả 409, và chuẩn hoá email trước.
- Trả 200 thay cho 201 kèm `Location`.

Viết `@WebMvcTest` kiểm bốn điều: status 201, có `Location`, JSON không có `password`, và email trùng ra 409.
::::

### Bài 2: Sửa PATCH để không ghi null vào field không gửi

`PATCH /users/42` với body `{"name":"An"}` làm `address` thành null, vì code gọi `mapper.updateEntity(dto, user)` với một DTO đủ mọi field. Đưa ra hai cách sửa và nói bạn chọn cách nào.

::::deep[Lời giải Bài 2]
Cách thứ nhất là JSON Merge Patch (RFC 7396). Nhận body dạng `JsonNode`, gộp vào dữ liệu hiện tại, rồi validate kết quả. Field không có trong body thì giữ nguyên, field bằng `null` thì xoá.

Cách thứ hai là `JsonNullable<T>` trong `jackson-databind-nullable`. Mỗi field có ba trạng thái: không gửi, gửi null, gửi giá trị. Mapper chỉ chép field nào có mặt. Với Jackson 3 phải đăng ký `JsonNullableJackson3Module`.

Resource ít field thì chọn cách hai, vì DTO vẫn có kiểu rõ ràng và validation chạy như thường. Nhiều field lồng nhau thì merge patch gọn hơn.

Cách nào cũng cần hai test: thiếu field thì giá trị cũ còn nguyên, gửi `null` thì bị xoá.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| data transfer object | /ˈdeɪ.tə ˈtræns.fɝː ˈɑːb.dʒekt/ | object chở dữ liệu qua biên | "Request and response DTOs are two separate contracts." |
| envelope | /ˈen.və.loʊp/ | lớp bọc response | "We wrap success bodies in a small envelope with data and meta." |
| mass assignment | /mæs əˈsaɪn.mənt/ | gán hàng loạt field ngoài ý muốn | "Binding the entity directly opens the door to mass assignment." |
| merge patch | /mɝːdʒ pætʃ/ | PATCH kiểu gộp (RFC 7396) | "With merge patch, null means remove and a missing field means keep." |
| custom constraint | /ˈkʌs.təm kənˈstreɪnt/ | ràng buộc validation tự viết | "Password strength is a custom constraint that counts bytes." |
| cross-field validation | /krɔːs fiːld ˌvæl.əˈdeɪ.ʃən/ | kiểm tra giữa nhiều field | "Matching passwords is a cross-field rule on the record." |
| normalize | /ˈnɔːr.mə.laɪz/ | chuẩn hoá | "We normalize the email before the uniqueness check." |
| silently skip | /ˈsaɪ.lənt.li skɪp/ | bỏ qua không báo | "findAllById silently skips unknown ids." |
| source of truth | /sɔːrs əv truːθ/ | nguồn sự thật | "The HTTP status is the single source of truth, not a field in the body." |
| backward compatible | /ˈbæk.wɚd kəmˈpæt.ə.bəl/ | tương thích ngược | "Adding an optional field keeps the API backward compatible." |
