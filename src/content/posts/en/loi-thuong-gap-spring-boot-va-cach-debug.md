---
title: "Common Spring Boot errors and how to debug them: from port conflicts to a 403 that became a 500"
description: "A symptom-first troubleshooting guide: port in use, ClassNotFound and dependency conflicts, reading the APPLICATION FAILED TO START block, LazyInitializationException, 401 vs 403 in a JWT API, @PreAuthorize turned into 500, CORS, JSON recursion, IDENTITY saves failing early, data.sql running before tables exist, and using the debugger."
date: 2026-11-18
area: spring
level: mid
access: pro
kind: practice
series: backend-fundamentals
tags: [spring-boot, troubleshooting, debugging, lazy-initialization, spring-security]
---

:::summary
```mermaid
flowchart TD
  S["Symptom"] --> Q{"Kind of error?"}
  Q -->|"stack trace"| ST["Last Caused by + your own line"]
  Q -->|"won't start"| AF["Read APPLICATION FAILED TO START"]
  Q -->|"401 / 403"| A["WWW-Authenticate header + security log"]
  Q -->|"LazyInitializationException"| LZ["Load everything in the service, return a DTO"]
```

- Read a stack trace from the **last `Caused by`** and the **first line in your own package**.
- The `APPLICATION FAILED TO START` block already states the cause and a hint ("Action:"); read it first.
- `LazyInitializationException`: touching a lazy relation after the transaction closed; load it in the service, return a DTO.
- 401 is "I don't know who you are", 403 is "I know, and no"; `@ExceptionHandler(Exception.class)` can turn a 403 into a 500.
- Stop an app with `kill` (SIGTERM) first; `kill -9` is the last resort.

**Read on if:** you tend to paste a hundred log lines into an AI and wait for a guess.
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
You touched a **lazy** relation after the transaction closed. Fix: load everything inside the service and return a **DTO**; don't turn on open-in-view.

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
- Enabling open-in-view to hide the error, holding a connection all request.
- Returning entities from the API: JSON loops and leaked passwords.
::::

## 1. The problem

The refresh-token test returns 500. The log has 80 lines of stack trace, the first one in `DispatcherServlet`. You change three things at once, the test goes green, but you don't know which change mattered. A week later the bug is back.

## 2. Key idea

Most bug-fixing time goes into **finding the real cause**. Debug like a doctor: ask about symptoms (logs, status codes), narrow down the layer, run tests (a reproducing test, breakpoints), then prescribe.

Read a stack trace in three steps: scroll to the **last `Caused by`** (the layers above are just the framework wrapping it); find the **first line in your own package**; read the whole message, including the bracketed parts (table, constraint, entity id).

### 2.1 Which symptom, which cause?

| Symptom | Common cause | Fix |
| --- | --- | --- |
| "Port 8080 was already in use" | an old instance is still running | `lsof -i :8080`, `kill <PID>`; tests use `server.port=0` |
| "required a bean of type 'Y' that could not be found" | `Y` outside the `@SpringBootApplication` package, missing `@Service` | move it into a subpackage |
| "form a cycle" | A needs B, B needs A | extract a third bean or use an event |
| `NoSuchMethodError`, `ClassNotFoundException` | stale build, two versions of a library | `./mvnw clean`, `dependency:tree`, let the BOM manage versions |
| `LazyInitializationException ... no session` | lazy relation touched after the transaction closed | load it in the service, return a DTO |
| `Infinite recursion` when returning JSON | returning an entity with a bidirectional relation | return a DTO, never an entity |
| 401 | missing token, bad signature, expired | check `WWW-Authenticate`, `exp`, `iss` |
| 403 | authenticated, lacks permission | do the actual authorities have `ROLE_`? |

Turn on `logging.level.org.springframework.security=TRACE` to see which filter rejected the request. Spring Boot 4 renamed some starters (`spring-boot-starter-web` became `spring-boot-starter-webmvc`); mixing Boot 3 and 4 poms often causes `NoSuchMethodError`.

### 2.2 Should you turn on open-in-view?

| Approach | Use when | Don't use when |
| --- | --- | --- |
| `spring.jpa.open-in-view=true` | simple server-rendered pages | REST APIs: holds a connection for the whole request, hidden N+1 |
| `JOIN FETCH`, `@EntityGraph`, DTOs | REST APIs, the default choice | returning a large relation tree: use a dedicated query |

## 3. In Java

