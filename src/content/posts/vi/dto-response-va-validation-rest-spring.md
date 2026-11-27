---
title: "DTO, response và validation cho REST API Spring Boot"
description: "ResponseEntity với 201 + Location và 204, envelope hay body thuần, DTO record thay cho entity, map entity sang DTO, PUT và PATCH, quan hệ gửi theo id, custom constraint, chuẩn hoá trước khi kiểm trùng, Swagger và phân trang trên Spring Boot 4."
date: 2026-11-18
area: api-web
level: mid
kind: practice
series: backend-fundamentals
tags: [dto, response-entity, bean-validation, custom-constraint, mapstruct, springdoc]
---

Controller chạy được chưa có nghĩa là API dễ dùng và an toàn: status sai, lộ mật khẩu, PATCH xoá mất dữ liệu, id không tồn tại bị bỏ qua im lặng. Bài này đi qua từng quyết định ở biên HTTP, với code đã chạy trong lab HR (user, role, permission). Nên đọc trước [quy ước REST](/posts/thiet-ke-rest-api-spring-boot) và [xử lý lỗi tập trung](/posts/xu-ly-loi-spring-boot).

:::summary
- `POST` tạo mới trả **201 + `Location`**, `DELETE` trả **204 không body**, lỗi thì ném exception.
- Thành công: envelope gọn (`data`, `meta`) hoặc body thuần; lỗi: **ProblemDetail**; không lặp status trong body.
- Không trả entity: lộ password, `LazyInitializationException`, đệ quy JSON, khoá chặt schema.
- Request DTO và response DTO là hai hợp đồng khác nhau; record + `from()` là đủ.
- PATCH phải phân biệt "không gửi" với "gửi null".
- `findAllById` **bỏ qua im lặng** id không tồn tại: so số lượng rồi báo 404.
- Bẫy số 1: validate trên entity thay vì DTO, và tin câu kiểm trùng thay vì `UNIQUE`.

**Hình dung:** DTO là quầy giao dịch ngân hàng: khách chỉ thấy phiếu điền và biên lai, không thấy sổ cái bên trong.
:::

**Sơ đồ tóm tắt:**

```mermaid
flowchart LR
  C[Client] -->|"Request DTO + validate"| CT[Controller]
  CT --> SV[Service]
  SV --> DB["Entity + UNIQUE trong DB"]
  SV -.-> FA["findAllById: so số lượng → 404"]
  SV -->|Response DTO| CT
  CT -->|"201 + Location / 204"| C
  SV -.->|ném exception| AD[ControllerAdvice]
  AD -->|ProblemDetail| C
```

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


## 1. ResponseEntity: status và header đúng

**Ý chính:** cần 201, 204 hay header riêng thì trả `ResponseEntity`; 4xx/5xx thì ném exception.

| Trường hợp | Cách trả | Ghi chú |
| --- | --- | --- |
| Đọc thành công | trả DTO trực tiếp, hoặc `ResponseEntity.ok(body)` | 200 |
| Tạo mới | `ResponseEntity.created(uri).body(dto)` | 201, `Location` trỏ tới resource mới |
| Xoá, logout | `ResponseEntity.noContent().build()` | 204, **không** có body |
| Không tìm thấy, trùng | `throw new ResourceNotFoundException(...)` | advice đổi thành 404/409 |

```java
@PostMapping
public ResponseEntity<ApiResponse<UserResponse>> create(@Valid @RequestBody CreateUserRequest req) {
    UserResponse created = userService.create(req);
    URI location = ServletUriComponentsBuilder.fromCurrentRequest()
            .path("/{id}").buildAndExpand(created.id()).toUri();      // http://host/api/v1/users/42
    return ResponseEntity.created(location).body(ApiResponse.of("User created", created));
}

@GetMapping("/{id}")
public ApiResponse<UserResponse> get(@PathVariable Long id) {
    return ApiResponse.of(userService.get(id));   // không tìm thấy: service ném, advice trả 404
}
```

