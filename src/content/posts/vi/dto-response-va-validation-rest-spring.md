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
### Status và header đúng
Trả object trực tiếp thì luôn ra 200. Cần 201, 204 thì trả **`ResponseEntity`**; lỗi 4xx thì **ném exception** cho `@RestControllerAdvice` xử lý.

| Trường hợp | Trả về |
| --- | --- |
| Đọc thành công | DTO, 200 |
| Tạo mới | `created(uri)`: 201 + `Location` |
| Xoá | `noContent()`: 204, không body |
| Không tìm thấy | Ném exception, advice trả 404 |

### Body thành công và body lỗi
Lỗi dùng **ProblemDetail** (RFC 9457), chuẩn có sẵn trong Spring. Thành công chọn envelope gọn (`data`, `meta`) hoặc body thuần, cả hệ thống một kiểu.

- Không lặp `statusCode` trong body: hai nguồn sự thật sẽ lệch
- ProblemDetail: `type`, `title`, `status`, `detail`, thêm `errors`
- `@JsonInclude(NON_NULL)` bỏ field null như `meta`
- Không trả thẳng `Page<T>`: dựng DTO trang riêng

### Không bao giờ trả entity
**Request DTO** là hợp đồng đầu vào, có validation. **Response DTO** chỉ chứa field được phép lộ. Entity là chi tiết lưu trữ.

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

### Trả entity hỏng ở đâu
Bốn loại sự cố khi `User` đi thẳng ra JSON. Nhận entity làm `@RequestBody` còn mở cửa **mass assignment**: client gửi thêm `"roles"` và Jackson gán vào.

```mermaid
flowchart TD
  E["Trả entity User ra JSON"] --> A["Lộ password hash, cột nội bộ"]
  E --> B["LazyInitializationException hoặc N+1"]
  E --> C["User → Role → User: đệ quy vô tận"]
  E --> D["Đổi tên cột là phá client"]
```

### PATCH, quan hệ và kiểm trùng
PATCH phải phân biệt **"không gửi"** với **"gửi null"**; record toàn field nullable không làm được. Kiểm trùng bằng code chỉ cho thông báo đẹp, **`UNIQUE`** mới là chốt.

- PATCH: JSON Merge Patch hoặc `JsonNullable<T>`
- `findAllById` bỏ qua id thiếu: so số lượng, trả 404
- Nhận ids bằng `Set<Long>`, không `List<Long>`
- Hai request cùng qua `exists`: bắt lỗi `UNIQUE`, trả 409

### Ghi nhớ
- Validation đặt trên request DTO, không trên entity.
- Map entity sang DTO trong transaction của service.
- Constraint tự viết trả `true` cho `null`.
- Tắt Swagger UI công khai ở production.
### Điểm phỏng vấn
- `POST` tạo mới trả gì? → 201 kèm header `Location` trỏ tới resource.
- Vì sao không trả entity? → Lộ dữ liệu, lazy loading, đệ quy, khoá schema.
- PUT khác PATCH? → PUT thay toàn bộ, PATCH chỉ field gửi lên.
### Lỗi thường gặp
- Dựng `ResponseEntity` 404 trong từng method controller.
- `@Size(max = 72)` đếm ký tự, BCrypt đếm 72 byte.
- Gán kết quả `findAllById` mà không so số lượng id.
::::

API user chạy được một tháng thì có bốn phiếu lỗi. Đội mobile thấy trong JSON có `password`, dù đã băm. Trang danh sách thỉnh thoảng trả 500 với `LazyInitializationException`. Một khách đổi tên bằng `PATCH {"name":"An"}` rồi mất luôn địa chỉ. Admin gán quyền `[1, 2, 999]`, hệ thống báo thành công, mà quyền 999 chưa từng tồn tại.

Controller chỉ có vài dòng, nhận `User` và trả `User`. Cả bốn lỗi đều từ đó, hoặc từ những chỗ người viết tin Spring sẽ báo giúp.

## Một record để nhận, một record để trả

