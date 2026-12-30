---
title: "Common Spring Boot errors and how to debug them: from port conflicts to a 403 that became a 500"
description: "The log has 80 lines, you change three things at once, the test turns green and you don't know which change did it. How to read a stack trace from the bottom, look up startup errors quickly, and untangle two cases that often cost an afternoon: LazyInitializationException and the 403 that became a 500."
date: 2026-11-18
area: spring
level: mid
access: pro
kind: practice
series: backend-fundamentals
tags: [spring-boot, troubleshooting, debugging, lazy-initialization, spring-security]
---

:::summary
Read a stack trace from the last `Caused by`, then find the first line in your own package. If the app won't start, read the `APPLICATION FAILED TO START` block first; it often tells you the fix. Once you have found a bug, write a test that reproduces it, change one thing, then take the fix out again to be sure it was the cause.
:::

::::sheet
### Reading a stack trace from the last Caused by
Frameworks wrap exceptions in layers, so the root cause is in the **last `Caused by`**. The first line in your own package is usually the one to fix.

```mermaid
flowchart TD
  A["Long stack trace"] --> B["Scroll to the last Caused by"]
  B --> C["Find the first line in your package"]
  C --> D["Read the full message: table, constraint, id"]
```

### When Spring Boot won't start
The `APPLICATION FAILED TO START` block gives the cause under `Description` and a fix under `Action`. Read it first.

| Message | Usual cause |
| --- | --- |
| Port already in use | the previous run is still alive |
| required a bean... not found | class outside the scanned package, or a missing annotation |
| beans form a cycle | A needs B, B needs A |
| Failed to configure a DataSource | no `spring.datasource.url` |

### NoSuchMethodError and ClassNotFoundException
These usually mean a stale build, or two versions of a library on the classpath.

- After renaming a package, run `./mvnw clean compile`
- Find duplicate libraries with `./mvnw dependency:tree`
- Remove hand-written versions and let the Spring Boot BOM manage them
- Don't mix Boot 3 and Boot 4 starters

### Fixing LazyInitializationException with a DTO
This happens when code reads a **lazy** relation after the transaction closed. Load the data in the service and return a **DTO**. Boot enables open-in-view by default; turn it off for a REST API.

```java
@Transactional
public Rotated rotate(String raw) {
    User u = current.getUser();
    var roles = u.getRoles().stream()
        .map(r -> r.getName()).toList();
    return new Rotated(u.getEmail(), roles, next);
}
```

### 401 versus 403, and the debugger
A 401 means the server doesn't know who you are, because the token is missing, invalid or expired. A 403 means you lack permission. Set `org.springframework.security=TRACE` to see which filter refused.

- A handler for `Exception.class` turns `@PreAuthorize`'s 403 into a 500
- `hasRole` gives 403 when the authority lacks the `ROLE_` prefix
- An exception breakpoint stops where the exception is thrown
- Remote debugging uses port 5005; never open it in production

### Remember
- Reproduce with a test first, then fix.
- Test one hypothesis and change one thing at a time.
- Stop an app with `kill` (SIGTERM) first; use `kill -9` last.
- IDENTITY makes `save()` run the INSERT immediately.
### Interview points
- What if port 8080 is in use? → Find the process with `lsof`, stop it with SIGTERM.
- How do 401 and 403 differ? → 401 means not authenticated, 403 means not permitted.
- How do you fix LazyInitializationException? → Load inside the transaction and return a DTO.
### Common mistakes
- Reading a stack trace from the top instead of the last `Caused by`.
- Turning on open-in-view to hide the error, so requests hold connections too long.
- Returning entities from the API, causing JSON loops and leaked passwords.
::::

The refresh token test returns 500, with an 80-line stack trace that has `DispatcherServlet` at the top. You guess three causes, change all three, the test turns green and you push. A week later the bug is back, and you don't know which of the three changes ever did anything.

## Reading a stack trace from the last Caused by

**The original error is in the last `Caused by`, because each framework layer wraps another exception around it.**

1. Scroll down to the last `Caused by`.
2. From there, find the first line with your own package, usually the line to open.
3. Read the whole message, including the square brackets. The table name, constraint and id are there.

If you ask an AI, give it just that part, the code involved and one sentence about what you expected. Paste all 80 lines and you get guesses.

## Fixing a Spring Boot app that won't start

**Read the `APPLICATION FAILED TO START` block before any stack trace: `Description` says what happened, `Action` suggests a fix.**

| What you see | Usually because | What to do |
| --- | --- | --- |
| `Port 8080 was already in use` | an old run is still alive | `lsof -i :8080`, then `kill <PID>` |
| `required a bean of type 'Y' that could not be found` | `Y` is outside the package of the `@SpringBootApplication` class, or `@Service` is missing | move it into a subpackage |
| `form a cycle` | A needs B, B needs A | move the shared part to a third bean |
| `NoSuchMethodError`, `ClassNotFoundException` | leftovers of an old build, or two versions of a library | `./mvnw clean`, then look at `dependency:tree` |