Sau reverse proxy, bật `server.request.header.forwarded.strategy=framework` (trước Spring Boot 4.2: `server.forward-headers-strategy=framework`), nếu không `Location` chứa host nội bộ.

:::pitfall[Dựng ResponseEntity 404 trong từng method controller]{level=junior}
Mỗi method tự `if (user == null) return ResponseEntity.status(NOT_FOUND).body(ApiResponse.notFound(...))`: lặp ở mọi endpoint, dễ quên, format lỗi lệch dần. Service ném `ResourceNotFoundException`, một `@RestControllerAdvice` đổi thành 404 ([xử lý lỗi tập trung](/posts/xu-ly-loi-spring-boot)).
:::

::::deep[ServletUriComponentsBuilder]
`ResponseEntity` gói ba thứ: status, header, body; trả object trực tiếp thì luôn ra 200. `ServletUriComponentsBuilder.fromCurrentRequest()` lấy scheme, host, path của request hiện tại, nên `Location` đúng cả khi đổi port hay prefix; `framework` làm nó đọc `X-Forwarded-*`. Với advice, controller chỉ còn đường thành công.
::::

## 2. Body thành công: envelope, body thuần hay ProblemDetail

**Ý chính:** lỗi dùng ProblemDetail (RFC 9457); thành công chọn một kiểu cho cả hệ thống, không có `statusCode`.

```java
/** Envelope cho body thành công. Lỗi dùng ProblemDetail (RFC 9457). */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ApiResponse<T>(String message, T data, PageMeta meta) {
    public static <T> ApiResponse<T> of(T data) { return new ApiResponse<>(null, data, null); }
    public static <T> ApiResponse<T> of(String message, T data) { return new ApiResponse<>(message, data, null); }
    public static <T> ApiResponse<List<T>> page(List<T> items, PageMeta meta) { return new ApiResponse<>(null, items, meta); }
    public record PageMeta(int page, int size, long total, int pages) {}
}
```

:::tradeoff[Envelope hay body thuần cho response thành công]{level=mid}
| Kiểu | Được | Mất |
| --- | --- | --- |
| Body thuần (`{"id":42,...}`) | Đúng tinh thần HTTP, ít byte, dễ cache, client OpenAPI gọn | Phân trang qua header (`Link`, `X-Total-Count`) hoặc DTO trang riêng |
| Envelope (`{"data":...,"meta":...}`) | Chỗ cố định cho `meta`, `message`, cảnh báo deprecation; một hàm unwrap | Thêm lớp lồng, generic phức tạp trong OpenAPI |
:::

::::deep[Vì sao không lặp statusCode trong body]
- Thiết kế hay gặp: mọi body có `statusCode`, `message`, `data` (thành công) hoặc `statusCode`, `message`, `error`, `details` (lỗi). Ý tốt là nhất quán, nhưng `statusCode` là nguồn sự thật thứ hai, có lúc lệch (body ghi 200, header 500 do filter); client, proxy, monitoring đều đọc header.
- Format lỗi tự chế trong khi đã có chuẩn: ProblemDetail có `type`, `title`, `status`, `detail`, `instance`, thêm được `errors`; Spring Security và Spring MVC đều trả được nó.
- `@JsonInclude(NON_NULL)` bỏ field null, nên `GET /users/42` không có `"meta": null`; test lab: `jsonPath("$.meta").doesNotExist()`.
::::

## 3. DTO: không bao giờ trả entity

**Ý chính:** request DTO là hợp đồng đầu vào (có validation), response DTO chỉ chứa field được phép lộ; entity không qua biên HTTP.

