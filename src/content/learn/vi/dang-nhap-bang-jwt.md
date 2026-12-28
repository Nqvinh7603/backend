---
title: Đăng nhập bằng JWT
goal: Phát một token khi đăng nhập, và hiểu Spring Security làm gì với nó ở từng request.
minutes: 45
---

Lan vừa đăng nhập xong. Request tiếp theo của Lan tới server, và server không biết đó là ai, vì HTTP không nhớ gì giữa hai request. Gửi kèm mật khẩu ở mọi request thì dễ lộ mật khẩu.

Cách thường dùng là đăng nhập một lần để nhận token, chuỗi chứng minh bạn đã đăng nhập, rồi các request sau chỉ gửi token đó.

## Đọc ba phần của JWT: header, payload và chữ ký

JWT (JSON Web Token) là loại token có ba phần cách nhau bằng dấu chấm: header, payload và chữ ký. Đoạn dưới đây đọc hai phần đầu của một token thật. Chúng viết bằng Base64, một cách ghi byte thành chữ, nên không cần khoá vẫn đọc được. Trong `split("\\.")` phải có `\\`, vì dấu `.` đứng một mình nghĩa là "ký tự nào cũng được":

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

Dòng đầu là header, `alg` là thuật toán ký. Dòng sau là payload: `sub` là id người dùng, `iat` và `exp` là lúc tạo và lúc hết hạn, tính bằng giây từ đầu năm 1970. Ai cầm token cũng đọc được, nên đừng ghi gì riêng tư ở đây.

Phần thứ ba là chữ ký, tính từ hai phần đầu và một khoá bí mật chỉ server có. Minh đổi `"sub":"1"` thành `"2"` thì chữ ký không còn khớp, và không có khoá thì Minh không tính được chữ ký mới. Chữ ký chỉ bảo đảm nội dung chưa bị sửa. Nó không biết ai đang cầm token, nên ai cầm token của Lan thì được coi là Lan.

## Tạo JWT sau khi đăng nhập

Tạo khoá bí mật để ký token (Windows: chạy trong Git Bash, đi kèm Git):

```bash
openssl rand -base64 48
```

Khoá này không được nằm trong code. Lỡ đưa lên Git thì phải đổi khoá, vì commit cũ vẫn giữ nó. Đặt nó vào biến môi trường `JWT_SECRET`, một giá trị nằm ngoài code. IntelliJ: **Run > Edit Configurations**, ô **Environment variables**, ghi `JWT_SECRET=...`. Dòng lệnh: `export JWT_SECRET='...'`, PowerShell: `$env:JWT_SECRET='...'`.

Thêm thư viện và cấu hình:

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

Trong package `auth`, một record nhận các dòng `app.jwt.*`:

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

Thêm `@ConfigurationPropertiesScan` dưới `@SpringBootApplication` để Spring tìm ra record này. Nhờ `@Validated`, quên đặt khoá thì app không khởi động:

```text
Property: app.jwt.secret
Value: "${JWT_SECRET}"
Reason: size must be between 32 and 2147483647
```

`JwtEncoder` ký token, `JwtDecoder` kiểm tra token, cả hai dùng chung khoá đó:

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

`TokenService` là một `@Service` nhận `JwtEncoder encoder`, `JwtProperties properties`, `Clock clock`:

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

`AuthService` nhận thêm `TokenService tokens`, `AuthController` có thêm đường dẫn `/login`, `ApiExceptionHandler` trả 401 khi đăng nhập sai:

```java file="src/main/java/com/example/expenses/auth/AuthService.java"
public TokenResponse login(LoginRequest request) {
    // One message for both cases, so nobody can use it to find out which emails have an account.
    AppUser user = users.findByEmail(normalize(request.email()))
            .filter(found -> passwordEncoder.matches(request.password(), found.getPasswordHash()))
            .orElseThrow(() -> new BadCredentialsException("Wrong email or password"));
    return tokens.createFor(user);
}
```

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

## Kiểm tra JWT ở mỗi request bằng Spring Security

Thay hàm cũ trong `SecurityConfig` để bắt buộc có token:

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

Trong `authorizeHttpRequests`, Spring dùng luật khớp đầu tiên: ai cũng gọi được đăng ký và đăng nhập, còn lại phải có token hợp lệ. `DispatcherType.ERROR` là lúc server tự chuyển sang trang báo lỗi, chặn nó thì lỗi khác bị báo nhầm thành 401. `STATELESS` là server không lưu thông tin đăng nhập giữa hai request. `oauth2ResourceServer` thêm bộ phận đọc token.

Bộ phận đó là một filter, tức object đứng trước controller, nhận request rồi cho đi tiếp hoặc trả lời luôn. App này có 13 filter, hình dưới vẽ hai filter cần biết:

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

`SecurityContextHolder` lưu người dùng của request hiện tại, riêng cho luồng (thread) đang xử lý nó. Trả lời xong thì thông tin này được xoá, vì luồng còn xử lý request khác. Request không có token vẫn qua được filter đầu, `AuthorizationFilter` mới từ chối nó.

## Hiểu vì sao tắt được CSRF và vì sao JWT khó thu hồi

CSRF (Cross-Site Request Forgery) là kiểu tấn công mà trang web lạ khiến trình duyệt của Lan gửi request tới API. Trình duyệt tự gửi kèm cookie, nên nếu đăng nhập bằng cookie thì server tưởng chính Lan gửi. Token trong header `Authorization` thì trình duyệt không tự gửi, trang lạ cũng không có, nên app này tắt được phần chống CSRF. Nếu bạn lưu token trong cookie, hay dùng session hoặc HTTP Basic (trình duyệt cũng tự gửi thông tin đăng nhập), thì phải bật lại.

JWT có một nhược điểm: đăng xuất không làm token mất hiệu lực. Server không lưu danh sách token, nên token bị lấy cắp vẫn dùng được tới lúc hết hạn. Vì vậy hạn chỉ một giờ. Muốn thu hồi ngay thì mỗi request phải tra thêm danh sách token bị chặn.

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
Vẫn qua được filter tới lúc hết hạn, vì filter không tra database.
::::

::::deep[Vì sao sai email và sai mật khẩu trả cùng một câu?]
Hai câu khác nhau sẽ cho người lạ biết email nào có tài khoản. App này vẫn để lộ điều đó khi đăng ký (409), và vì email lạ được trả lời nhanh hơn, do không có hash để so.
::::

## Khi phỏng vấn hỏi

:::interview[JWT là gì? Nó có được mã hoá không?]{level=junior}
**JWT là JSON có chữ ký, thường không mã hoá: ai cũng đọc được, nhưng sửa thì chữ ký không khớp.**

Server kiểm tra token bằng khoá, không cần tra database. Đổi lại, token đã tạo thì khó thu hồi, nên em để hạn ngắn.
:::
