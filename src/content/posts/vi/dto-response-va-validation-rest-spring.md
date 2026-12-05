---
title: "DTO, response và validation cho REST API Spring Boot"
description: "ResponseEntity với 201 + Location và 204, envelope hay body thuần, DTO record thay cho entity, map entity sang DTO, PUT và PATCH, quan hệ gửi theo id, custom constraint, normalize trước khi kiểm trùng, Swagger và phân trang trên Spring Boot 4."
date: 2026-11-18
area: api-web
level: mid
access: pro
kind: practice
series: backend-fundamentals
tags: [dto, response-entity, bean-validation, custom-constraint, mapstruct, springdoc]
---

:::summary
```mermaid
flowchart LR
  C["Client"] -->|"Request DTO + validate"| CT["Controller"]
  CT --> SV["Service"]
  SV --> DB["Entity + UNIQUE trong DB"]
  SV -->|"Response DTO"| CT
  CT -->|"201 + Location / 204"| C
  SV -.->|"ném exception"| AD["ControllerAdvice → ProblemDetail"]
```

- `POST` tạo mới trả **201 + `Location`**, `DELETE` trả **204 không body**, lỗi thì ném exception.
- Thành công: envelope gọn (`data`, `meta`) hoặc body thuần; lỗi: **ProblemDetail**; không lặp status trong body.
- Không trả entity: lộ password, `LazyInitializationException`, đệ quy JSON, khoá chặt schema.
- PATCH phải phân biệt "không gửi" với "gửi null"; `findAllById` **bỏ qua im lặng** id không tồn tại.
- Validate trên request DTO, không trên entity; kiểm trùng bằng `UNIQUE`, không chỉ bằng câu SELECT.

**Đọc tiếp nếu:** controller của bạn trả entity JPA, luôn trả 200, hoặc bạn sắp duyệt REST API do AI sinh.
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

## 1. Vấn đề

API user trả thẳng entity `User`: JSON có cả `password` (hash), lần khác ném `LazyInitializationException` khi Jackson gọi `getRoles()`. Tạo mới trả 200 không `Location`; PATCH `{"name":"An"}` xoá mất địa chỉ; gán `permissionIds: [1, 2, 999]` thành công dù quyền 999 không tồn tại.

## 2. Ý chính

**Request DTO** là hợp đồng đầu vào, có validation. **Response DTO** chỉ chứa field được phép lộ. Entity không đi qua biên HTTP; map entity sang DTO **trong transaction** của service.

| Trả entity `User` ra JSON | Chuyện gì xảy ra |
| --- | --- |
| Lộ dữ liệu | `password` và cột nội bộ ra ngoài; thêm cột là lộ thêm |
| Lazy loading | `LazyInitializationException`, hoặc bật open-in-view rồi N+1 âm thầm |
| Đệ quy | `User.roles` → `Role.users` → … : `StackOverflowError` |
| Nhận entity làm `@RequestBody` | **mass assignment**: client gửi thêm `"roles":[...]`, Jackson gán vào |

### 2.1 Chọn cách nào?

| Quyết định | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `ResponseEntity` | cần 201, 204 hay header riêng | trả lỗi (ném exception, advice lo) |
| Envelope `{data, meta}` | cần chỗ cố định cho phân trang, cảnh báo | team muốn body thuần, phân trang qua header |
| `UserResponse.from(user)` | vài chục DTO | mapping phức tạp, nhiều DTO: MapStruct với `unmappedTargetPolicy = ERROR` |
| PATCH bằng JSON Merge Patch hoặc `JsonNullable` | cần "không gửi" khác "gửi null" | thay toàn bộ (dùng PUT) |

## 3. Trong Spring Boot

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

Lỗi validation qua `@RestControllerAdvice` thành một ProblemDetail (RFC 9457) liệt kê **mọi** field sai một lần. Email trùng: normalize (trim, lowercase) rồi dựa vào `UNIQUE`, bắt `DataIntegrityViolationException` thành 409; câu `existsByEmail` trước khi insert vẫn lọt race. Sau reverse proxy, bật xử lý forwarded headers để `Location` không chứa host nội bộ.