```java
/** Hợp đồng đầu vào: validation nằm ở đây, không nằm trên entity. */
public record CreateUserRequest(
        @NotBlank @Size(max = 100) String name,
        @NotBlank @Email @Size(max = 255) String email,
        @NotBlank @Size(min = 8, max = 72) String password,   // 72: BCrypt chỉ đọc 72 byte đầu
        User.Gender gender) {}

/** Hợp đồng đầu ra: không password, không collection lazy. */
public record UserResponse(Long id, String name, String email, User.Gender gender,
                           List<String> roles, Instant createdAt) {
    static UserResponse from(User u) {
        return new UserResponse(u.getId(), u.getName(), u.getEmail(), u.getGender(),
                u.getRoles().stream().map(Role::getName).sorted().toList(), u.getCreatedAt());
    }
}
```

| Trả entity `User` ra JSON | Chuyện gì xảy ra |
| --- | --- |
| Lộ dữ liệu | `password` (hash) và các cột nội bộ ra ngoài; thêm cột mới là lộ thêm |
| Lazy loading | Jackson gọi `getRoles()` sau khi transaction đóng: `LazyInitializationException`, hoặc bật open-in-view rồi N+1 âm thầm |
| Đệ quy | `User.roles` → `Role.users` → `User.roles`... : `StackOverflowError` hoặc JSON vô tận |
| Khoá chặt | đổi tên cột là phá client; API không thể có field tính toán riêng |

Nhận entity làm `@RequestBody` mở cửa **mass assignment**: client gửi thêm `"roles":[...]` hay `"id":1` và Jackson gán vào.

:::pitfall[Đặt annotation validation lên entity]{level=mid}
`@NotBlank`, `@Email`, `@Size(min = 6)` cho password trên entity `User`: entity lưu **hash**, nên kiểm sai thứ; Hibernate validate cả luồng khác (import, đổi mật khẩu); create và update cần quy tắc khác nhau. Validation đặt trên **request DTO**; entity giữ `nullable = false`, `unique`, độ dài cột.
:::

::::deep[Record làm DTO]
DTO (data transfer object) chỉ chở dữ liệu qua biên. Record hợp làm DTO: bất biến, có sẵn `equals`/`toString`, Jackson đọc ghi không cần setter. Compact constructor để chuẩn hoá, và vì sao record không làm JPA entity, ở [bài Java 17, 21 và 25](/posts/java-17-21-record-sealed-pattern-matching). DTO chỉ có field client được phép gửi; database là chốt cuối.
::::

## 4. Map entity sang DTO

**Ý chính:** vài chục DTO thì `from()` hoặc mapper viết tay là đủ; map phải xảy ra **trong transaction** của service.

| Cách | Ưu | Nhược |
| --- | --- | --- |
| Static factory (`UserResponse.from(user)`) | Ngắn, nằm cạnh DTO | DTO biết entity |
| Mapper viết tay (`UserMapper` là `@Component`) | Tách hai phía, có chỗ cho logic (che email, đổi đơn vị) | Dễ quên field mới, cần test mapping |
| MapStruct | Sinh code lúc compile, không reflection, `unmappedTargetPolicy = ERROR` | Thêm annotation processor, logic ẩn, dễ vô tình map `password` |

Lab gặp thật: controller gọi `user.getRoles()` sau khi service trả về, với `open-in-view=false` ra `LazyInitializationException`. Sửa: service trả record đã dựng xong.

::::deep[Khi nào chuyển MapStruct]
MapStruct nhanh như viết tay, bớt boilerplate khi có hàng trăm field; policy `ERROR` làm compile báo lỗi khi quên field mới. Lỗi mapping của nó khó đọc với người mới. Viết tay rõ ràng, debug được, review thấy ngay field nào ra ngoài. Gợi ý: dự án nhỏ và vừa viết tay; khi mapping thành việc lặp chiếm thời gian review thì chuyển MapStruct với policy báo lỗi.
::::

## 5. PUT, PATCH và quan hệ theo id

**Ý chính:** PUT thay toàn bộ; PATCH phải phân biệt `{"address": null}` (xoá) với `{}` (giữ nguyên); quan hệ nhận theo id, kiểm đủ rồi mới gán.

