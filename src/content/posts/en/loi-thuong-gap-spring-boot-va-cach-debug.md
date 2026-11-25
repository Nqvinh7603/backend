---
title: "Common Spring Boot errors and how to debug them: from port conflicts to a 403 that became a 500"
description: "A symptom-first troubleshooting guide: port in use, ClassNotFound and dependency conflicts, reading the APPLICATION FAILED TO START block, LazyInitializationException, 401 vs 403 in a JWT API, @PreAuthorize turned into 500, CORS, JSON recursion, IDENTITY saves failing early, data.sql running before tables exist, and using the debugger."
date: 2026-11-18
area: spring
level: mid
kind: practice
series: backend-fundamentals
tags: [spring-boot, troubleshooting, debugging, lazy-initialization, spring-security]
---

Most of "fixing a bug" is finding the real cause, not changing code. This post groups common Spring Boot errors by symptom, with how to read the logs and fix them; four are real errors hit while running the lab on Spring Boot 4.0.3 and JDK 21. Afterwards you have a diagnosis routine instead of guessing or pasting logs into an AI.

:::summary
- Read a stack trace from the **last `Caused by`** and the **first line in your own package**.
- The `APPLICATION FAILED TO START` block already states the cause and a hint ("Action:"); read it first.
- `LazyInitializationException`: a lazy relation touched after the transaction closed; load what you need in the service, return a DTO.
- 401 means "I don't know who you are", 403 "I know, but no"; check `WWW-Authenticate`, turn on `org.springframework.security=TRACE`.
- Trap #1: `@ExceptionHandler(Exception.class)` swallows `@PreAuthorize`'s `AccessDeniedException`, turning 403 into 500.
- Stop an app with `kill` (SIGTERM) first; `kill -9` is the last resort.

**Picture it:** debugging is like a doctor's visit: hear the symptoms (logs, status code), narrow it down (which layer), run tests (breakpoints, a reproducing test), and only then prescribe.
:::

**At a glance:**

```mermaid
flowchart TD
  S[Symptom] --> Q{Kind of error?}
  Q -->|stack trace| ST["Last Caused by + your line"]
  Q -->|won't start| AF["Read APPLICATION FAILED TO START"]
  Q -->|LazyInitializationException| LZ["Fetch in service, return DTO"]
  Q -->|401| A1["Token missing/bad/expired"]
  Q -->|403| A3[Known but not allowed]
  A3 -.->|"trap: Exception.class handler"| E5["403 becomes 500"]
  K["Stop: SIGTERM first, kill -9 last"]
```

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

## 1. Reading logs and stack traces

**Key idea:** the root cause sits in the last `Caused by`; the place to fix is usually the first line in your own package.

1. Scroll to the **last `Caused by`**; the layers above are the framework wrapping it.
2. Find the **first line with your package** (for example `dev.lab.hr`).
3. Read the **whole message**, including the bracketed parts (table name, constraint name, entity id).

When the app can't start, Spring Boot prints a dedicated block (built by a `FailureAnalyzer`) with `Description:` and `Action:`. A real one from running two copies of the lab on the same port:

```text
***************************
APPLICATION FAILED TO START
***************************

Description:

Web server failed to start. Port 18081 was already in use.
```

::::deep[The lab run]
The lab's `mvn test`: 29 tests, 28 passed, 1 skipped because this machine couldn't run Docker. Your package's line is where your code calls into the failure.
::::

## 2. Startup failures

**Key idea:** the usual three are a port conflict, a missing bean and DataSource configuration; all have clear messages in `APPLICATION FAILED TO START`.

**Port conflict** ("Port 8080 was already in use"): usually an old copy of your own app.

```bash
# macOS / Linux
lsof -i :8080              # see the PID and process name
kill <PID>                 # SIGTERM: let the app shut down gracefully
kill -9 <PID>              # only if it refuses to stop

# Windows
netstat -ano | findstr :8080
taskkill /PID <PID> /F
```

To run several copies side by side (or in tests), use `server.port=0`.

:::pitfall[Reaching for lsof -ti:PORT | xargs kill -9 by default]{level=junior}
SIGKILL skips graceful shutdown: in-flight requests are cut, half-done transactions must roll back. Send SIGTERM (`kill PID`) first, wait a few seconds, and use `-9` only if it hangs.
:::

