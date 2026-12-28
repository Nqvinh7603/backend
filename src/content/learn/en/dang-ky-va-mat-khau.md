---
title: Sign-up and passwords
goal: Let people create an account without your database holding anybody's password.
minutes: 35
---

To give each person their own expenses you have to know who is who, so you need accounts. But a table of accounts can leak, for example through a forgotten backup. Many people use one password everywhere, so a password lost by your tracker opens their email as well.

## In plain words

Do not store the password. Store its **hash**: the result of a calculation that only runs one way. You can get from the password to the hash, but from the hash the only way back is to guess and try.

It is like a fingerprint: comparing two prints tells you whether they belong to the same person, but you cannot rebuild the person from a print.

At login, the server hashes the password that was just typed and compares it with the stored hash.

## Try it

**1. The library.** Add to `pom.xml`:

```xml file="pom.xml"
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-security</artifactId>
</dependency>
```

Add only this, restart, and every request in `requests.http` gets a 401. Spring Security locks everything by default.

**2. The table.** Create `V3__create_app_user.sql`:

```sql file="src/main/resources/db/migration/V3__create_app_user.sql"
create table app_user (
    id            bigint generated always as identity primary key,
    email         varchar(254) not null unique,
    password_hash varchar(255) not null
);
```

**3. The entity and repository**, in a new package `auth`. Write `AppUser` the way you wrote `Category`, with three fields `id`, `email`, `passwordHash`, a getter for each, and the constructor `AppUser(String email, String passwordHash)`:

```java file="src/main/java/com/example/expenses/auth/AppUserRepository.java"
package com.example.expenses.auth;

// ...

public interface AppUserRepository extends JpaRepository<AppUser, Long> {

    boolean existsByEmail(String email);

    Optional<AppUser> findByEmail(String email);
}
```

**4. What comes in and what goes out:**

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

`@Email` is checked together with the other rules: the text must look like an email address. It cannot tell whether that mailbox exists.

**5. The configuration**, `SecurityConfig`:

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

Spring runs these two `@Bean` methods at startup and keeps what they return. The first is the set of access rules, wide open for now. The next lesson locks it and explains the `csrf` line. The second is the hashing machine, which uses the **BCrypt** algorithm by default.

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

Mark the class with `@Service`. The constructor takes `AppUserRepository users` and `PasswordEncoder passwordEncoder`. Declare `log` as in `CategoryService`. `Locale.ROOT` keeps the lower-casing independent of the language of the machine.

**7. `AuthController`**, with `@RestController`, `@RequestMapping("/api/auth")` and an `AuthService` from the constructor:

```java file="src/main/java/com/example/expenses/auth/AuthController.java"
@PostMapping("/register")
@ResponseStatus(HttpStatus.CREATED)
public UserResponse register(@Valid @RequestBody RegisterRequest request) {
    return authService.register(request);
}
```

## Inside the machine

Why not an ordinary hash such as SHA-256? Look at two people who picked the same password:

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
        System.out.println("Lan with a salt:  " + sha256("x7Qa" + "matkhau123"));
        System.out.println("Minh with a salt: " + sha256("p2Zk" + "matkhau123"));
    }
}
```

```output
Lan:  fc8d5c17ee6bd893
Minh: fc8d5c17ee6bd893
Lan with a salt:  25882238b631a01e
Minh with a salt: 13c048256bcac499
```

The first two lines are identical. A thief only has to work out the hashes of common passwords once, then look for them across the whole table. Mix in a random string that is different for each person, called a **salt**, and the prepared list is worthless.

One problem remains: SHA-256 was built to be fast, which makes guessing fast too. BCrypt is slow on purpose. This is a real value from `password_hash`:

```text
{bcrypt}$2a$10$nc34ra.V6gvAOFX/J.wLkOccvcZ4GfhxDeqZN1PruX2lAKLYi.I5S
```

| Part | Meaning |
| --- | --- |
| `{bcrypt}` | Which algorithm. Thanks to it, old hashes can still be checked after you switch algorithms |
| `$2a$` | The BCrypt version |
| `10$` | How slow: 2^10 = 1,024 rounds. Adding 1 makes it twice as slow |
| Next 22 characters | The salt |
| Last 31 characters | The hash |

A salt is not a secret, so it sits right there. At login, `matches` reads the salt and the cost, repeats the calculation with the password just typed, and compares the last 31 characters.

A hash protects passwords when **the table leaks**. It does not save a password as guessable as `12345678`, and it does not hide the password on its way to the server. That is the job of HTTPS.

## Common mistakes

**Calling a hash "encryption".** Encrypted data can be opened again with a key. Nobody can open a hash, not even you. A website that can send you your old password is a website that stores it.

**Logging the whole request.** A record prints all of its fields, so `log.info("{}", request)` writes the password into the log file. That is what the `toString` in step 4 is for.

**Believing `existsByEmail` is enough.** Two requests with the same email arriving together both see "not there yet". The `unique` constraint in the table is what stops the second one.

## Your turn

1. Add to `requests.http`:

```http file="requests.http"
### Register
POST http://localhost:8080/api/auth/register
Content-Type: application/json

{"email": "lan@example.com", "password": "correct horse battery"}
```

2. The first time you get a 201 and `{"id":1,"email":"lan@example.com"}`. There is no hash in it.
3. Change it to `Lan@example.com` and send again: 409.
4. Register `minh@example.com` with the **same password**, then look at the table:

```bash
docker compose exec db psql -U expenses -d expenses -c "select email, password_hash from app_user"
```

You have it right when the two hashes differ even though the passwords are the same. Keep both accounts for the next two lessons.

## Check yourself

::::deep[The salt sits next to the hash, readable by anyone who has the table. What good is it?]
It forces a thief to start guessing again for every person. Without a salt, one calculation works for every account that has the same password.
::::

::::deep[Why is the limit 72 bytes and not 72 characters?]
BCrypt works on at most 72 bytes. An accented Vietnamese letter takes 2 or 3 bytes, so 40 letters can already be too many. Without the check, `encode` throws an exception and the user gets a 500 with no idea why.
::::

::::deep[You call `encode` twice with the same password and compare with `equals`. Are they equal?]
No, each call uses a new salt. You have to use `matches(password just typed, stored hash)`.
::::

## When an interviewer asks

:::interview[How do you store user passwords?]{level=junior}
**I store only a BCrypt hash, with a random salt for each person, and I never write passwords to the log.**

A hash cannot be turned back. The salt gives two equal passwords two different hashes. BCrypt is slow on purpose so that mass guessing takes time, while SHA-256 is far too fast.
:::
