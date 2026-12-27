---
title: Đăng nhập bằng JWT
goal: Phát một token khi đăng nhập, và hiểu Spring Security làm gì với nó ở từng request.
minutes: 45
---

HTTP không nhớ gì: Lan vừa đăng nhập, request tiếp theo lại như của người lạ. Lan cần cách chứng minh mình là ai mà không gửi lại mật khẩu.

## Nói dễ hiểu

**JWT** (JSON Web Token) là một mẩu JSON ghi "người dùng số 1, hết hạn lúc 21 giờ", kèm **chữ ký** của server. Giống tấm vé có dấu của rạp: ai cũng đọc được, nhưng sửa số ghế thì dấu không còn khớp.

Lan gửi token trong header của mỗi request: `Authorization: Bearer <token>`. Ai cầm token này thì được coi là Lan.

## Viết thử

**1. Tạo khoá ký** (Windows: chạy trong Git Bash, đi kèm Git):

```bash
openssl rand -base64 48
```

Đặt chuỗi vừa in vào **biến môi trường** `JWT_SECRET`, một giá trị nằm ngoài code. IntelliJ: **Run > Edit Configurations**, ô **Environment variables**, ghi `JWT_SECRET=...`. Dòng lệnh: `export JWT_SECRET='...'`, PowerShell: `$env:JWT_SECRET='...'`.

**2. Thư viện và cấu hình.**

```xml file="pom.xml"
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-security-oauth2-resource-server</artifactId>
</dependency>
```

```properties file="src/main/resources/application.properties"
# No default on purpose: the app must not start with a secret that everybody can read on GitHub.
app.jwt.secret=${JWT_SECRET}
app.jwt.lifetime=1h
```

**3. Đọc cấu hình**, ở package `auth`:

```java file="src/main/java/com/example/expenses/auth/JwtProperties.java"
package com.example.expenses.auth;

// ...

@Validated
@ConfigurationProperties("app.jwt")
public record JwtProperties(
        @NotNull @Size(min = 32) String secret,
        @NotNull Duration lifetime) {

    SecretKey secretKey() {
        return new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
    }
}
```

`@ConfigurationProperties`: lúc khởi động, Spring Boot đổ các dòng `app.jwt.*` vào record này. `@Validated`: giá trị sai luật thì app không chạy. Thêm `@ConfigurationPropertiesScan` dưới `@SpringBootApplication` để Spring tìm ra record.

**4. Máy ký và máy kiểm tra**, dùng chung một khoá:

```java file="src/main/java/com/example/expenses/auth/JwtConfig.java"
package com.example.expenses.auth;

// ...

@Configuration
public class JwtConfig {

    @Bean
    public JwtEncoder jwtEncoder(JwtProperties properties) {
        return NimbusJwtEncoder.withSecretKey(properties.secretKey()).algorithm(MacAlgorithm.HS256).build();
    }

    @Bean
    public JwtDecoder jwtDecoder(JwtProperties properties) {
        return NimbusJwtDecoder.withSecretKey(properties.secretKey()).macAlgorithm(MacAlgorithm.HS256).build();
    }
}
```

**5. Phát token.** `@Service` tên `TokenService`, nhận `JwtEncoder encoder`, `JwtProperties properties`, `Clock clock`:

```java file="src/main/java/com/example/expenses/auth/TokenService.java"
public TokenResponse createFor(AppUser user) {
    // A JWT stores time in whole seconds, so drop the rest here too.
    Instant now = clock.instant().truncatedTo(ChronoUnit.SECONDS);
    Instant expiresAt = now.plus(properties.lifetime());
    JwtClaimsSet claims = JwtClaimsSet.builder()
            .subject(user.getId().toString())
            .issuedAt(now)
            .expiresAt(expiresAt)
            .build();
    String token = encoder.encode(JwtEncoderParameters.from(claims)).getTokenValue();
    return new TokenResponse(token, expiresAt);
}
```

```java file="src/main/java/com/example/expenses/auth/TokenResponse.java"
package com.example.expenses.auth;

// ...

public record TokenResponse(String token, Instant expiresAt) {
}
```

```java file="src/main/java/com/example/expenses/auth/LoginRequest.java"
package com.example.expenses.auth;

// ...

public record LoginRequest(@NotBlank String email, @NotBlank String password) {

    @Override
    public String toString() {
        return "LoginRequest[email=" + email + "]";
    }
}
```