| Message | Cause | Fix |
| --- | --- | --- |
| "required a bean of type 'Y' that could not be found" | `Y` is **outside the package** of `@SpringBootApplication`, a missing `@Service`/`@Repository`, or an interface with no implementation bean | Move it into a sub-package, add the annotation |
| "form a cycle" | A needs B, B needs A; forbidden by default since Spring Boot 2.6 | Move it into a third bean or use an event |
| "Failed to configure a DataSource" | JPA starter present, `spring.datasource.url` missing | Check the profiles printed in the startup log |

::::deep[kill, and dependency cycles]
- Full messages: "Parameter 0 of constructor in X required a bean of type 'Y' that could not be found"; "The dependencies of some of the beans in the application context form a cycle"; "Failed to configure a DataSource: 'url' attribute is not specified" (and no embedded DB).
- A bean can also be switched off by `@Profile`/`@ConditionalOn...`. Don't turn `spring.main.allow-circular-references` back on.
- Many guides give `kill -9` as the main fix. SIGKILL ends the process at once; files and connections aren't closed cleanly. For your own app, prefer SIGTERM.
- "Restart your computer" also works, but it never tells you which process held the port. Finding it (usually an old run inside the IDE) is what stops it happening again.
- `server.port=0` picks a random free port.
- The DataSource error also happens when the active profile's file lacks the URL.
- More on cycles in [IoC and Dependency Injection](/en/posts/ioc-va-dependency-injection).
::::

## 3. ClassNotFound, NoSuchMethodError and stale builds

**Key idea:** "class/method doesn't exist" at runtime almost always means a stale build, or two versions of one library on the classpath.

| Error | Cause | Fix |
| --- | --- | --- |
| `ClassNotFoundException` after renaming a package | `target/classes` still holds old classes | `./mvnw clean compile`; VS Code "Java: Clean Java Language Server Workspace"; IntelliJ reload the Maven project |
| `NoSuchMethodError` / `NoClassDefFoundError` | Compiled against version A, version B loaded at runtime | Check `dependency:tree`, drop hand-written versions so the BOM manages them, or `<exclusion>` |

```bash
./mvnw dependency:tree -Dincludes=com.fasterxml.jackson.core
```

:::pitfall[Mixing Spring Boot 3 and 4 starters in one pom]{level=mid}
Spring Boot 4 renamed some starters (`spring-boot-starter-web` became `spring-boot-starter-webmvc`). An old pom or AI-generated hard-coded versions easily pull in two generations: `NoSuchMethodError` or auto-config that never switches on. Let `spring-boot-starter-parent` manage versions.
:::

::::deep[Dependency conflicts in detail]
- `NoSuchMethodError` happens even though the code compiles. `<exclusion>` is for a stray version another library pulls in.
- Spring Boot 4 also split test starters per technology. Copying a pom snippet from an old tutorial is the most common way to mix generations.
- Always check `dependency:tree` when something looks odd.
::::

## 4. Common JPA errors

**Key idea:** JPA errors surface away from their cause: a proxy touched after the session closed, or SQL running earlier or later than you think.

### 4.1. LazyInitializationException (a real lab bug)

The refresh-token test returned 500:

```text
org.hibernate.LazyInitializationException: Could not initialize proxy [dev.lab.hr.user.User#3] - no session
    at dev.lab.hr.user.User$HibernateProxy.getRoles(Unknown Source)
```

The `@Transactional` service method `rotate()` returned a `User` entity (a lazy proxy); the controller called `user.getRoles()` **after** the transaction closed, and the lab sets `spring.jpa.open-in-view=false`. The fix: load everything **inside** the transaction and return a record, not the entity:

```java
public record Rotated(String email, List<String> roles, String rawToken) {}

@Transactional(noRollbackFor = InvalidRefreshTokenException.class)
public Rotated rotate(String rawToken) {
    // ... check the token, revoke the old one ...
    User user = current.getUser();
    String next = issueInFamily(user, current.getFamilyId());
    var roles = user.getRoles().stream().map(r -> r.getName()).sorted().toList(); // still inside the transaction
    return new Rotated(user.getEmail(), roles, next);
}
```

:::tradeoff[Turn on open-in-view to make LazyInitializationException go away?]{level=mid}
- **Gain**: `spring.jpa.open-in-view=true` keeps the session open until rendering ends; simpler code.
- **Cost**: a connection is held for the whole request; lazy queries fire silently from the controller and cause hard-to-see N+1.

