---
title: Đăng ký và mật khẩu
goal: Cho người dùng tạo tài khoản mà database không giữ mật khẩu của ai.
minutes: 35
---

Muốn mỗi người có một cuốn sổ riêng thì cần tài khoản. Nhưng bảng tài khoản có thể bị lộ, ví dụ qua một bản sao lưu để quên. Nhiều người dùng một mật khẩu cho mọi nơi, nên mật khẩu lộ từ sổ của bạn mở được cả email của họ.

## Nói dễ hiểu

Đừng lưu mật khẩu. Hãy lưu **hash** của nó: kết quả của một phép tính chỉ đi được một chiều. Từ hash muốn tìm lại mật khẩu thì không có cách nào ngoài đoán thử.

Giống dấu vân tay: so hai dấu thì biết có phải cùng một người không, nhưng nhìn dấu thì không dựng lại được người đó.

Khi đăng nhập, server tính hash của mật khẩu vừa gõ rồi so với hash đã lưu.

## Viết thử

**1. Thư viện.** Thêm vào `pom.xml`:

```xml file="pom.xml"
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-security</artifactId>
</dependency>
```

Chỉ thêm chừng này rồi chạy lại, mọi request trong `requests.http` đều nhận 401. Spring Security khoá hết theo mặc định.

**2. Bảng.** Tạo `V3__create_app_user.sql`:

```sql file="src/main/resources/db/migration/V3__create_app_user.sql"
create table app_user (
    id            bigint generated always as identity primary key,
    email         varchar(254) not null unique,
    password_hash varchar(255) not null
);
```

**3. Entity và repository** trong package `auth` mới. `AppUser` viết giống `Category`, với ba trường `id`, `email`, `passwordHash`, và constructor `AppUser(String email, String passwordHash)`:

```java file="src/main/java/com/example/expenses/auth/AppUserRepository.java"
package com.example.expenses.auth;

// ...

public interface AppUserRepository extends JpaRepository<AppUser, Long> {

    boolean existsByEmail(String email);

    Optional<AppUser> findByEmail(String email);
}
```

**4. Dữ liệu vào và ra:**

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

`@Email` được kiểm tra cùng lúc với các luật khác: chuỗi phải có dạng email. Nó không biết hộp thư đó có thật không.

**5. Cấu hình** `SecurityConfig`:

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

Spring chạy hai hàm `@Bean` này lúc khởi động và giữ kết quả. Hàm đầu là luật ra vào, đang mở hết. Bài sau sẽ khoá lại và giải thích dòng `csrf`. Hàm sau là máy tính hash, mặc định dùng thuật toán **BCrypt**.

**6. `AuthService`:**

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

Class có nhãn `@Service`. Constructor nhận `AppUserRepository users` và `PasswordEncoder passwordEncoder`. `log` khai báo như ở `CategoryService`. `Locale.ROOT`: đổi sang chữ thường theo cách chung, không theo ngôn ngữ của máy.

**7. `AuthController`**, với `@RestController`, `@RequestMapping("/api/auth")` và `AuthService` nhận qua constructor:

```java file="src/main/java/com/example/expenses/auth/AuthController.java"
@PostMapping("/register")
@ResponseStatus(HttpStatus.CREATED)
public UserResponse register(@Valid @RequestBody RegisterRequest request) {
    return authService.register(request);
}
```

## Bên trong máy

Vì sao không dùng một phép hash thường như SHA-256? Hãy xem hai người cùng chọn một mật khẩu:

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

Hai dòng đầu giống hệt nhau. Kẻ trộm chỉ cần tính sẵn hash của các mật khẩu phổ biến, rồi dò trên cả bảng. Trộn thêm một chuỗi ngẫu nhiên riêng cho mỗi người, gọi là **salt**, thì bảng tính sẵn thành vô dụng.

Còn nữa: SHA-256 được làm ra để chạy nhanh, nên kẻ trộm cũng đoán nhanh. BCrypt cố ý chậm. Đây là một giá trị thật trong `password_hash`:

```text
{bcrypt}$2a$10$nc34ra.V6gvAOFX/J.wLkOccvcZ4GfhxDeqZN1PruX2lAKLYi.I5S
```

| Phần | Nghĩa |
| --- | --- |
| `{bcrypt}` | Thuật toán nào. Sau này đổi thuật toán thì hash cũ vẫn kiểm tra được |
| `$2a$` | Phiên bản của BCrypt |
| `10$` | Độ chậm: lặp 2^10 = 1.024 vòng. Thêm 1 là chậm gấp đôi |
| 22 ký tự tiếp | Salt |
| 31 ký tự cuối | Hash |

Salt không phải bí mật. Khi đăng nhập, `matches` đọc salt và độ chậm ra, tính lại với mật khẩu vừa gõ, rồi so kết quả.

Hash bảo vệ mật khẩu khi **bảng bị lộ**. Nó không cứu được mật khẩu quá dễ đoán như `12345678`, và không che mật khẩu trên đường tới server. Việc đó là của HTTPS.

## Chỗ hay sai

**Gọi hash là "mã hoá".** Mã hoá thì có khoá để giải ra. Hash thì không ai giải ra được, kể cả bạn. Trang nào gửi lại được mật khẩu cũ cho bạn là trang đó đang lưu mật khẩu.

**In cả request ra log.** Record tự in mọi trường, nên `log.info("{}", request)` ghi luôn mật khẩu vào file log. Đó là lý do có `toString` ở bước 4.

**Tin rằng `existsByEmail` là đủ.** Hai request cùng email tới cùng lúc đều thấy "chưa có". Ràng buộc `unique` trong bảng mới là thứ chặn được người đến sau.

## Tự làm

1. Thêm vào `requests.http`:

```http file="requests.http"
### Đăng ký
POST http://localhost:8080/api/auth/register
Content-Type: application/json

{"email": "lan@example.com", "password": "correct horse battery"}
```

2. Gửi lần đầu nhận 201 và `{"id":1,"email":"lan@example.com"}`. Trong đó không có hash.
3. Đổi thành `Lan@example.com` rồi gửi lại: 409.
4. Đăng ký thêm `minh@example.com` với **cùng mật khẩu**, rồi xem bảng:

```bash
docker compose exec db psql -U expenses -d expenses -c "select email, password_hash from app_user"
```

Bạn đã đúng khi hai hash khác nhau dù mật khẩu giống nhau. Giữ hai tài khoản này cho hai bài sau.

## Tự kiểm tra

::::deep[Salt nằm ngay cạnh hash, ai có bảng cũng đọc được. Vậy nó giúp gì?]
Nó bắt kẻ trộm phải đoán lại từ đầu cho từng người. Không có salt, một lần tính dùng được cho cả bảng.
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
