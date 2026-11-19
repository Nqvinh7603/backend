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

Most of "fixing a bug" is finding the real cause, not changing code; this post groups common Spring Boot errors by symptom, with how to read the logs and how to fix them. Four of the errors here are real ones hit while running the lab on Spring Boot 4.0.3 and JDK 21 (`mvn test`: 29 tests, 28 passed, 1 skipped because this machine couldn't run Docker). Afterwards you have a diagnosis routine instead of guessing or pasting logs into an AI.

:::summary
- Read a stack trace from the **last `Caused by`** and the **first line in your own package**, not from the top.
- The `APPLICATION FAILED TO START` block already states the cause and a hint ("Action:"); read it before anything else.
- `LazyInitializationException`: a lazy relation touched after the transaction closed. Fix it by loading what you need in the service and returning a DTO.
- 401 means "I don't know who you are" (token missing/invalid/expired), 403 means "I know, but no". Check the `WWW-Authenticate` header and turn on `org.springframework.security=TRACE`.
- The lab's trap #1: `@ExceptionHandler(Exception.class)` swallows `@PreAuthorize`'s `AccessDeniedException`, turning a 403 into a 500.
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

**Key idea:** the real exception is usually wrapped several times; the root cause sits in the last `Caused by`, and the place to fix is usually the first line in your own package.

Three steps for any long stack trace:

1. Scroll to the **last `Caused by`**: that's the root error. The layers above are the framework wrapping it.
2. In that section, find the **first line with your package** (for example `dev.lab.hr`). That's where your code calls into the failure.
3. Read the **whole message**, including the bracketed parts (table name, constraint name, entity id).

When the app can't start, Spring Boot prints a dedicated block (built by a `FailureAnalyzer`) with `Description:` and `Action:`. A real one from running two copies of the lab on the same port:

```text
***************************
APPLICATION FAILED TO START
***************************

Description:

Web server failed to start. Port 18081 was already in use.
```

## 2. Startup failures

**Key idea:** the three most common startup failures are a port conflict, a missing bean and DataSource configuration; all three have clear messages in the `APPLICATION FAILED TO START` block.

**Port conflict** ("Port 8080 was already in use"): another process (often an old copy of your own app) holds the port.

```bash
# macOS / Linux
lsof -i :8080              # see the PID and process name
kill <PID>                 # SIGTERM: let the app shut down gracefully
kill -9 <PID>              # only if it refuses to stop

# Windows
netstat -ano | findstr :8080
taskkill /PID <PID> /F
```

To run several copies side by side (or in tests), use `server.port=0` to pick a random free port.

:::pitfall[Reaching for lsof -ti:PORT | xargs kill -9 by default]{level=junior}
The course notes give `kill -9` as the main fix. SIGKILL ends the process at once and skips graceful shutdown: in-flight requests are cut, half-done transactions must roll back, files and connections aren't closed cleanly. For your own app, send SIGTERM (`kill PID`) first, wait a few seconds, and use `-9` only if it hangs.

"Restart your computer" also works, but it never tells you which process held the port. Finding it (usually an old run inside the IDE) is what stops it happening again.
:::

**Missing bean** ("Parameter 0 of constructor in X required a bean of type 'Y' that could not be found"). Three usual causes:

- Class `Y` sits **outside the package** of the `@SpringBootApplication` class, so the component scan can't see it. Move it into a sub-package.
- A missing annotation (`@Service`, `@Repository`), or the bean is switched off by `@Profile`/`@ConditionalOn...`.
- `Y` is an interface and no implementation is a bean.

**Circular dependency** ("The dependencies of some of the beans in the application context form a cycle"): A needs B, B needs A. Since Spring Boot 2.6 cycles are forbidden by default. Don't turn `spring.main.allow-circular-references` back on; move the shared part into a third bean or use an event. More in [IoC and Dependency Injection](/en/posts/ioc-va-dependency-injection).

**"Failed to configure a DataSource: 'url' attribute is not specified"**: the JPA starter is present but `spring.datasource.url` isn't set and there's no embedded DB, or the active profile's file lacks it. Check the profiles printed in the startup log.

## 3. ClassNotFound, NoSuchMethodError and stale builds

**Key idea:** "class/method doesn't exist" at runtime almost always means a stale build, or two versions of one library on the classpath.

- **`ClassNotFoundException` after renaming a package**: `target/classes` still holds the old classes and the IDE hasn't recompiled. Run `./mvnw clean compile`; in VS Code use "Java: Clean Java Language Server Workspace"; in IntelliJ reload the Maven project.
- **`NoSuchMethodError` / `NoClassDefFoundError`** at runtime even though it compiles: the code was compiled against version A of a library but version B is loaded at runtime. Look at the dependency tree:

```bash
./mvnw dependency:tree -Dincludes=com.fasterxml.jackson.core
```

Fix it by removing hand-written versions so Spring Boot's BOM manages them, or by `<exclusion>` of the stray version another library pulls in.

:::pitfall[Mixing Spring Boot 3 and 4 starters in one pom]{level=mid}
Spring Boot 4 renamed some starters (`spring-boot-starter-web` became `spring-boot-starter-webmvc`) and split test starters per technology. Copying a pom snippet from an old tutorial, or letting an AI generate dependencies with hard-coded versions, easily pulls in two generations of libraries at once. Symptoms are `NoSuchMethodError` or auto-config that never switches on. Always let the `spring-boot-starter-parent` manage versions and check `dependency:tree` when something looks odd.
:::

## 4. Common JPA errors

**Key idea:** JPA errors are hard because they surface away from their cause: a proxy touched after the session closed, or SQL running earlier or later than you think.

### 4.1. LazyInitializationException (a real lab bug)

The refresh-token test returned 500. The log:

```text
org.hibernate.LazyInitializationException: Could not initialize proxy [dev.lab.hr.user.User#3] - no session
    at dev.lab.hr.user.User$HibernateProxy.getRoles(Unknown Source)
```

Cause: the `@Transactional` service method `rotate()` returned a `User` entity (a lazy proxy). The controller called `user.getRoles()` **after** the transaction had closed. The lab sets `spring.jpa.open-in-view=false`, so there was no session left to load data.

The fix: load everything you need **inside** the transaction and return plain data (a record), not the entity:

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
`spring.jpa.open-in-view=true` (Boot's default, with a warning) keeps the session open until the view/JSON is rendered, so the error disappears.

- **Gain**: simpler code, no thinking about transaction boundaries.
- **Cost**: a DB connection is held for the whole request, including JSON serialization or calls to external APIs; lazy queries fire silently from the controller and cause hard-to-see N+1.

For REST APIs, turn it off and decide in the service what data to load (`JOIN FETCH`, `@EntityGraph`, DTO projections). See [persistence context and N+1](/en/posts/jpa-persistence-context-va-n-plus-1).
:::

### 4.2. A unique violation thrown earlier than expected (a real lab bug)

The test expected the unique-constraint violation at `flush()`, but the exception came from `save()` itself. The reason: the entity uses `GenerationType.IDENTITY`, so the DB generates the id on INSERT. To hand back an entity with its id, Hibernate must **run the INSERT immediately** in `save()`; it can't wait until flush.

```java
// IDENTITY: save() already ran the INSERT, so the assertion must wrap the save call itself
assertThatThrownBy(() -> permissions.saveAndFlush(new Permission("A2", "/api/v1/a", "GET", "X")))
        .isInstanceOf(DataIntegrityViolationException.class);
```

The practical consequence: with IDENTITY, Hibernate can't batch INSERTs. For bulk inserts consider `SEQUENCE` (PostgreSQL) with a large `allocationSize`.

::::deep[Two more JPA/JSON errors: JSON recursion and data.sql before tables]
**Infinite JSON recursion** (`StackOverflowError` or `HttpMessageNotWritableException: Infinite recursion`): the controller returns an entity with a bidirectional relation, `User.company` points to `Company.users` which points back to `User`. Jackson loops forever. It often comes with `LazyInitializationException` or leaks sensitive fields like the password.

The proper fix: **don't return entities** from the API; return DTO records with only the needed fields (the lab's `UserResponse` has no password and lists role names). `@JsonIgnore` or `@JsonManagedReference` are band-aids that still expose your DB structure as the API contract.

**`data.sql` says "Table not found"**: Spring Boot runs SQL scripts **before** Hibernate creates tables through `ddl-auto`. Set `spring.jpa.defer-datasource-initialization=true` so the script runs afterwards. With non-embedded DBs (MySQL, PostgreSQL), scripts only run with `spring.sql.init.mode=always`. In production use Flyway instead of either (see [auto-configuration and the lifecycle](/en/posts/spring-boot-auto-configuration-va-vong-doi)).
::::

## 5. Security errors: 401, 403, and a 403 that became a 500

**Key idea:** in a JWT API, 401 means authentication failed (token missing, bad signature, expired) and 403 means you're known but not allowed. Read the headers and the security log before changing code.

| Symptom | Meaning | What to check |
| --- | --- | --- |
| 401 with `WWW-Authenticate: Bearer error="invalid_token"` | broken, badly signed, expired token, or wrong issuer | `exp`, `iss`, whether both sides use the same secret/key, the algorithm |
| 401 with just `WWW-Authenticate: Bearer` | no token sent | does `Authorization: Bearer ...` reach the server (proxy, CORS) |
| 403 | authenticated, missing permission | do the actual authorities have `ROLE_`, which claim becomes authorities |
| 403 on POST although logged in | CSRF still on | a chain for a Bearer-header API disables CSRF for `/api/**` |

The first two 401 rows describe the resource server's default entry point; a custom entry point (like the lab's) only writes `Bearer`, so then you rely on the log.