For REST APIs, turn it off and load data explicitly in the service (`JOIN FETCH`, `@EntityGraph`, DTO projections).
:::

### 4.2. A unique violation thrown earlier than expected (a real lab bug)

The test expected the unique violation at `flush()`, but it came from `save()`. With `GenerationType.IDENTITY` the DB generates the id on INSERT, so Hibernate must **run the INSERT immediately** in `save()`.

```java
// IDENTITY: save() already ran the INSERT, so the assertion must wrap the save call itself
assertThatThrownBy(() -> permissions.saveAndFlush(new Permission("A2", "/api/v1/a", "GET", "X")))
        .isInstanceOf(DataIntegrityViolationException.class);
```

::::deep[IDENTITY and batching, JSON recursion, data.sql before tables]
- open-in-view is Boot's default, with a warning; the connection is held even during JSON serialization or calls to external APIs. See [persistence context and N+1](/en/posts/jpa-persistence-context-va-n-plus-1).
- With IDENTITY, Hibernate can't wait until flush and can't batch INSERTs. For bulk inserts consider `SEQUENCE` (PostgreSQL) with a large `allocationSize`.

**Infinite JSON recursion** (`StackOverflowError` or `HttpMessageNotWritableException: Infinite recursion`): the controller returns an entity with a bidirectional relation, `User.company` points to `Company.users` which points back to `User`. Jackson loops forever. It often comes with `LazyInitializationException` or leaks sensitive fields like the password.

The proper fix: **don't return entities** from the API; return DTO records with only the needed fields (the lab's `UserResponse` has no password and lists role names). `@JsonIgnore` or `@JsonManagedReference` are band-aids that still expose your DB structure as the API contract.

**`data.sql` says "Table not found"**: Spring Boot runs SQL scripts **before** Hibernate creates tables through `ddl-auto`. Set `spring.jpa.defer-datasource-initialization=true` so the script runs afterwards. With non-embedded DBs (MySQL, PostgreSQL), scripts only run with `spring.sql.init.mode=always`. In production use Flyway instead of either (see [auto-configuration and the lifecycle](/en/posts/spring-boot-auto-configuration-va-vong-doi)).
::::

## 5. Security errors: 401, 403, and a 403 that became a 500

**Key idea:** in a JWT API, 401 means authentication failed (token missing, bad signature, expired), 403 means known but not allowed; read the headers and the security log before changing code.

| Symptom | Meaning | What to check |
| --- | --- | --- |
| 401 with `WWW-Authenticate: Bearer error="invalid_token"` | broken, badly signed, expired token, or wrong issuer | `exp`, `iss`, whether both sides use the same secret/key, the algorithm |
| 401 with just `WWW-Authenticate: Bearer` | no token sent | does `Authorization: Bearer ...` reach the server (proxy, CORS) |
| 403 | authenticated, missing permission | do the actual authorities have `ROLE_`, which claim becomes authorities |
| 403 on POST although logged in | CSRF still on | a chain for a Bearer-header API disables CSRF for `/api/**` |

Turn on logging to see which filter refused and what authorities were present:

```properties
logging.level.org.springframework.security=TRACE
```

The most common 403: the token carries `"roles": ["ADMIN"]`, but the default converter reads the `scope` claim and adds a `SCOPE_` prefix, so `hasRole('ADMIN')` (meaning `ROLE_ADMIN`) never matches.