| Cách làm PATCH | Ghi chú |
| --- | --- |
| JSON Merge Patch (RFC 7396, `application/merge-patch+json`) | Đọc thành `JsonNode`, áp lên bản hiện tại, validate DTO kết quả; rõ nghĩa nhất |
| `JsonNullable<T>` (`jackson-databind-nullable`) | Ba trạng thái: không có, null, có giá trị |
| Endpoint riêng | Đổi mật khẩu là `POST /users/{id}/password` đòi mật khẩu cũ |

Cập nhật role gửi `permissionIds: [1, 2, 3]` và **thay toàn bộ**, không cộng dồn:

```java
Set<Permission> loadAll(Set<Long> ids) {
    List<Permission> found = permissions.findAllById(ids);
    if (found.size() != ids.size()) {    // findAllById bỏ qua im lặng id không tồn tại
        Set<Long> foundIds = found.stream().map(Permission::getId).collect(Collectors.toSet());
        Long missing = ids.stream().filter(id -> !foundIds.contains(id)).findFirst().orElseThrow();
        throw new ResourceNotFoundException("Permission", "id", missing);
    }
    return new HashSet<>(found);
}

@Transactional
public Role replacePermissions(Long roleId, Set<Long> permissionIds) {
    Role role = roles.findWithPermissionsById(roleId)
            .orElseThrow(() -> new ResourceNotFoundException("Role", "id", roleId));
    role.replacePermissions(loadAll(permissionIds));   // clear() + addAll(): ngữ nghĩa PUT
    return role;                                       // dirty checking ghi phần chênh của bảng nối khi commit
}
```

:::pitfall[findAllById không báo lỗi khi thiếu id]{level=mid}
`findAllById(List.of(1L, 999L))` trả một phần tử, không ném gì: client nhận 200 và mất quyền mà không biết. So số lượng, trả 404 (hoặc 400) chỉ rõ id thiếu. Nhận `Set<Long>`, không `List<Long>`: `[1, 1]` làm phép so báo thiếu sai.
:::

::::deep[Set hay List cho @ManyToMany, và xoá từ phía nào]
- PUT gửi trọn resource: field thiếu nghĩa là đặt về rỗng; DTO của nó giống DTO tạo mới. Record toàn field nullable cho `address == null` ở cả hai trường hợp PATCH. Đổi mật khẩu không phải "password khác null thì hash lại" trong PUT user.
- **Dùng `Set`** cho collection `@ManyToMany`. Với `List` (Hibernate gọi là bag), xoá một phần tử khiến Hibernate xoá **cả** dòng của owner trong bảng nối rồi insert lại phần còn lại. `Set` chỉ xoá đúng dòng cần xoá.
- **Không đặt `CascadeType.REMOVE`** trên `@ManyToMany`: xoá một role sẽ xoá luôn permission dùng chung với role khác.
- **Xoá từ phía owner** (phía có `@JoinTable`): Hibernate tự xoá dòng trong bảng nối trước. Hay gặp câu "xoá role thì JPA tự clear bảng nối (cascade)": chỉ đúng nếu `Role` là owner của `permission_role`. Nếu xoá phía inverse (ví dụ `Role` trong quan hệ `User.roles` sở hữu `user_role`), database báo vi phạm khoá ngoại; phải gỡ role khỏi các user trước hoặc chặn xoá role đang dùng.
- Lab có test `@DataJpaTest` cho việc thay permission: sau `flush()` + `clear()` để buộc chạy SQL thật, role chỉ còn permission mới, còn bảng `permissions` vẫn đủ 2 dòng.
::::

## 6. Validation vượt mức cơ bản

**Ý chính:** quy tắc riêng viết constraint; quy tắc nhiều field đặt ở mức class; trùng email thuộc về service và `UNIQUE`.