`User` là hình dạng của bảng trong database. Trả thẳng nó ra thì cột nào thêm vào sau này cũng tự động ra ngoài. Jackson còn gọi lần lượt mọi getter: chạm vào quan hệ lazy khi transaction đã đóng thì lỗi, gặp `User` trỏ tới `Role` rồi `Role` trỏ ngược về `User` thì đi vòng mãi. Với Jackson 3 của Boot 4 bạn sẽ thấy `Document nesting depth (501) exceeds the maximum allowed`.

Chiều nhận vào còn đáng ngại hơn. Client gửi thêm `"roles":[{"id":1}]` là Jackson gán luôn vào entity, và người ta tự phong mình làm admin. Kiểu lỗ hổng này có tên là mass assignment.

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

Có một chỗ dễ sập ở dòng mật khẩu. `@Size` đếm ký tự còn BCrypt đếm byte, mà một chữ tiếng Việt có dấu tốn hai, ba byte. Mật khẩu 30 chữ "ậ" qua được validation rồi làm Spring Security ném `password cannot be more than 72 bytes`, khách nhận 500. Muốn chặn đúng thì viết một constraint riêng đếm byte.

## Tạo xong thì chỉ cho client chỗ lấy

Trả thẳng object thì Spring luôn gửi 200. Tạo mới nên là 201 kèm header `Location` trỏ tới bản ghi vừa tạo, xoá thì 204 và không có body. Những lúc đó mới cần `ResponseEntity`. App nằm sau Nginx mà `Location` lại chứa tên máy nội bộ thì đặt `server.request.header.forwarded.strategy=framework` (trước Boot 4.2 tên là `server.forward-headers-strategy`).

Lỗi thì đừng dựng response trong từng method. Ném exception, để một `@RestControllerAdvice` đổi thành ProblemDetail và liệt kê hết các field sai trong một lần. [Bài về xử lý lỗi](https://steelreed.com/posts/xu-ly-loi-spring-boot/) làm từ đầu tới cuối phần này. Response thành công thì để trần hay bọc trong `{data, meta}` đều được, miễn cả hệ thống theo một kiểu.

## Hai người đăng ký cùng một email

`existsByEmail` rồi mới `save` trông rất hợp lý. Hai request tới cùng lúc thì cả hai đều hỏi "có chưa", đều được trả lời "chưa", và bạn có hai tài khoản. Chỉ ràng buộc `UNIQUE` trong database chặn được. Bắt `DataIntegrityViolationException` và trả 409. Câu hỏi trước vẫn nên giữ để có thông báo dễ đọc.

Trước khi lưu thì bỏ khoảng trắng hai đầu và đổi về chữ thường, nếu không `An@x.com` với `an@x.com` là hai người.

## Địa chỉ mất, và quyền số 999

Khi client gửi `{"name":"An"}`, Jackson dựng DTO với `address` bằng `null`. Mapper chép đủ mọi field sang entity, trong đó có cả `null`. Với DTO thường, "không gửi" và "gửi null để xoá" trông y như nhau. PUT nghĩa là thay toàn bộ nên không vướng chuyện này. PATCH thì phải có cách phân biệt, bài tập 2 đi qua hai cách.

Còn quyền 999 lọt qua vì `findAllById` lặng lẽ bỏ qua id nó không tìm thấy. Đưa ba id, nhận về hai quyền, không có exception. Nhận id bằng `Set<Long>`, so số lượng trước và sau, thiếu thì trả 404 kèm những id bị thiếu.

## Bài tập

### Bài 1: "API user hoàn chỉnh, đã validate"

AI đưa đoạn này. Có ít nhất năm điều cần sửa, bạn tìm được bao nhiêu?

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

### Bài 2: PATCH mà không mất dữ liệu

`PATCH /users/42` với body `{"name":"An"}` làm `address` thành null, vì code gọi `mapper.updateEntity(dto, user)` với một DTO đủ mọi field. Đưa ra hai cách sửa và nói bạn chọn cách nào.

::::deep[Lời giải Bài 2]
Cách thứ nhất là JSON Merge Patch (RFC 7396). Nhận body dạng `JsonNode`, đắp lên bản hiện tại, rồi validate kết quả. Field không có trong body thì giữ nguyên, field bằng `null` thì xoá.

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