:::pitfall[A catch-all exception handler turns @PreAuthorize's 403 into a 500]{level=mid}
The lab has `@ExceptionHandler(Exception.class)` returning a 500 "Unexpected error". After adding `@PreAuthorize("hasRole('ADMIN')")` to the delete-user endpoint, a non-admin got **500** instead of 403.

`@PreAuthorize` throws `AccessDeniedException` **inside** the controller call (unlike filter-chain errors, which happen **before** the `DispatcherServlet`), so the `Exception` handler catches it. Re-throw it so Spring Security returns 403:

```java
@ExceptionHandler(AccessDeniedException.class)
void accessDenied(AccessDeniedException ex) {
    throw ex;
}
```
:::

**CORS** (Postman works, the browser says "blocked by CORS policy"): the preflight is blocked (401) or `Access-Control-Allow-Origin` is missing; configure `http.cors(...)` with explicit origins.

::::deep[Converters, handlers and CORS in detail]
- The first two 401 rows describe the resource server's default entry point; a custom entry point (like the lab's) only writes `Bearer`, so then you rely on the log.
- How to change the converter is in [RBAC and OAuth2 authorization](/en/posts/phan-quyen-rbac-sso-va-oauth2); the token's own traps are in [authentication and JWT](/en/posts/xac-thuc-session-cookie-va-jwt).
- A catch-all handler returning 500 is right in principle: never leak stack traces. Filter-chain errors are URL-level 401/403, so `@RestControllerAdvice` never sees them. Verified: remove the dedicated handler and the test expecting 403 gets 500.
- Alternatively, return a 403 `ProblemDetail` in the handler. Handler design is covered in [error handling in Spring Boot](/en/posts/xu-ly-loi-spring-boot).
- CORS: the browser sends an `OPTIONS` request (preflight) first; if it fails, the real request is never sent. Configure CORS inside Spring Security, never `*` with cookies. The full explanation is in [Web and HTTP](/en/posts/web-va-rest-api).
::::

## 6. Use the debugger instead of println

**Key idea:** a breakpoint shows the real state at the moment of failure; most worth learning are conditional breakpoints, evaluate expression and remote debugging.

| Skill | Use it to |
| --- | --- |
| **Line breakpoint** | Run in Debug mode in the IDE, inspect variables, step over, step into |
| **Conditional breakpoint** | Stop only when `id == 42` or `email.contains("test")` |
| **Exception breakpoint** | Stop as soon as `LazyInitializationException` is thrown, even if the framework catches it later |
| **Evaluate expression** | Try `user.getRoles().size()`, `auth.getAuthorities()` without editing code |
| **Remote debug** | Attach the IDE to an app running outside it (a container, another dev machine) |

```bash
java -agentlib:jdwp=transport=dt_socket,server=y,suspend=n,address=*:5005 -jar app.jar
```

Create a "Remote JVM Debug" configuration pointing at port 5005. Never open this port where real data lives: anyone who can connect can run arbitrary code.

::::deep[A diagnosis routine for when you don't know where to start]
Conditional breakpoints save pressing Continue a hundred times in a loop; evaluate expression tests a hypothesis.

1. **Reproduce**: write a test (or a `curl` command) that fails every time. You can't fix what you can't reproduce. All four lab bugs were caught by tests, not by clicking around.
2. **Narrow down the layer**: the status code and log tell you where. A 401/403 before the controller is the filter chain; a 400 is binding/validation; a 500 with a JPA stack trace is the data layer.
3. **One hypothesis, one change**: change one thing, rerun the test. Change three things at once and you won't know which one worked.
4. **Confirm by breaking it**: as the lab did with the `AccessDeniedException` handler: remove the fix, see the test go red again, and only then be sure it was the cause.
5. **Keep the test** so the bug can't come back (a regression test).

This routine is for bugs you can reproduce locally; when it is failing in production right now, mitigate first (roll back, turn the feature flag off) and look for the cause after, see the [incident handling and postmortems post](/en/posts/xu-ly-su-co-va-postmortem).

When asking an AI for help, give it exactly three things: the relevant code, the full error message (including `Caused by`), and what you expected versus what happened. A hundred lines of log without code only gets you a guess.
::::

## Remember

- [ ] Read a stack trace from the last `Caused by`; find the line in your code.
- [ ] Read the `APPLICATION FAILED TO START` block before anything else.
- [ ] Three causes of "required a bean that could not be found".
- [ ] Why `LazyInitializationException` happens; fix it without open-in-view.
- [ ] 401 vs 403 in a JWT API; why `@PreAuthorize` can return 500.
- [ ] Conditional breakpoints, exception breakpoints, remote debugging.

## Useful phrases for interviews

- "I read the stack trace from the last Caused by, then look for the first frame in our own package."
- "The root cause was a lazy proxy touched after the transaction had closed."
- "First I wrote a test that reproduces the bug every time."
- "NoSuchMethodError at runtime usually points to a dependency conflict, so I check the dependency tree."
- "A 401 means we couldn't authenticate the caller; a 403 means we did, but they lack the permission."
- "The catch-all handler swallowed the AccessDeniedException, so method security returned a 500."
- "The browser sends an OPTIONS preflight before the real request, and our security chain was rejecting it."
- "I confirmed the fix by removing it and watching the regression test fail again."