```java
@Override
protected ResponseEntity<Object> handleMethodArgumentNotValid(MethodArgumentNotValidException ex,
        HttpHeaders headers, HttpStatusCode status, WebRequest request) {
    List<Map<String, String>> errors = ex.getBindingResult().getFieldErrors().stream()
            .map(fe -> Map.of("field", fe.getField(), "message", String.valueOf(fe.getDefaultMessage())))
            .toList();
    ProblemDetail pd = problem(HttpStatus.BAD_REQUEST, "validation-failed", "Request body is invalid");
    pd.setProperty("errors", errors);
    return ResponseEntity.badRequest().body(pd);
}
```

**Custom constraint** = annotation + `ConstraintValidator`. `@StrongPassword` đã chạy với Hibernate Validator 9 của Spring Boot 4:

```java
@Target({ElementType.FIELD, ElementType.RECORD_COMPONENT, ElementType.PARAMETER})
@Retention(RetentionPolicy.RUNTIME)
@Constraint(validatedBy = StrongPasswordValidator.class)
public @interface StrongPassword {
    String message() default "must have 8-72 bytes, a letter and a digit";
    Class<?>[] groups() default {};
    Class<? extends Payload>[] payload() default {};
}

public class StrongPasswordValidator implements ConstraintValidator<StrongPassword, String> {
    @Override public boolean isValid(String v, ConstraintValidatorContext ctx) {
        if (v == null) return true;                                  // null là việc của @NotBlank
        int bytes = v.getBytes(StandardCharsets.UTF_8).length;       // BCrypt đọc tối đa 72 BYTE
        return bytes >= 8 && bytes <= 72
            && v.chars().anyMatch(Character::isLetter)
            && v.chars().anyMatch(Character::isDigit);
    }
}
```

Validator trả `true` cho `null` để mỗi annotation lo một quy tắc; đừng gọi database trong validator.

:::pitfall[@Size(max = 72) đếm ký tự, BCrypt đếm byte]{level=senior}
BCrypt chỉ dùng 72 **byte** đầu; `@Size(max = 72)` đếm **ký tự** UTF-16. 26 ký tự "ừ…1" (76 byte) qua `@Size` nhưng vượt BCrypt: hai mật khẩu khác đuôi khớp cùng hash. `@StrongPassword` (đếm byte) từ chối chuỗi đó; hoặc đổi sang Argon2 ([lưu mật khẩu](/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan)).
:::

**Chuẩn hoá trước, kiểm trùng sau, `UNIQUE` là chốt:**

```java
String email = req.email().trim().toLowerCase(Locale.ROOT);
if (users.existsByEmailIgnoreCase(email)) throw new DuplicateResourceException("User", "email", email);
// UNIQUE vẫn là chốt thật: hai request đồng thời có thể cùng qua câu kiểm trên
User saved = users.save(new User(req.name().trim(), email, passwordEncoder.encode(req.password()), req.gender()));
```

Hai request song song có thể cùng qua `exists`; `UNIQUE` chặn bản ghi thứ hai, bắt `DataIntegrityViolationException` trả 409.