**6. Đăng nhập.** `AuthService` nhận thêm `TokenService tokens`:

```java file="src/main/java/com/example/expenses/auth/AuthService.java"
public TokenResponse login(LoginRequest request) {
    // One message for both cases, so nobody can use it to find out which emails have an account.
    AppUser user = users.findByEmail(normalize(request.email()))
            .filter(found -> passwordEncoder.matches(request.password(), found.getPasswordHash()))
            .orElseThrow(() -> new BadCredentialsException("Wrong email or password"));
    return tokens.createFor(user);
}
```

`AuthController`, rồi `ApiExceptionHandler`:

```java file="src/main/java/com/example/expenses/auth/AuthController.java"
@PostMapping("/login")
public TokenResponse login(@Valid @RequestBody LoginRequest request) {
    return authService.login(request);
}
```

```java file="src/main/java/com/example/expenses/common/ApiExceptionHandler.java"
@ExceptionHandler
public ProblemDetail handleBadCredentials(BadCredentialsException e) {
    return ProblemDetail.forStatusAndDetail(HttpStatus.UNAUTHORIZED, e.getMessage());
}
```

**7. Khoá cửa.** Thay hàm cũ trong `SecurityConfig`:

```java file="src/main/java/com/example/expenses/auth/SecurityConfig.java"
@Bean
public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
    return http
            // The token travels in a header that a foreign page cannot add, and there is no session cookie.
            .csrf(csrf -> csrf.disable())
            .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(requests -> requests
                    .dispatcherTypeMatchers(DispatcherType.ERROR).permitAll()
                    .requestMatchers(HttpMethod.POST, "/api/auth/register", "/api/auth/login").permitAll()
                    .anyRequest().authenticated())
            .oauth2ResourceServer(server -> server.jwt(Customizer.withDefaults()))
            .build();
}
```

- `STATELESS`: không nhớ ai giữa hai request.
- `authorizeHttpRequests`: luật khớp đầu tiên thắng. `authenticated()` là phải có token hợp lệ.
- `DispatcherType.ERROR`: lượt server tự chuyển sang trang lỗi. Chặn nó thì lỗi khác hiện nhầm thành 401.
- `oauth2ResourceServer`: thêm bộ phận đọc token, dùng `JwtDecoder`.

## Bên trong máy

**Token có ba phần**, cách nhau bằng dấu chấm: header, nội dung, chữ ký. Hai phần đầu là JSON viết bằng **Base64**, một cách ghi byte thành chữ, không cần khoá vẫn đọc được:

```java run
import java.util.Base64;

public class Main {
    public static void main(String[] args) {
        String token = "eyJraWQiOiJNTDJ5MGZxY1piU1M1R0NfdnFfNkFBLURLdnFxVVVKRkc1UWs5U3RHd2djIiwidHlwIjoiSldUIiwiYWxnIjoiSFMyNTYifQ"
                + ".eyJleHAiOjE3OTgzODQ4NzksInN1YiI6IjEiLCJpYXQiOjE3OTgzODEyNzl9"
                + ".hlld_VxlA9uESbig341MDghmB0XSFBBrT52RxJ6RwCY";
        String[] parts = token.split("\\.");
        System.out.println(new String(Base64.getUrlDecoder().decode(parts[0])));
        System.out.println(new String(Base64.getUrlDecoder().decode(parts[1])));
    }
}
```

```output
{"kid":"ML2y0fqcZbSS5GC_vq_6AA-DKvqqUUJFG5Qk9StGwgc","typ":"JWT","alg":"HS256"}
{"exp":1798384879,"sub":"1","iat":1798381279}
```

`sub` là id người dùng, `iat` và `exp` là lúc phát và hết hạn, tính bằng giây từ đầu năm 1970. Đừng ghi gì riêng tư ở đây.

Chữ ký tính từ hai phần đầu **và khoá bí mật**. Đổi `"sub":"1"` thành `"2"` thì phải có khoá mới tính được chữ ký khớp. Chữ ký bảo đảm nội dung do server viết và chưa bị sửa, nhưng không cho biết ai đang cầm token.

**Một request đi qua đâu?** Trước controller có một dãy **filter**: các object lần lượt nhận request, cho đi tiếp hoặc trả lời luôn. App này có 13 cái, quan trọng nhất là:

```mermaid
flowchart TD
    A["Request"] --> B["BearerTokenAuthenticationFilter: đọc header"]
    B -->|"token hỏng"| X["401"]
    B -->|"token tốt"| C["Ghi vào SecurityContextHolder: người số 1"]
    B -->|"không có token"| D["Ghi: khách vô danh"]
    C --> E["AuthorizationFilter: so với luật"]
    D --> E
    E -->|"không được vào"| X
    E -->|"được vào"| F["Controller"]
```

1. `BearerTokenAuthenticationFilter` lấy chữ sau `Bearer `, nhờ `JwtDecoder` kiểm tra chữ ký và hạn.
2. Kết quả nằm trong `SecurityContextHolder`, một ngăn riêng của **luồng (thread) đang chạy request này**. Trả lời xong thì ngăn được dọn, vì luồng sẽ phục vụ người khác.
3. Không có token thì chưa bị chặn ngay. `AuthorizationFilter` mới là nơi từ chối.

**Vì sao tắt CSRF được?** CSRF là khi một trang lạ khiến trình duyệt của Lan gửi request tới API của bạn. Trình duyệt tự gắn **cookie**, nên server tưởng Lan muốn vậy. Token ở header `Authorization` thì trình duyệt không tự gắn, và trang lạ không có nó để gắn. Để token trong cookie, hay dùng session hoặc HTTP Basic, thì trình duyệt lại tự gắn. Khi đó phải bật chống CSRF.

## Chỗ hay sai

**Để khoá trong Git.** Ai có khoá thì tự ký được token cho bất kỳ ai. Xoá ở commit sau không cứu được, vì Git còn giữ bản cũ. Phải đổi khoá, và mọi token cũ hết hiệu lực. Quên đặt khoá thì app không khởi động:

```text
Property: app.jwt.secret
Value: "${JWT_SECRET}"
Reason: size must be between 32 and 2147483647
```

**Tưởng đăng xuất là token chết.** Server không giữ danh sách token, nên token bị lấy cắp vẫn dùng được tới hết hạn. Vì vậy hạn chỉ một giờ. Muốn thu hồi ngay thì mỗi request phải tra danh sách chặn.

## Tự làm

1. Thêm dòng `@lan` vào **đầu** `requests.http`, hai request vào cuối:

```http file="requests.http"
@lan = dán-token-vào-đây

### Đăng nhập
POST http://localhost:8080/api/auth/login
Content-Type: application/json

{"email": "lan@example.com", "password": "correct horse battery"}

### Xem khoản chi, có token
GET http://localhost:8080/api/expenses
Authorization: Bearer {{lan}}
```

2. Gửi request thứ hai ngay: 401.
3. Đăng nhập, chép `token` vào sau `@lan = `, gửi lại: 200.
4. Đổi một chữ ở **giữa** token: 401, header `WWW-Authenticate` có `error="invalid_token"`.

Request cũ cũng cần dòng `Authorization`. Xoá token khỏi file trước khi commit. Bằng `curl`: `curl -i -H "Authorization: Bearer TOKEN" http://localhost:8080/api/expenses`.

## Tự kiểm tra

::::deep[Server khởi động lại. Token phát trước đó còn dùng được không?]
Còn, nếu khoá không đổi và chưa hết hạn. Server chỉ tính lại chữ ký.
::::

::::deep[Lan bị xoá khỏi `app_user`. Token của Lan ra sao?]
Vẫn qua được filter tới lúc hết hạn, vì filter không hỏi database.
::::

::::deep[Vì sao sai email và sai mật khẩu trả cùng một câu?]
Hai câu khác nhau sẽ cho người lạ biết email nào có tài khoản. App này vẫn để lộ điều đó ở chỗ đăng ký (409), và vì trả lời email lạ nhanh hơn.
::::

## Khi phỏng vấn hỏi

:::interview[JWT là gì? Nó có được mã hoá không?]{level=junior}
**JWT là JSON có chữ ký, thường không mã hoá: ai cũng đọc được, nhưng sửa thì chữ ký không khớp.**

Server kiểm tra token bằng khoá, không cần tra database. Đổi lại, token đã phát thì khó thu hồi, nên em để hạn ngắn.
:::
