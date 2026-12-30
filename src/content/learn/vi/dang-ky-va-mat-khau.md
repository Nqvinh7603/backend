---
title: Đăng ký và mật khẩu
goal: Cho người dùng tạo tài khoản mà database không giữ mật khẩu của ai.
minutes: 35
---

Một ngày, bản sao lưu database bị để quên ở chỗ ai cũng tải được. Lan dùng một mật khẩu cho mọi nơi, nên người tải được file đó vào được cả email của Lan. Bạn không chắc bảng tài khoản không bao giờ lộ, nhưng có thể làm cho người lấy được nó không đọc được mật khẩu.

## Lưu mật khẩu bằng hash BCrypt có salt

**Chỉ lưu hash của mật khẩu, mỗi người một salt riêng, bằng BCrypt vì nó cố ý chạy chậm.**

Hàm băm (hash function) là phép tính một chiều, kết quả gọi là hash. Lúc đăng nhập, ta tính hash của mật khẩu vừa gõ rồi so.

Hash khác mã hoá: dữ liệu mã hoá giải được bằng khoá, còn từ hash thì ai cũng chỉ có cách đoán rồi thử, kể cả bạn. Thử SHA-256 với Lan và Minh, hai người chọn cùng mật khẩu:

```java run
import java.security.MessageDigest;
import java.util.HexFormat;

public class Main {
    static String sha256(String text) throws Exception {
        byte[] hash = MessageDigest.getInstance("SHA-256").digest(text.getBytes());
        return HexFormat.of().formatHex(hash).substring(0, 16);
    }

    public static void main(String[] args) throws Exception {
        System.out.println("Lan:  " + sha256("matkhau123"));
        System.out.println("Minh: " + sha256("matkhau123"));
        System.out.println("Lan có salt:  " + sha256("x7Qa" + "matkhau123"));
        System.out.println("Minh có salt: " + sha256("p2Zk" + "matkhau123"));
    }
}
```

```output
Lan:  fc8d5c17ee6bd893
Minh: fc8d5c17ee6bd893
Lan có salt:  25882238b631a01e
Minh có salt: 13c048256bcac499
```

- Hai dòng đầu giống nhau, nên kẻ tấn công tính sẵn hash của mật khẩu phổ biến rồi so với cả bảng.
- Hai dòng sau trộn thêm một chuỗi ngẫu nhiên riêng cho mỗi người, gọi là salt, nên danh sách tính sẵn vô dụng.

SHA-256 chạy rất nhanh, nên đoán hàng loạt cũng nhanh. BCrypt dành cho mật khẩu, chạy chậm và tự tạo salt:

```text
{bcrypt}$2a$10$nc34ra.V6gvAOFX/J.wLkOccvcZ4GfhxDeqZN1PruX2lAKLYi.I5S
```

| Phần | Nghĩa |
| --- | --- |
| `{bcrypt}` | Tên thuật toán, để sau này đổi thuật toán vẫn kiểm tra được hash cũ |
| `$2a$` | Phiên bản |
| `10` | 2^10 = 1.024 vòng, thêm 1 là chậm gấp đôi |
| 22 ký tự, rồi 31 ký tự | Salt, rồi hash |

BCrypt không bảo vệ được mật khẩu dễ đoán như `12345678`. Che mật khẩu trên đường tới server là việc của HTTPS, bằng cách mã hoá dữ liệu.

## Tạo bảng app_user và thêm Spring Security

**Spring Security mặc định chặn mọi đường dẫn, nên phải khai báo đường dẫn nào được mở.**

Spring Security là thư viện lo đăng nhập và phân quyền, có sẵn BCrypt:

```xml file="pom.xml"
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-security</artifactId>
</dependency>
```

Tạo `V3__create_app_user.sql`:

```sql file="src/main/resources/db/migration/V3__create_app_user.sql"
create table app_user (
    id            bigint generated always as identity primary key,
    email         varchar(254) not null unique,
    password_hash varchar(255) not null
);
```

Chạy lại app lúc này thì mọi request nhận 401 (chưa đăng nhập). Tạo `SecurityConfig` trong package `auth` mới để mở tạm:

```java file="src/main/java/com/example/expenses/auth/SecurityConfig.java"
package com.example.expenses.auth;

// ...

@Configuration
public class SecurityConfig {

    // Without this method Spring Security locks every path. Everything is open for now; the next lesson locks it.
    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        return http
                .csrf(csrf -> csrf.disable())
                .authorizeHttpRequests(requests -> requests.anyRequest().permitAll())
                .build();
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return PasswordEncoderFactories.createDelegatingPasswordEncoder();
    }
}
```

Bài sau sẽ chặn lại và giải thích dòng `csrf`. `PasswordEncoder` là object tính và kiểm tra hash, mặc định dùng BCrypt.

## Viết API đăng ký tài khoản POST /api/auth/register

**API đăng ký chỉ lưu hash, và không để mật khẩu lọt vào log hay response.**

Trong `auth`, viết `AppUser` giống `Category`: ba trường `id`, `email`, `passwordHash`, các hàm đọc, và constructor `AppUser(String email, String passwordHash)`. Rồi tới repository:

```java file="src/main/java/com/example/expenses/auth/AppUserRepository.java"
package com.example.expenses.auth;

// ...

public interface AppUserRepository extends JpaRepository<AppUser, Long> {

    boolean existsByEmail(String email);

    Optional<AppUser> findByEmail(String email);
}
```

```java file="src/main/java/com/example/expenses/auth/RegisterRequest.java"
package com.example.expenses.auth;

// ...

public record RegisterRequest(
        @NotBlank @Email @Size(max = 254) String email,
        @NotNull @Size(min = 8, max = 72) String password) {

    // The text form of a record lists every field. Without this, one log line would leak the password.
    @Override
    public String toString() {
        return "RegisterRequest[email=" + email + "]";
    }
}
```

```java file="src/main/java/com/example/expenses/auth/UserResponse.java"
package com.example.expenses.auth;

// ...

public record UserResponse(Long id, String email) {
}
```

Record in giá trị của mọi trường, nên `toString` được viết lại để `log.info("{}", request)` không ghi mật khẩu vào log.

`AuthService` có `@Service`, constructor nhận `AppUserRepository users` và `PasswordEncoder passwordEncoder`, `log` khai báo như ở `CategoryService`:

```java file="src/main/java/com/example/expenses/auth/AuthService.java"
// BCrypt works on at most 72 bytes, and one Vietnamese letter can take 3 bytes.
private static final int MAX_PASSWORD_BYTES = 72;

// ...

public UserResponse register(RegisterRequest request) {
    if (request.password().getBytes(StandardCharsets.UTF_8).length > MAX_PASSWORD_BYTES) {
        throw new InvalidFieldException("password", "is too long");
    }
    String email = normalize(request.email());
    if (users.existsByEmail(email)) {
        throw new ConflictException("This email is already registered");
    }
    AppUser user = users.save(new AppUser(email, passwordEncoder.encode(request.password())));
    log.info("Registered user {}", user.getId());
    return new UserResponse(user.getId(), user.getEmail());
}

private String normalize(String email) {
    return email.toLowerCase(Locale.ROOT);
}
```

- `@Email` chỉ xem chuỗi có dạng email, không biết hộp thư có thật.
- `Locale.ROOT` giúp `toLowerCase` không phụ thuộc ngôn ngữ của máy.
- Hai request cùng email tới cùng lúc đều có thể qua `existsByEmail`. Ràng buộc `unique` trong bảng chặn request đến sau.

`AuthController` có `@RestController`, `@RequestMapping("/api/auth")` và nhận `AuthService` qua constructor:

```java file="src/main/java/com/example/expenses/auth/AuthController.java"
@PostMapping("/register")
@ResponseStatus(HttpStatus.CREATED)
public UserResponse register(@Valid @RequestBody RegisterRequest request) {
    return authService.register(request);
}
```

## Tự làm

1. Thêm vào `requests.http`:

```http file="requests.http"
### Đăng ký
POST http://localhost:8080/api/auth/register
Content-Type: application/json

{"email": "lan@example.com", "password": "correct horse battery"}
```

2. Gửi lần đầu nhận 201 và `{"id":1,"email":"lan@example.com"}`. Trong đó không có hash.
3. Đổi thành `Lan@example.com` rồi gửi lại: 409 (email đã đăng ký).
4. Đăng ký thêm `minh@example.com` với **cùng mật khẩu**, rồi xem bảng:

```bash
docker compose exec db psql -U expenses -d expenses -c "select email, password_hash from app_user"
```

Bạn làm đúng nếu hai hash khác nhau dù mật khẩu giống nhau. Giữ hai tài khoản này cho hai bài sau.

## Tự kiểm tra

::::deep[Salt nằm ngay cạnh hash, ai có bảng cũng đọc được. Vậy nó giúp gì?]
Salt buộc kẻ tấn công phải đoán lại từ đầu cho từng người. Không có salt, một hash tính sẵn so được với cả bảng.
::::

::::deep[Vì sao giới hạn 72 byte mà không phải 72 ký tự?]
BCrypt làm việc trên tối đa 72 byte. Chữ tiếng Việt có dấu chiếm 2 hoặc 3 byte, nên 40 chữ có thể đã vượt. Không kiểm tra trước thì `encode` ném exception, và người dùng nhận 500 mà không biết vì sao.
::::

::::deep[Gọi `encode` hai lần với cùng mật khẩu rồi so bằng `equals`. Có bằng nhau không?]
Không, vì mỗi lần có một salt mới. Phải dùng `matches(mật khẩu vừa gõ, hash đã lưu)`.
::::

## Khi phỏng vấn hỏi

:::interview[Bạn lưu mật khẩu người dùng thế nào?]{level=junior}
**Em chỉ lưu hash BCrypt, mỗi người có một salt ngẫu nhiên riêng, và không bao giờ ghi mật khẩu ra log.**

Salt làm hai mật khẩu giống nhau có hai hash khác nhau. BCrypt cố ý chậm để việc đoán hàng loạt tốn thời gian, còn SHA-256 thì quá nhanh.
:::