::::deep[Test validation, groups, validate ở service]
- Phần cơ bản (`@Valid`, `MethodArgumentNotValidException`, trả mọi lỗi một lần) ở [bài xử lý lỗi](/posts/xu-ly-loi-spring-boot). Test `@WebMvcTest` gửi `{"name":" ","email":"not-an-email","password":"123"}` và khẳng định đủ ba field trong `errors`, kèm `verify(userService, never()).create(any())`: request sai không chạm service.
- Spring tạo validator qua bean factory, nên inject được bean khác vào nó.
- Tiếng Việt có dấu chiếm 2–3 byte một ký tự. Lab dùng `@Size(max = 72)` nên còn hở với mật khẩu không phải ASCII.
- **Create và Update khác quy tắc**: validation groups (`@NotBlank(groups = OnCreate.class)` rồi `@Validated(OnCreate.class)` ở controller, vì `@Valid` không nhận group) hoặc **hai record riêng** `CreateUserRequest` và `UpdateUserRequest`. Hai record dễ đọc, ít bẫy hơn; groups chỉ đáng khi hai DTO gần như trùng hẳn.
- **Validate ở service**: `@Validated` trên class service và `@Valid`/constraint trên tham số thì Spring kiểm cả khi gọi từ job hay consumer Kafka. Vi phạm ném `ConstraintViolationException`; map nó trong advice, nếu không catch-all trả 500.
- Câu `exists` chỉ cho thông báo lỗi đẹp. Chuẩn hoá trước khi lưu vì `UNIQUE` so từng byte: PostgreSQL coi `an@x.dev` và `AN@x.dev` là hai giá trị khác nhau.
::::

::::deep[Constraint mức class: @PasswordsMatch, kết quả chạy thử]
Quy tắc giữa hai field đặt lên cả record, rồi gắn lỗi vào field cụ thể để frontend hiện đúng ô:

```java
@PasswordsMatch
public record RegisterRequest(@NotBlank @Email String email,
                              @NotBlank @StrongPassword String password,
                              String confirmPassword) {}

public class PasswordsMatchValidator implements ConstraintValidator<PasswordsMatch, RegisterRequest> {
    @Override public boolean isValid(RegisterRequest r, ConstraintValidatorContext ctx) {
        if (r == null || r.password() == null) return true;
        if (r.password().equals(r.confirmPassword())) return true;
        ctx.disableDefaultConstraintViolation();               // gắn lỗi vào field, không vào object
        ctx.buildConstraintViolationWithTemplate(ctx.getDefaultConstraintMessageTemplate())
           .addPropertyNode("confirmPassword").addConstraintViolation();
        return false;
    }
}
```

Kết quả chạy (JDK 21, `spring-boot-starter-validation` 4.0.3):

| Input | Lỗi |
| --- | --- |
| hợp lệ | không có |
| `password` = "password" | `password`: must have 8-72 bytes, a letter and a digit |
| hai mật khẩu khác nhau | `confirmPassword`: passwords do not match |
| email sai, mật khẩu 76 byte | ba lỗi: `confirmPassword`, `email`, `password` |
| password null | chỉ `password: must not be blank` |

Lưu ý: khi `@NotBlank` đã báo lỗi, `@StrongPassword` vẫn chạy (trả `true` cho null). Muốn dừng ở lỗi đầu tiên thì dùng `@GroupSequence`, nhưng đa số API trả tất cả lỗi một lần là đủ.
::::

## 7. Swagger/OpenAPI và phân trang

**Ý chính:** springdoc sinh tài liệu từ controller và DTO, nhưng đừng mở công khai ở production; phân trang trả `meta`.

| Việc | Cách làm |
| --- | --- |
| springdoc | `springdoc-openapi-starter-webmvc-ui` (dòng 3.x cho Spring Boot 4); UI `/swagger-ui/index.html`, JSON `/v3/api-docs` |
| Production | `springdoc.api-docs.enabled=false`, `springdoc.swagger-ui.enabled=false` trong profile prod, hoặc đặt sau xác thực |
| Phân trang | Nhận `Pageable`, trả `ApiResponse.page(items, new PageMeta(page, size, total, pages))` |
| Trang từ 1 | `spring.data.web.pageable.one-indexed-parameters=true`, không tự `page - 1` |

::::deep[Security cho Swagger, Page<T> và giới hạn size]
- Với Spring Security, cho phép `/v3/api-docs/**`, `/swagger-ui/**`, `/swagger-ui.html`; khai báo `@SecurityScheme` kiểu bearer để nút "Authorize" gửi JWT. Tài liệu API mở là bản đồ cho người tấn công.
- Sort whitelist, cursor pagination ở [REST API nâng cao](/posts/thiet-ke-rest-api-nang-cao).

