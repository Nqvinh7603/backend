---
title: Logging in with a JWT
goal: Issue a token at login, and understand what Spring Security does with it on every request.
minutes: 45
---

Lan has just logged in. Lan's next request reaches the server, and the server has no idea who it is from, because HTTP remembers nothing between two requests. If every request carried the password, it would leak easily.

The usual solution is to log in once and receive a token, a string that proves you have logged in. Later requests only send that token.

## Read the three parts of a JWT: header, payload and signature

A JWT (JSON Web Token) is a token in three parts separated by dots: header, payload and signature. The code below reads the first two parts of a real token from the project. They are written in Base64, a way to write bytes as text, so they can be read without any key. In `split("\\.")` the `\\` is there because a `.` on its own means "any character":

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

The first line is the header, where `alg` is the signing algorithm. The second is the payload: `sub` is the user's id, `iat` and `exp` are when the token was issued and when it expires, in seconds since the start of 1970. Anyone holding the token can read this, so put nothing private here.

The third part is the signature, calculated from the first two parts and a secret key that only the server has. If Minh changes `"sub":"1"` to `"2"`, the signature no longer matches, and without the key Minh cannot work out a new one. The signature only guarantees that nobody has changed the content. It does not know who is holding the token, so whoever holds Lan's token is treated as Lan.

## Create a JWT after login

Create a secret key to sign tokens (on Windows, run this in Git Bash, which comes with Git):

```bash
openssl rand -base64 48
```

The key must not live in your code. If it ever gets pushed to Git, change the key, because the old commit keeps it even after you delete it in a later one. Put it into the environment variable `JWT_SECRET`, a value set outside the code. In IntelliJ: **Run > Edit Configurations**, in the **Environment variables** box write `JWT_SECRET=...`. On the command line: `export JWT_SECRET='...'`, or in PowerShell `$env:JWT_SECRET='...'`.

Add the library and the settings:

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

In the package `auth`, a record receives the `app.jwt.*` lines:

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

Add `@ConfigurationPropertiesScan` below `@SpringBootApplication` so that Spring finds this record. Thanks to `@Validated`, the app does not start if you forget to set the key:

```text
Property: app.jwt.secret
Value: "${JWT_SECRET}"
Reason: size must be between 32 and 2147483647
```

`JwtEncoder` signs tokens and `JwtDecoder` checks them, both with that same key:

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

`TokenService` is a `@Service` that takes `JwtEncoder encoder`, `JwtProperties properties` and `Clock clock`:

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

`AuthService` also takes a `TokenService tokens`, `AuthController` gains the path `/login`, and `ApiExceptionHandler` returns 401 for a failed login:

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

## Check the JWT on every request with Spring Security

Replace the old method in `SecurityConfig` to require a token:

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

In `authorizeHttpRequests`, Spring uses the first rule that matches: anybody may register and log in, and every other path needs a valid token. `DispatcherType.ERROR` is when the server itself forwards to its error page; block it and other errors are wrongly reported as 401. `STATELESS` means the server stores no login information between two requests. `oauth2ResourceServer` adds the part that reads the token.

That part is a filter. A filter is an object in front of the controller that receives the request and either lets it continue or answers it itself. This app has 13 filters that run one after another, and the diagram shows the two you need to know:

```mermaid
flowchart TD
    A["Request"] --> B["BearerTokenAuthenticationFilter: reads the header"]
    B -->|"bad token"| X["401"]
    B -->|"good token"| C["Writes to SecurityContextHolder: user 1"]
    B -->|"no token"| D["Writes: anonymous guest"]
    C --> E["AuthorizationFilter: checks the rules"]
    D --> E
    E -->|"not allowed"| X
    E -->|"allowed"| F["Controller"]
```

`SecurityContextHolder` stores the user of the current request, separately for the thread handling it. Once the response is sent this is cleared, because the thread goes on to handle somebody else's request. A request without a token does get past the first filter; `AuthorizationFilter` rejects it.

## Understand why CSRF can be off and why a JWT is hard to revoke

CSRF (Cross-Site Request Forgery) is an attack in which another website makes Lan's browser send a request to your API. The browser sends cookies along by itself, so if login relies on a cookie, the server thinks Lan made the request. The browser does not send a token in the `Authorization` header by itself, and the other website does not have it, so this app can turn CSRF protection off. If you keep the token in a cookie, or use sessions or HTTP Basic (the browser sends those credentials by itself too), turn it on again.

A JWT has one drawback: logging out does not make the token invalid. The server keeps no list of tokens, so a stolen one works until it expires. That is why the lifetime is only one hour. To revoke a token immediately, every request would have to check a list of blocked tokens.

## Your turn

1. Add the `@lan` line at the **top** of `requests.http` and the two requests at the end:

```http file="requests.http"
@lan = paste-token

### Log in
POST http://localhost:8080/api/auth/login
Content-Type: application/json

{"email": "lan@example.com", "password": "correct horse battery"}

### With a token
GET http://localhost:8080/api/expenses
Authorization: Bearer {{lan}}
```

2. Send the second request right away: 401.
3. Log in, copy the `token` to after `@lan = `, and send it again: 200.
4. Change one letter in the **middle** of the token: 401, and the `WWW-Authenticate` header contains `error="invalid_token"`.

Your older requests need the `Authorization` line too. Remove the token from the file before you commit. With `curl`: `curl -i -H "Authorization: Bearer TOKEN" http://localhost:8080/api/expenses`.

## Check yourself

::::deep[The server restarts. Does a token issued before that still work?]
Yes, if the key is the same and the token has not expired. The server only recalculates the signature.
::::

::::deep[Lan is deleted from `app_user`. What happens to Lan's token?]
It still passes the filter until it expires, because the filter does not look in the database.
::::

::::deep[Why do a wrong email and a wrong password give the same message?]
Two different messages would tell a stranger which emails have an account. This app still gives that away at sign-up (the 409) and at login, where an unknown email gets a faster answer because there is no hash to check.
::::

## When an interviewer asks

:::interview[What is a JWT? Is it encrypted?]{level=junior}
**A JWT is signed JSON and usually not encrypted: anyone can read it, but if you change it the signature no longer matches.**

The server checks a token with its key and does not have to look anything up in the database. The price is that an issued token is hard to revoke, so I keep the lifetime short.
:::