```java
// LazyInitializationException: the controller called user.getRoles() after rotate() closed the transaction.
public record Rotated(String email, List<String> roles, String rawToken) {}

@Transactional
public Rotated rotate(String rawToken) {
    User user = current.getUser();
    String next = issueInFamily(user, current.getFamilyId());
    var roles = user.getRoles().stream().map(Role::getName).sorted().toList(); // still in the transaction
    return new Rotated(user.getEmail(), roles, next);                         // return a record, not an entity
}

// @PreAuthorize throws AccessDeniedException inside the controller, so an Exception.class handler swallows it: 403 becomes 500.
@ExceptionHandler(AccessDeniedException.class)
void accessDenied(AccessDeniedException ex) { throw ex; }   // rethrow so Spring Security returns 403
```

`GenerationType.IDENTITY` runs the INSERT immediately on `save()` because the DB generates the id, so a unique violation is thrown at `save()`, not at `flush()`.

::::deep[The debugger and a diagnosis routine]
| Skill | Use when |
| --- | --- |
| Conditional breakpoint | stop only when `id == 42` |
| Exception breakpoint | stop as soon as `LazyInitializationException` is thrown, even if the framework catches it |
| Evaluate expression | try `auth.getAuthorities()` without editing code |
| Remote debug | `-agentlib:jdwp=transport=dt_socket,server=y,suspend=n,address=*:5005`; never open it where real data lives |

Routine: (1) **reproduce** with a test or a `curl` command; (2) **narrow the layer** (401/403 before the controller is the filter chain, 400 is binding, 500 with a JPA stack is the data layer); (3) **one hypothesis, one change**; (4) **break it again**: remove the fix, see the test go red, then you know it's the cause; (5) keep the test as a regression. If it's happening in production right now, limit the damage first (rollback, flip a flag).
::::

## 4. Working with AI

**Delegate to AI:** explaining an unfamiliar error message, writing a reproducing test, reading `dependency:tree`.

**Give the AI exactly three things:** the relevant code, the full error message (including `Caused by`), and what you expected versus what happened.

**Check the fix AI proposes:**

- [ ] It doesn't turn on `open-in-view` or `allow-circular-references` to "make the error go away".
- [ ] It doesn't add `@JsonIgnore` instead of returning a DTO.
- [ ] It doesn't hard-code versions the BOM already manages.
- [ ] There's a test that's red before the fix and green after.

## 5. Exercises

### Exercise 1: Read the incident: a regular user deleting a user gets a 500

You added `@PreAuthorize("hasRole('ADMIN')")` to `DELETE /users/{id}`. A regular user gets **500 "Unexpected error"**, not 403. The project has a `@RestControllerAdvice` with `@ExceptionHandler(Exception.class)`. Diagnose and prove it.

::::deep[Solution to Exercise 1]
- `@PreAuthorize` throws `AccessDeniedException` **inside** the controller (unlike filter-chain errors, which happen before `DispatcherServlet`), so the `Exception` handler catches it and returns 500.
- Fix: add an `AccessDeniedException` handler that rethrows (or returns a 403 `ProblemDetail`).
- Proof: a MockMvc test with a regular user expecting 403. Remove the dedicated handler and the test goes red again (500): that's the cause.
::::

### Exercise 2: Review AI's fix for a 403

The token has `"roles": ["ADMIN"]` and `hasRole('ADMIN')` always gives 403. AI suggests switching everything to `permitAll()` "to test first". What do you do instead?

::::deep[Solution to Exercise 2]
- Reject `permitAll()`: it hides the bug and easily slips into production.
- Turn on `org.springframework.security=TRACE` and look at the actual authorities: the default JWT converter reads the `scope` claim with a `SCOPE_` prefix, so there's never a `ROLE_ADMIN`.
- Fix: configure a `JwtAuthenticationConverter` to read the `roles` claim with a `ROLE_` prefix. Test: a token with `roles: [ADMIN]` reaches the admin endpoint, one without gets 403.
::::

## Summary

- Stack traces: last `Caused by`, then the first line in your package.
- Won't start: read `Description` and `Action` first.
- Lazy errors: load inside the transaction, return DTOs; don't turn on open-in-view.
- 401 is unauthenticated, 403 lacks permission; a catch-all handler can turn 403 into 500.
- Reproduce with a test, one change at a time, break it again to confirm the cause.

Further reading: [Error handling in Spring Boot](/en/posts/xu-ly-loi-spring-boot).

## Useful phrases for interviews

- "I read the stack trace from the last Caused by, then look for the first frame in our own package."
- "The root cause was a lazy proxy touched after the transaction had closed."
- "First I wrote a test that reproduces the bug every time."
- "NoSuchMethodError at runtime usually points to a dependency conflict, so I check the dependency tree."
- "A 401 means we couldn't authenticate the caller; a 403 means we did, but they lack the permission."
- "The catch-all handler swallowed the AccessDeniedException, so method security returned a 500."
- "The browser sends an OPTIONS preflight before the real request, and our security chain was rejecting it."
- "I confirmed the fix by removing it and watching the regression test fail again."
