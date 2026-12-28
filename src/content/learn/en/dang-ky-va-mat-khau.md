---
title: Sign-up and passwords
goal: Let people create an account without your database holding anybody's password.
minutes: 35
---

To give each person their own ledger you need accounts, and a table of accounts has a column for the password. Suppose a backup of the database is one day left where anyone can download it. Lan uses one password everywhere, so whoever finds that file can open Lan's email as well.

You can hardly promise that the table will never leak. You can make that column useless to the person who finds it.

## What to put in the password column

Some calculations run only one way. Getting from the password to the result is quick; from the result back to the password, all anyone can do is guess and try. The result is called a hash. We store the hash, and at login we hash the password that was just typed and compare.

Hashing is different from encryption. Encrypted data can be opened again with a key; nobody can open a hash, not even you. A website that can send you your old password is a website that stores it.

A well-known hash is SHA-256. Try it on Lan and Minh, who happen to have picked the same password:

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

The first two lines are identical. A thief only has to work out the hashes of common passwords once, then look for them across the whole table. In the last two lines a random string, different for each person, was mixed in. It is called a salt, and it makes the prepared list worthless.

SHA-256 has another drawback for this job: it was built to be fast, which makes guessing fast too. BCrypt is slow on purpose, and takes care of the salt by itself. This is a real value:

```text
{bcrypt}$2a$10$nc34ra.V6gvAOFX/J.wLkOccvcZ4GfhxDeqZN1PruX2lAKLYi.I5S
```

`{bcrypt}` names the algorithm, so old hashes can still be checked after you switch to another. `$2a$` is the version. `10` is how slow it is: 2^10 = 1,024 rounds, and adding 1 doubles that. The next 22 characters are the salt and the last 31 are the hash.

None of this saves a password as guessable as `12345678`, and it does not hide the password on its way to the server. The latter is the job of HTTPS.

## The table and the library

Add to `pom.xml`:

```xml file="pom.xml"
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-security</artifactId>
</dependency>
```

Create `V3__create_app_user.sql`:

```sql file="src/main/resources/db/migration/V3__create_app_user.sql"
create table app_user (
    id            bigint generated always as identity primary key,
    email         varchar(254) not null unique,
    password_hash varchar(255) not null
);
```

If you restart the app now, every request in `requests.http` gets a 401, because Spring Security locks everything by default. Create `SecurityConfig` in a new package `auth` to open it for the time being:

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

The first method is the set of access rules; the next lesson locks it and explains the `csrf` line. The second is the hashing machine, which uses BCrypt by default.

## Taking a registration

In `auth`, write `AppUser` the way you wrote `Category`, with three fields `id`, `email`, `passwordHash`, a getter for each, and the constructor `AppUser(String email, String passwordHash)`. Then the repository:

```java file="src/main/java/com/example/expenses/auth/AppUserRepository.java"
package com.example.expenses.auth;

// ...

public interface AppUserRepository extends JpaRepository<AppUser, Long> {

    boolean existsByEmail(String email);

    Optional<AppUser> findByEmail(String email);
}
```

What comes in and what goes out:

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

A record prints all of its fields, so one `log.info("{}", request)` puts the password in the log file. The `toString` above prevents that. `@Email` only checks that the text looks like an email address; it cannot tell whether that mailbox exists.

`AuthService` is marked with `@Service`, its constructor takes `AppUserRepository users` and `PasswordEncoder passwordEncoder`, and `log` is declared as in `CategoryService`:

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

`Locale.ROOT` keeps the lower-casing independent of the language of the machine. Two requests with the same email arriving together may both get past `existsByEmail`; the `unique` constraint in the table then stops the second one.

Last comes `AuthController`, with `@RestController`, `@RequestMapping("/api/auth")` and an `AuthService` from the constructor:

```java file="src/main/java/com/example/expenses/auth/AuthController.java"
@PostMapping("/register")
@ResponseStatus(HttpStatus.CREATED)
public UserResponse register(@Valid @RequestBody RegisterRequest request) {
    return authService.register(request);
}
```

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
