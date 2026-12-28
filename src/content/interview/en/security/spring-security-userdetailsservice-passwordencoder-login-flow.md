---
title: "What do UserDetailsService and PasswordEncoder do in a username and password login?"
level: junior
access: pro
order: 420
subtopic: spring-security-oauth
tags: [spring-security, userdetailsservice, passwordencoder]
posts: [spring-security-rest-jwt-resource-server]
related: [password-storage-bcrypt-argon2, spring-security-securityfilterchain-config-request-matchers, session-vs-jwt-authentication]
quiz:
  question: "At login, how does `PasswordEncoder` check the password the user typed?"
  options:
    - "It decrypts the stored hash back to the password and compares strings"
    - "It compares the typed password directly with the password column"
    - "It hands the password to `UserDetailsService`, which compares it"
    - "It hashes the typed password with the stored hash's salt and compares the hashes"
  answer: 3
  why: "A password hash is one-way and cannot be decrypted. `matches(raw, encoded)` hashes the typed password again with the salt held inside the stored hash, then compares the results."
  wrong:
    - "A one-way hash cannot be decrypted; that is exactly why it is used to store passwords."
    - "A direct comparison only works if the DB stores plain passwords, which must never happen."
    - "`UserDetailsService` only loads the user by username; it does not check the password."
---

## Short answer

`UserDetailsService` finds the user by username and `PasswordEncoder` compares the typed password with the stored hash. `DaoAuthenticationProvider` calls one, then the other.

| Part | Job |
|---|---|
| `UserDetailsService` | Find the user by username |
| `PasswordEncoder` | Compare password and hash |
| `DaoAuthenticationProvider` | Calls the two above |

**3 points to say:**

1. `UserDetailsService` only loads the user; it checks no password.
2. Passwords are stored as hashes, never in plain text.
3. You write two beans; Spring does the rest.

## 1. Four steps of a password login in Spring Security

Lan types an email and a password and presses Log in. The server goes through four steps:

1. A filter wraps the two values in a `UsernamePasswordAuthenticationToken`.
2. `DaoAuthenticationProvider` calls `loadUserByUsername` to get the user and the hash.
3. `PasswordEncoder.matches` hashes the typed password with the salt kept inside the stored hash, then compares the two hashes.
4. If they match, the `Authentication` goes into `SecurityContextHolder`, where later code reads who is calling.

Wrong password or unknown email, Spring reports `BadCredentialsException` by default, so someone probing can't tell which emails exist.

## 2. Declaring the `UserDetailsService` and `PasswordEncoder` beans

```java
@Bean
UserDetailsService users(UserRepository repo) {
    return username -> repo.findByEmail(username)
        .map(u -> User.withUsername(u.getEmail())
            .password(u.getPasswordHash())
            .roles(u.getRole())
            .build())
        .orElseThrow(() -> new UsernameNotFoundException(username));
}

@Bean
PasswordEncoder passwordEncoder() {
    return new BCryptPasswordEncoder();
}
```

The first bean only translates your user table into the `UserDetails` Spring understands, which is why no line in it compares a password. `.roles("ADMIN")` adds the prefix and gives `ROLE_ADMIN`. If your role column already holds `ROLE_ADMIN`, use `.authorities(...)`, because `.roles` throws an exception on it.

## Follow-up questions

- **What does `UserDetails` hold?** The username, the hashed password and the list of authorities.
- **What happens at sign-up?** Call `passwordEncoder.encode(raw)` before saving.
- **Trap:** Write `encode(raw).equals(hash)` yourself and even the right password fails, because BCrypt makes a new salt on every `encode`. Call `matches`.
