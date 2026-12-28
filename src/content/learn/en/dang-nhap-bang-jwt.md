---
title: Logging in with a JWT
goal: Issue a token at login, and understand what Spring Security does with it on every request.
minutes: 45
---

HTTP remembers nothing. Lan has just logged in, yet the next request looks like it comes from a stranger. Lan needs something that proves who is calling without sending the password again.

## In plain words

A **JWT** (JSON Web Token) is a small piece of JSON that says "user number 1, expires at 9 pm", together with the server's **signature**. It is like a ticket stamped by the cinema: anyone can read it, but change the seat number and the stamp no longer matches.

Lan sends the token in a header with every request: `Authorization: Bearer <token>`. Whoever holds this token is treated as Lan.

## Try it

**1. Make a signing key** (on Windows, run this in Git Bash, which comes with Git):

```bash
openssl rand -base64 48
```

Put the text it prints into the **environment variable** `JWT_SECRET`, a value that lives outside your code. In IntelliJ: **Run > Edit Configurations**, in the **Environment variables** box write `JWT_SECRET=...`. On the command line: `export JWT_SECRET='...'`, or in PowerShell `$env:JWT_SECRET='...'`.

**2. The library and the settings.**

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

**3. Read the settings**, in the package `auth`:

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

`@ConfigurationProperties`: at startup, Spring Boot pours the `app.jwt.*` lines into this record. `@Validated`: if a value breaks a rule, the app does not start. Add `@ConfigurationPropertiesScan` below `@SpringBootApplication` so that Spring finds the record.

**4. One object that signs and one that checks**, sharing one key:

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

**5. Issue the token.** A `@Service` named `TokenService`, which takes `JwtEncoder encoder`, `JwtProperties properties` and `Clock clock`:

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

**6. Log in.** `AuthService` also takes a `TokenService tokens`:

```java file="src/main/java/com/example/expenses/auth/AuthService.java"
public TokenResponse login(LoginRequest request) {
    // One message for both cases, so nobody can use it to find out which emails have an account.
    AppUser user = users.findByEmail(normalize(request.email()))
            .filter(found -> passwordEncoder.matches(request.password(), found.getPasswordHash()))
            .orElseThrow(() -> new BadCredentialsException("Wrong email or password"));
    return tokens.createFor(user);
}
```

`AuthController`, then `ApiExceptionHandler`:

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

**7. Lock the door.** Replace the old method in `SecurityConfig`:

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

- `STATELESS`: remember nobody between two requests.
- `authorizeHttpRequests`: the first rule that matches wins. `authenticated()` means a valid token is required.
- `DispatcherType.ERROR`: the trip the server itself makes to its error page. Block it and other errors show up as a misleading 401.
- `oauth2ResourceServer`: adds the part that reads the token, using the `JwtDecoder`.

## Inside the machine

**A token has three parts**, separated by dots: header, content, signature. The first two are JSON written in **Base64**, a way to write bytes as text. You can read them without any key. In `split("\\.")` the `\\` is there because a bare `.` would mean "any character":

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

`sub` is the user's id, `iat` and `exp` are when it was issued and when it expires, in seconds since the start of 1970. Put nothing private here.

The signature is calculated from the first two parts **and the secret key**. Change `"sub":"1"` to `"2"` and you need the key to work out a matching signature. So the signature guarantees that the server wrote the content and that nobody has changed it. It does not know who is holding the token.

**Where does a request go?** In front of the controller stands a row of **filters**: objects that receive the request one after another and either let it continue or answer it themselves. Of the 13 filters in this app, these are the ones that decide:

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

1. `BearerTokenAuthenticationFilter` takes the text after `Bearer ` and has the `JwtDecoder` check the signature and the expiry.
2. The result goes into `SecurityContextHolder`, a slot that belongs to **the thread running this request**. Once the answer is sent, the slot is cleared, because the thread goes on to serve somebody else.
3. A request without a token is not stopped straight away. `AuthorizationFilter` is what turns it down.

**Why may CSRF protection be off?** CSRF is when a foreign page makes Lan's browser send a request to your API. The browser attaches **cookies** by itself, so the server thinks Lan wanted it. It does not attach a token in the `Authorization` header by itself, and the foreign page does not have the token to add. Move the token into a cookie, or use sessions or HTTP Basic, and the browser attaches the proof by itself again. Then CSRF protection must be on.

## Common mistakes

**Keeping the key in Git.** Whoever has the key can sign a token for any user. Deleting it in a later commit does not help, because Git still has the old version. You have to change the key, and every old token stops working. If you forget to set the key, the app does not start:

```text
Property: app.jwt.secret
Value: "${JWT_SECRET}"
Reason: size must be between 32 and 2147483647
```

**Thinking that logging out kills the token.** The server keeps no list of tokens, so a stolen token works until it expires. That is why the lifetime is only one hour. To revoke one at once, you would have to check a block list on every request.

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
It still passes the filter until it expires, because the filter does not ask the database.
::::

::::deep[Why do a wrong email and a wrong password give the same message?]
Two different messages would tell a stranger which emails have an account. This app still gives that away at sign-up (the 409), and by answering faster for an unknown email, because it has no hash to check.
::::

## When an interviewer asks

:::interview[What is a JWT? Is it encrypted?]{level=junior}
**A JWT is signed JSON and usually not encrypted: anyone can read it, but if you change it the signature no longer matches.**

The server checks a token with its key and does not have to look anything up in the database. The price is that an issued token is hard to revoke, so I keep the lifetime short.
:::