Turn on detailed logging to see which filter refused and what authorities were present:

```properties
logging.level.org.springframework.security=TRACE
```

The most common 403: the token carries `"roles": ["ADMIN"]`, but the default converter reads the `scope` claim and adds a `SCOPE_` prefix, so `hasRole('ADMIN')` (meaning `ROLE_ADMIN`) never matches. How to change the converter is in [RBAC and OAuth2 authorization](/en/posts/phan-quyen-rbac-sso-va-oauth2); the token's own traps are in [authentication and JWT](/en/posts/xac-thuc-session-cookie-va-jwt).

:::pitfall[A catch-all exception handler turns @PreAuthorize's 403 into a 500]{level=mid}
The lab has `@ExceptionHandler(Exception.class)` returning a 500 "Unexpected error" (right in principle: never leak stack traces). After adding `@PreAuthorize("hasRole('ADMIN')")` to the delete-user endpoint, a non-admin got **500** instead of 403.

Why: errors in the filter chain (URL-level 401/403) happen **before** the `DispatcherServlet`, so `@RestControllerAdvice` never sees them. But `@PreAuthorize` throws `AccessDeniedException` **inside** the controller call, so the advice catches it, and the `Exception` handler is the only one that matches. Verified: remove the dedicated handler and the test expecting 403 gets 500.

Fix it by handling it separately and re-throwing so Spring Security returns 403:

```java
@ExceptionHandler(AccessDeniedException.class)
void accessDenied(AccessDeniedException ex) {
    throw ex;
}
```

Alternatively, return a 403 `ProblemDetail` right there. Handler design is covered in [error handling in Spring Boot](/en/posts/xu-ly-loi-spring-boot).
:::

**CORS**: Postman works, the browser says "blocked by CORS policy". The browser sends an `OPTIONS` request (preflight) first; if security blocks the preflight (401) or the `Access-Control-Allow-Origin` header is missing, the real request is never sent. Configure CORS inside Spring Security with `http.cors(...)` and explicit origins, never `*` with cookies. The full explanation is in [Web and HTTP](/en/posts/web-va-rest-api).

## 6. Use the debugger instead of println

**Key idea:** a breakpoint shows the real state at the exact moment of failure; the three skills worth learning are conditional breakpoints, evaluate expression and remote debugging.

- **Line breakpoint**: run the app in Debug mode in the IDE, stop at the suspect line, inspect variables, step through (step over, step into).
- **Conditional breakpoint**: stop only when `id == 42` or `email.contains("test")`. No more pressing Continue a hundred times in a loop.
- **Exception breakpoint**: stop as soon as `LazyInitializationException` is thrown, even if the framework catches it later.
- **Evaluate expression**: while paused, run an expression (`user.getRoles().size()`, `auth.getAuthorities()`) to test a hypothesis without editing code.
- **Remote debug**: attach the IDE to an app running outside it (a container, another dev machine):

```bash
java -agentlib:jdwp=transport=dt_socket,server=y,suspend=n,address=*:5005 -jar app.jar
```

Then create a "Remote JVM Debug" configuration pointing at port 5005. Never open this port where real data lives: anyone who can connect can run arbitrary code.

::::deep[A diagnosis routine for when you don't know where to start]
1. **Reproduce**: write a test (or a `curl` command) that fails every time. You can't fix what you can't reproduce. All four lab bugs were caught by tests, not by clicking around.
2. **Narrow down the layer**: the status code and log tell you where. A 401/403 before the controller is the filter chain; a 400 is binding/validation; a 500 with a JPA stack trace is the data layer.
3. **One hypothesis, one change**: change one thing, rerun the test. Change three things at once and you won't know which one worked.
4. **Confirm by breaking it**: as the lab did with the `AccessDeniedException` handler: remove the fix, see the test go red again, and only then be sure it was the cause.
5. **Keep the test** so the bug can't come back (a regression test).

This routine is for bugs you can reproduce locally; when it is failing in production right now, mitigate first (roll back, turn the feature flag off) and look for the cause after, see the [incident handling and postmortems post](/en/posts/xu-ly-su-co-va-postmortem).

When asking an AI for help, give it exactly three things: the relevant code, the full error message (including `Caused by`), and what you expected versus what happened. A hundred lines of log without code only gets you a guess.
::::

## Remember

- Read a stack trace from the last `Caused by` and find the line that belongs to your code.
- Know three causes of "required a bean that could not be found".
- Explain why `LazyInitializationException` happens and fix it without enabling open-in-view.
- Tell 401 from 403 in a JWT API, and know why `@PreAuthorize` can return 500.
- Use conditional breakpoints, exception breakpoints and remote debugging.

## Interview questions

### Junior

:::interview[The app says "Port 8080 was already in use". What do you do?]{level=junior}
**Find the process holding the port (`lsof -i :8080` or `netstat -ano`), stop it with SIGTERM, or change `server.port`.**

It's usually an old copy of the same app still running in the IDE. Use `kill -9` only if the process won't stop, because it skips graceful shutdown.
:::

:::interview[What's the difference between 401 and 403?]{level=junior}
**401: the server can't tell who you are (token missing, invalid or expired). 403: it knows who you are, but you lack permission.**

On 401 the client should log in again or refresh the token. On 403 logging in again doesn't help; you need to be granted access.
:::

### Mid

:::interview[What is LazyInitializationException and how do you fix it?]{level=mid}
**It's thrown when a lazy relation (a proxy) is touched after the Hibernate session closed; fix it by loading what you need inside the transaction and returning a DTO.**

Use `JOIN FETCH`, `@EntityGraph`, or map to a DTO right in the service. Enabling open-in-view hides the error but holds a connection for the whole request and hides N+1.
:::

:::interview[The app won't start: "required a bean of type X that could not be found". What could cause it?]{level=mid}
**Class X is outside the scanned packages, it lacks a stereotype annotation, or the bean is switched off by a profile or condition.**

Check the package of the `@SpringBootApplication` class, the annotation on X, the active profiles, and the condition report (`--debug`) if X should come from an auto-config.
:::

:::interview[An endpoint with @PreAuthorize returns 500 instead of 403. Why?]{level=mid}
**Because the `AccessDeniedException` thrown inside the controller call is caught by an `@ExceptionHandler(Exception.class)` in the `@RestControllerAdvice`, which returns 500.**

Authorization failures in the filter chain never reach the advice; method security does. Add a dedicated handler for `AccessDeniedException` (re-throw it or return 403).
:::

:::interview[NoSuchMethodError at runtime although the code compiles. How do you investigate?]{level=mid}
**It's a sign of two versions of one library: compiled against one, running with the other. Use `mvn dependency:tree` to find the extra one.**

Fix it by letting the Spring Boot BOM manage versions, removing hand-written versions, or excluding the transitive dependency with the wrong version. Then `clean` to drop old classes.
:::

### Senior

:::interview[A bug only happens on staging and you can't reproduce it locally. How do you approach it?]{level=senior}
**Compare the environments first (profiles, environment variables, versions, data), gather evidence from logs and traces, then reproduce it in a test under staging-like conditions.**

- Check actual properties via `/actuator/env` and the profiles in the startup log.
- Raise log levels for one package for a short time via `/actuator/loggers`, without redeploying.
- Use the trace id to join logs across services.
- Remote debug only where there's no real data and access is controlled.
- Reproduce with Testcontainers on the same DB version as staging.
:::

## Useful phrases for interviews

- "I read the stack trace from the last Caused by, then look for the first frame in our own package."
- "The root cause was a lazy proxy touched after the transaction had closed."
- "First I wrote a test that reproduces the bug every time."
- "NoSuchMethodError at runtime usually points to a dependency conflict, so I check the dependency tree."
- "A 401 means we couldn't authenticate the caller; a 403 means we did, but they lack the permission."
- "The catch-all handler swallowed the AccessDeniedException, so method security returned a 500."
- "The browser sends an OPTIONS preflight before the real request, and our security chain was rejecting it."
- "I confirmed the fix by removing it and watching the regression test fail again."

---

Notes based on Hỏi Dân IT course material, rewritten and extended in my own words.
