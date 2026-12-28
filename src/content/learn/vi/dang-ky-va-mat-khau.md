---
title: Đăng ký và mật khẩu
goal: Cho người dùng tạo tài khoản mà database không giữ mật khẩu của ai.
minutes: 35
---

Muốn mỗi người có cuốn sổ riêng thì phải có tài khoản, và bảng tài khoản có một cột mật khẩu. Giả sử một ngày bản sao lưu database bị để quên ở chỗ ai cũng tải được. Lan dùng một mật khẩu cho mọi nơi, nên kẻ nhặt được file đó mở được cả email của Lan.

Bạn khó hứa rằng bảng không bao giờ lộ. Nhưng có thể làm cho cột đó vô dụng với người nhặt được.

## Cất gì vào cột mật khẩu

Có những phép tính chỉ đi được một chiều. Từ mật khẩu tính ra kết quả thì nhanh, còn từ kết quả muốn tìm lại mật khẩu thì chỉ có cách đoán rồi thử. Kết quả đó gọi là hash. Ta lưu hash, và lúc đăng nhập thì tính hash của mật khẩu vừa gõ rồi so.

Hash không giống mã hoá. Mã hoá thì có khoá để giải ra, hash thì không ai giải được, kể cả bạn. Trang nào gửi lại được mật khẩu cũ cho bạn là trang đó đang lưu mật khẩu.

Phép hash quen thuộc là SHA-256. Thử với Lan và Minh, hai người tình cờ chọn cùng mật khẩu:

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

Hai dòng đầu giống hệt nhau. Kẻ trộm chỉ cần tính sẵn hash của các mật khẩu phổ biến rồi dò trên cả bảng. Hai dòng sau có trộn thêm một chuỗi ngẫu nhiên riêng cho mỗi người, gọi là salt, nên danh sách tính sẵn hết tác dụng.

SHA-256 còn một điểm dở cho việc này: nó được làm ra để chạy nhanh, nên đoán cũng nhanh. BCrypt thì cố ý chậm, và tự lo luôn phần salt. Một giá trị thật:

```text
{bcrypt}$2a$10$nc34ra.V6gvAOFX/J.wLkOccvcZ4GfhxDeqZN1PruX2lAKLYi.I5S
```

`{bcrypt}` là tên thuật toán, nhờ đó sau này đổi thuật toán thì hash cũ vẫn kiểm tra được. `$2a$` là phiên bản. `10` là độ chậm, tức 2^10 = 1.024 vòng, thêm 1 là chậm gấp đôi. Sau đó 22 ký tự là salt, 31 ký tự cuối là hash.

Cách này không cứu được mật khẩu dễ đoán như `12345678`, và không che mật khẩu trên đường tới server. Việc sau là của HTTPS.

## Bảng và thư viện

Thêm vào `pom.xml`:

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

Chạy lại app lúc này thì mọi request trong `requests.http` nhận 401, vì Spring Security khoá hết theo mặc định. Tạo `SecurityConfig` trong package `auth` mới để mở tạm:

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

Hàm đầu là luật ra vào, bài sau sẽ khoá lại và giải thích dòng `csrf`. Hàm sau là bộ tính hash, mặc định dùng BCrypt.

## Nhận đăng ký

Trong `auth`, viết `AppUser` giống `Category`, với ba trường `id`, `email`, `passwordHash`, các hàm đọc, và constructor `AppUser(String email, String passwordHash)`. Rồi tới repository:

```java file="src/main/java/com/example/expenses/auth/AppUserRepository.java"
package com.example.expenses.auth;

// ...

public interface AppUserRepository extends JpaRepository<AppUser, Long> {

    boolean existsByEmail(String email);

    Optional<AppUser> findByEmail(String email);
}
```

Dữ liệu vào và ra:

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

Record tự in mọi trường, nên một dòng `log.info("{}", request)` là mật khẩu nằm trong file log. `toString` viết lại ở trên để chặn chuyện đó. `@Email` chỉ xem chuỗi có dạng email không, nó không biết hộp thư đó có thật.

`AuthService` có nhãn `@Service`, constructor nhận `AppUserRepository users` và `PasswordEncoder passwordEncoder`, `log` khai báo như ở `CategoryService`:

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

`Locale.ROOT` là đổi sang chữ thường theo cách chung, không theo ngôn ngữ của máy. Hai request cùng email tới cùng lúc đều có thể qua được `existsByEmail`, lúc đó ràng buộc `unique` trong bảng chặn người đến sau.

Cuối cùng là `AuthController`, có `@RestController`, `@RequestMapping("/api/auth")` và nhận `AuthService` qua constructor:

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