::::deep[Quan hệ theo id và custom constraint]
- Cập nhật role gửi `permissionIds` và **thay toàn bộ**. `findAllById` bỏ qua id không tồn tại, nên so số lượng: thiếu thì ném `ResourceNotFoundException` kèm id thiếu (404), không gán thiếu.
- **Custom constraint** = annotation (`@StrongPassword`) + `ConstraintValidator`. Quy tắc nhiều field (ngày kết thúc sau ngày bắt đầu) đặt ở mức class.
- Create và update cần quy tắc khác nhau: tách `CreateUserRequest` và `UpdateUserRequest`, hoặc dùng validation group.
- Đổi mật khẩu là endpoint riêng (`POST /users/{id}/password`) đòi mật khẩu cũ, không nằm trong PATCH chung.
- Phân trang: `page`, `size` có giới hạn tối đa; trang sâu dùng keyset.
::::

## 4. Làm việc với AI

**Giao cho AI:** request/response DTO từ entity, `@WebMvcTest` cho hợp đồng HTTP, OpenAPI annotation, mapper và test mapping.

**Tự kiểm trong code AI viết:**

- [ ] Không controller nào nhận hay trả entity JPA.
- [ ] `POST` tạo mới trả 201 + `Location`; `DELETE` trả 204 không body.
- [ ] Validation nằm trên request DTO; response không có `password`, token.
- [ ] Kiểm trùng có `UNIQUE` ở DB và bắt lỗi thành 409.
- [ ] `findAllById` có so số lượng; PATCH phân biệt "không gửi" với "null".

## 5. Bài tập

### Bài 1: Duyệt controller AI viết

AI ghi "API user hoàn chỉnh, đã validate". Tìm lỗi, sửa.

```java
@PostMapping("/users")
public User create(@Valid @RequestBody User user) {     // User là @Entity, có @Email, @Size trên field
    if (repo.existsByEmail(user.getEmail())) throw new DuplicateException();
    return repo.save(user);                             // trả 200
}
```

::::deep[Lời giải Bài 1]
- Nhận entity: mass assignment (client gửi `"roles":[{"id":1}]` hay `"id":5` để ghi đè).
- Trả entity: lộ `password` hash, lazy loading, đệ quy JSON.
- Validation trên entity: entity lưu hash nên `@Size` kiểm sai thứ; validate chạy cả ở luồng import.
- `existsByEmail` rồi `save`: hai request cùng lúc đều qua kiểm tra. Cần `UNIQUE` và bắt lỗi thành 409; normalize email trước.
- Trả 200 thay vì 201 + `Location`; mật khẩu chưa hash.
- Sửa như mục 3, kèm `@WebMvcTest` khẳng định 201, `Location`, không có `password`, và trùng ra 409.
::::

### Bài 2: PATCH xoá mất dữ liệu

`PATCH /users/42` với body `{"name":"An"}` làm `address` thành null. Code AI viết: `mapper.updateEntity(dto, user)` với DTO có đủ field. Giải thích và đề xuất hai cách sửa.

::::deep[Lời giải Bài 2]
Jackson đọc field thiếu thành `null`, nên DTO không phân biệt "client không gửi `address`" với "client gửi `address: null`". Mapper chép mọi field, kể cả null, đè lên entity.

- **JSON Merge Patch** (RFC 7396): nhận `application/merge-patch+json` dạng `JsonNode`, áp lên bản hiện tại, rồi validate DTO kết quả. Field không có trong body giữ nguyên; field `null` mới là xoá.
- **`JsonNullable<T>`** (`jackson-databind-nullable`): ba trạng thái (không có, null, có giá trị); mapper chỉ chép field `isPresent()`.

Cách nào cũng cần test: body thiếu field giữ giá trị cũ, body có `null` thì xoá.
::::

## Tóm tắt

- 201 + `Location` khi tạo, 204 khi xoá; lỗi ném exception, advice trả ProblemDetail.
- Không trả, không nhận entity; request DTO có validation, response DTO chỉ field được lộ.
- Map entity sang DTO trong transaction của service.
- PATCH phân biệt "không gửi" với "null"; `findAllById` phải so số lượng.
- Kiểm trùng bằng `UNIQUE` trong DB, không chỉ câu SELECT.

Đọc thêm: [Xử lý lỗi tập trung trong Spring Boot](/posts/xu-ly-loi-spring-boot).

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
