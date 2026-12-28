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
### Reading a stack trace
The real exception is wrapped in several framework layers. The root cause is the **last `Caused by`**; the line to fix is usually **the first line in your own package**.

```mermaid
flowchart TD
  A["Long stack trace"] --> B["Scroll to the last Caused by"]
  B --> C["Find the first line in your package"]
  C --> D["Read the full message: table, constraint, id"]
```

### Startup failures
The **`APPLICATION FAILED TO START`** block already states the cause and a hint under `Action:`. Read it before anything else.

| Message | Usual cause |
| --- | --- |
| Port already in use | an old run still alive |
| required a bean... not found | class outside scan package, missing annotation |
| beans form a cycle | A needs B, B needs A |
| Failed to configure a DataSource | no `spring.datasource.url` |

### Stale builds and library clashes
`ClassNotFoundException` or `NoSuchMethodError` at run time almost always means a **stale build** or **two versions of a library** on the classpath.

- After renaming a package: `./mvnw clean compile`
- Find clashes: `./mvnw dependency:tree`
- Drop hand-written versions; let the Spring Boot BOM manage them
- Don't mix Boot 3 and Boot 4 starters

### LazyInitializationException
You touched a **lazy** relation after the transaction closed. Fix: load everything inside the service and return a **DTO**; don't lean on open-in-view (Boot has it on by default, turn it off for a REST API).

```java
@Transactional
public Rotated rotate(String raw) {
    User u = current.getUser();
    var roles = u.getRoles().stream()
        .map(r -> r.getName()).toList();
    return new Rotated(u.getEmail(), roles, next);
}
```

### 401, 403 and the debugger
**401**: the server doesn't know who you are (missing, bad or expired token). **403**: it knows, but says no. Enable `org.springframework.security=TRACE` to see which filter refused.

- An `Exception.class` handler turns `@PreAuthorize`'s 403 into 500
- 403 because authorities lack the `ROLE_` prefix
- Conditional and exception breakpoints
- Remote debug on port 5005, never on real environments

### Remember
- Reproduce with a test first, then fix.
- One hypothesis, one change, rerun.
- Stopping an app: `kill` (SIGTERM) first, `kill -9` last.
- IDENTITY makes `save()` run the INSERT immediately.
### Interview points
- "Port 8080 already in use"? → Find the process with `lsof`, stop it with SIGTERM.
- 401 vs 403? → 401 not authenticated, 403 not authorised.
- Fixing LazyInitializationException? → Load inside the transaction, return a DTO.
### Common mistakes
- Reading a stack trace from the top instead of the last `Caused by`.
- Leaving open-in-view on to hide the error, holding a connection all request.
- Returning entities from the API: JSON loops and leaked passwords.
::::

The refresh token test returns 500. The log holds an 80-line stack trace with `DispatcherServlet` at the top. You guess three causes, change all three, the test turns green and you push. A week later the bug is back, and you can't remember which of the three changes ever did anything.

People who fix bugs quickly usually type less than you'd expect. Most of the time they are reading.

## Scroll to the bottom first

Frameworks wrap an exception in several layers, and each layer prints its own part. The one on top is the outermost and says the least. Scroll down to the last `Caused by`; that is the original error. From there, find the first line with your own package in it, which is usually the line to open. Then read the whole message, including what's in square brackets, because that's where the table name, the constraint and the id are.

If you ask an AI to read it, give it the part from the last `Caused by`, the code involved, and one sentence about what you expected. Paste all 80 lines and you get a list of guesses back.

## The app won't start

The `APPLICATION FAILED TO START` block has two parts: `Description` says what happened and `Action` suggests a fix. Many people scroll past it looking for a stack trace. This table collects the startup and build errors you'll meet most often:

| What you see | Usually because | What to do |
| --- | --- | --- |
| `Port 8080 was already in use` | an old run is still alive | `lsof -i :8080`, then `kill <PID>` |
| `required a bean of type 'Y' that could not be found` | `Y` is outside the package of the `@SpringBootApplication` class, or `@Service` is missing | move it into a subpackage |
| `form a cycle` | A needs B, B needs A | move the shared part to a third bean |
| `NoSuchMethodError`, `ClassNotFoundException` | leftovers of an old build, or two versions of a library | `./mvnw clean`, then look at `dependency:tree` |

The last row is common while moving to Boot 4, when the pom still has some Boot 3 starters in it. Remove every hand-written version for libraries that Boot manages. For the cycle, don't turn on `allow-circular-references`; the app will start, and the two classes stay tangled. To stop an app, use a plain `kill` first so it can close its connections, and keep `kill -9` for when nothing else works.

## The session is closed

Back to the refresh token test. The last `Caused by` is a `LazyInitializationException`, and our own line is `user.getRoles()` in the controller. A lazy relation is only loaded when someone touches it, and by the time the controller touches it `rotate()` has returned and the transaction is closed.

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

Load what you need while the transaction is open, then return a record. That also saves you from endless JSON when `User` points to `Role` and `Role` points back.

Search the web and you'll find advice to turn on `spring.jpa.open-in-view`. Spring Boot actually has it on by default, so if you see this error in a controller, someone on your project turned it off, and they were right. With it on, every request holds a database connection until the response has been written, and N+1 queries run in the background where nobody notices.

## 401, 403 and the 500 in between

A 401 means the server doesn't know who you are: the token is missing, badly signed or expired. The `WWW-Authenticate` header usually gives the reason. A 403 means it knows and says no. Set `logging.level.org.springframework.security=TRACE` to see which filter refused and what authorities the user has.

Harder to guess is the ordinary user who calls an admin API and gets a 500. `@PreAuthorize` checks permissions at the moment the controller method is called, so its exception also lands in the `@ExceptionHandler(Exception.class)` you wrote to catch everything. That handler returns 500, and Spring Security never gets the chance to return 403. Add a separate handler that throws it again:

```java
@ExceptionHandler(AccessDeniedException.class)
void accessDenied(AccessDeniedException ex) { throw ex; }   // rethrow so Spring Security returns 403
```

## Take the fix out and watch it fail again

Before fixing anything, write a test or a `curl` command that fails every single time. Change one thing and run it again. Once it's green, take the fix out: if it turns red you know you found the cause, and if it stays green, what you changed had nothing to do with it. Keep the test in the repo.

When you need to look inside a running app, exception breakpoints are well worth using, because they stop where the exception is thrown, even if the framework catches it afterwards. If the bug is happening in production right now, roll back first and look for the cause later.

## Exercises

### Exercise 1: An ordinary user deletes a user and gets a 500

You add `@PreAuthorize("hasRole('ADMIN')")` to `DELETE /users/{id}`. An ordinary user calls it and gets 500 "Unexpected error". The project has a `@RestControllerAdvice` with `@ExceptionHandler(Exception.class)`. Write a test that proves the cause before you fix it.

::::deep[Solution to Exercise 1]
A MockMvc test: log in as an ordinary user, call `DELETE /users/1`, expect 403. It fails, because the response is 500.

Add a handler for `AccessDeniedException` that rethrows it, or return a 403 `ProblemDetail` yourself. The test turns green. Delete the handler and it fails with 500 again, so that was the cause.

Add one more test that sends no token and expects 401. That error comes from a filter before the controller is reached, so `@RestControllerAdvice` can't touch it.
::::

### Exercise 2: Review the AI's fix for a 403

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