:::til[Đánh số trang từ 1 không cần tự cộng trừ]{level=mid}
Một cách hay gặp là tự đổi `page - 1` khi gọi repository và `+ 1` khi trả về. Với `one-indexed-parameters`, `?page=1` là trang đầu. Đi kèm `spring.data.web.pageable.max-page-size` (mặc định 2000) để chặn `?size=1000000`.

Đừng trả thẳng `Page<T>` ra JSON: cấu trúc `PageImpl` không phải hợp đồng ổn định, Spring Data 3.3+ còn in cảnh báo. Dựng DTO trang của mình, hoặc bật `@EnableSpringDataWebSupport(pageSerializationMode = VIA_DTO)`.
:::
::::

## Bài tập

### Bài 1: Refactor User API cho đúng HTTP và an toàn

Đề: API user đang trả entity, luôn 200, chưa validate. Hãy (1) trả 201 + `Location` khi tạo, 204 khi xoá, (2) dùng request/response DTO, không lộ password, (3) validate đầu vào và trả mọi lỗi một lần, (4) email trùng trả 409, (5) viết `@WebMvcTest` chứng minh các điều trên.

::::deep[Lời giải Bài 1: test slice khẳng định hợp đồng]
Controller, DTO, advice là các đoạn code ở mục 1, 3 và 6. Phần đáng xem là test, vì nó là bằng chứng hợp đồng HTTP:

```java
@WebMvcTest(UserController.class)
class UserControllerWebMvcTest {
    @Autowired MockMvc mvc;
    @MockitoBean UserService userService;

    @Test @WithMockUser
    void createReturns201WithLocationAndNoPassword() throws Exception {
        when(userService.create(any())).thenReturn(new UserResponse(42L, "An", "an@example.dev",
                User.Gender.FEMALE, List.of(), Instant.parse("2026-01-01T00:00:00Z")));
        mvc.perform(post("/api/v1/users").with(csrf()).contentType(APPLICATION_JSON).content(VALID))
           .andExpect(status().isCreated())
           .andExpect(header().string("Location", endsWith("/api/v1/users/42")))
           .andExpect(jsonPath("$.data.password").doesNotExist())
           .andExpect(jsonPath("$.meta").doesNotExist());
    }

    @Test @WithMockUser
    void duplicateMapsTo409() throws Exception {
        when(userService.create(any())).thenThrow(new DuplicateResourceException("User", "email", "an@example.dev"));
        mvc.perform(post("/api/v1/users").with(csrf()).contentType(APPLICATION_JSON).content(VALID))
           .andExpect(status().isConflict())
           .andExpect(jsonPath("$.type").value(endsWith("duplicate-resource")));
    }
}
```

Bốn test của class này (thêm test validation ở mục 6 và test JSON hỏng trả 400 chứ không phải 500) đều pass trên Spring Boot 4.0.3. `with(csrf())` cần vì slice dùng security chain mặc định, còn chain thật tắt CSRF cho `/api/**`.

Senior sẽ cải thiện thêm: test cho `UpdateUserRequest` riêng, `@DataJpaTest` cho ràng buộc `UNIQUE` (bắt `DataIntegrityViolationException` → 409), và một test hợp đồng sinh từ OpenAPI để frontend biết khi API đổi.
::::


## Ghi nhớ

- [ ] 200, 201 + `Location`, 204; lỗi ném exception cho advice.
- [ ] Lỗi là ProblemDetail; không lặp `statusCode` trong body.
- [ ] Không trả entity: lộ dữ liệu, lazy loading, đệ quy, khoá schema.
- [ ] PATCH phân biệt "gửi null" với "không gửi".
- [ ] `findAllById` phải so số lượng; `UNIQUE` mới là chốt chống trùng.
- [ ] Custom constraint trả `true` cho `null`; quy tắc nhiều field đặt mức class.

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