- The last row is common while moving to Boot 4 with Boot 3 starters still in the pom. Remove hand-written versions for libraries Boot manages.
- Don't turn on `allow-circular-references`: the app starts, but the two classes still depend on each other.
- A plain `kill` lets the app close its connections; `kill -9` is the last resort.

## Fixing LazyInitializationException by returning a DTO

**Load what you need while the transaction is open and return a record. Don't let the controller read lazy relations.**

The error at the start was a `LazyInitializationException` at `user.getRoles()` in the controller. A lazy relation is loaded only when code reads it, and by then `rotate()` had returned and its transaction was closed.

```java
// LazyInitializationException: the controller calls user.getRoles() after rotate() closed its transaction.
public record Rotated(String email, List<String> roles, String rawToken) {}

@Transactional
public Rotated rotate(String rawToken) {
    User user = current.getUser();
    String next = issueInFamily(user, current.getFamilyId());
    var roles = user.getRoles().stream().map(Role::getName).sorted().toList(); // still in the transaction
    return new Rotated(user.getEmail(), roles, next);                         // return a record, not the entity
}
```

- A record also avoids endless JSON when `User` and `Role` point to each other.
- Spring Boot has `spring.jpa.open-in-view` on by default; turn it off. With it, every request holds a connection until the response is written, and N+1 queries run without any error.

## Telling 401 from 403, and a 403 that comes back as 500

**401 means the server doesn't know who you are, 403 means it knows and says no. A 500 may be a 403 caught by a handler.**

| Code | Cause | Where to look |
| --- | --- | --- |
| 401 | Token missing, badly signed or expired | The `WWW-Authenticate` header |
| 403 | No permission | `logging.level.org.springframework.security=TRACE` shows which filter refused |
| 500 when an ordinary user calls an admin API | `@ExceptionHandler(Exception.class)` catches the `@PreAuthorize` exception before Spring Security | Add the rethrowing handler below |

```java
@ExceptionHandler(AccessDeniedException.class)
void accessDenied(AccessDeniedException ex) { throw ex; }   // rethrow so Spring Security returns 403
```

## Writing a test that reproduces the bug before fixing it

**Only when you take the fix out and the test turns red again do you know you found the cause.**

1. Write a test or a `curl` command that fails every time.
2. Change one thing and run it again.
3. Once it's green, take the fix out. Still green means your change had nothing to do with it.
4. Keep the test in the repo.

An exception breakpoint stops where the exception is thrown, even if the framework catches it later. If the bug is in production now, roll back first.

## Exercises

### Exercise 1: An admin API returns 500 instead of 403

You add `@PreAuthorize("hasRole('ADMIN')")` to `DELETE /users/{id}`. An ordinary user calls it and gets 500 "Unexpected error". The project has a `@RestControllerAdvice` with `@ExceptionHandler(Exception.class)`. Write a test that proves the cause before you fix it.

::::deep[Solution to Exercise 1]
A MockMvc test: log in as an ordinary user, call `DELETE /users/1`, expect 403. It fails, because the response is 500.

Add a handler for `AccessDeniedException` that rethrows it, or return a 403 `ProblemDetail` yourself. The test turns green. Delete the handler and it fails with 500 again, so that was the cause.

Add one more test that sends no token and expects 401. That error comes from a filter before the controller is reached, so `@RestControllerAdvice` can't touch it.
::::

### Exercise 2: hasRole('ADMIN') gives 403 although the JWT has roles

The token has `"roles": ["ADMIN"]`, yet `hasRole('ADMIN')` always gives 403. An AI suggests changing those places to `permitAll()` "just to test first". What do you do?

::::deep[Solution to Exercise 2]
Turn it down. `permitAll()` makes the error go away together with the protection, and "just to test" lines have a habit of reaching production.

Turn on TRACE for Spring Security and look at the user's real authorities. The default JWT converter reads the `scope` claim and adds the prefix `SCOPE_`; it doesn't read `roles`, so there is never a `ROLE_ADMIN`.

Configure a `JwtAuthenticationConverter` that reads the `roles` claim with the prefix `ROLE_`. Write two tests: a token with `ADMIN` gets in, a token without it gets 403.
::::

## Useful phrases for interviews

- "I read the stack trace from the last Caused by, then look for the first frame in our own package."
- "The root cause was a lazy proxy touched after the transaction had closed."
- "First I wrote a test that reproduces the bug every time."
- "NoSuchMethodError at runtime usually points to a dependency conflict, so I check the dependency tree."
- "A 401 means we couldn't authenticate the caller; a 403 means we did, but they lack the permission."
- "The catch-all handler swallowed the AccessDeniedException, so method security returned a 500."
- "The browser sends an OPTIONS preflight before the real request, and our security chain was rejecting it."
- "I confirmed the fix by removing it and watching the regression test fail again."
