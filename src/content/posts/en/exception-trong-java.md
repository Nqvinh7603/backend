---
title: "Java exceptions and centralized error handling in Spring Boot"
description: "From checked vs unchecked, try-catch-finally and the call stack to @RestControllerAdvice, ProblemDetail, validation and designing API error responses."
date: 2026-11-17
area: java-core
level: mid
kind: concept
series: backend-fundamentals
tags: [checked-exception, try-with-resources, restcontrolleradvice, problem-detail, bean-validation]
---

Every program runs into trouble sooner or later: a file is missing, the network flakes, a user sends garbage, someone divides by zero. Left unhandled, an error kills the current thread (and for a console app, the whole program). **Exceptions** are Java's way of separating *detecting* a problem from *handling* it: the code that notices the problem throws, and whichever code has enough context to deal with it catches.

This post covers two layers:

1. **Core Java**: the `Throwable` hierarchy, checked vs unchecked, `throw`/`throws`, `try-catch-finally`, and how exceptions travel up the call stack.
2. **Spring Boot**: why try-catch in every controller is a bad idea, how to centralize error handling with `@RestControllerAdvice`, returning standard `ProblemDetail` responses, DTO validation, and designing error responses.

## 1. What an exception is

An exception is an **object** that describes something that went wrong at runtime. Being an object, it is defined by a class, carries state (message, cause, stack trace) and can be subclassed, so you can define your own.

The basic flow:

- A method (the callee) detects a problem, creates an exception instance and throws it with `throw`.
- The calling method (the caller) can catch it and handle it, or let it keep going up.
- If nobody catches it, it reaches the top of the thread's stack, the JVM prints the stack trace and the thread terminates.

The big win: business code doesn't get tangled up with endless `if (errorCode != 0)` checks C-style. The place that detects an error usually doesn't know what to do about it (retry? tell the user? roll back?), while the place that handles it does.

## 2. The Throwable hierarchy

```mermaid
flowchart LR
  Object --> Throwable
  Throwable --> Exception
  Throwable --> Error
  Exception --> IOException
  Exception --> SQLException
  Exception --> ClassNotFoundException
  Exception --> RuntimeException
  RuntimeException --> NullPointerException
  RuntimeException --> IllegalArgumentException
  RuntimeException --> ArithmeticException
  RuntimeException --> IndexOutOfBoundsException
  IllegalArgumentException --> NumberFormatException
  Error --> OutOfMemoryError
  Error --> StackOverflowError
  Error --> LinkageError
```

- `Throwable`: the root of everything that can be thrown. Only `Throwable` and its subclasses can be used with `throw`.
- `Error`: serious JVM or environment problems (`OutOfMemoryError`, `StackOverflowError`, `NoClassDefFoundError`). Applications generally **should not** catch these and try to "fix" them.
- `Exception`: conditions an application can anticipate and handle.
- `RuntimeException`: a subclass of `Exception`, usually a programming bug or a violated precondition.

### Checked vs unchecked

:::tradeoff[Checked vs unchecked exceptions]{level=junior}
Java splits exceptions into two groups, and the group you pick decides what the caller has to do:

| | Checked | Unchecked |
| --- | --- | --- |
| Which classes | `Exception` except the `RuntimeException` branch | `RuntimeException`, `Error` and subclasses |
| Checked by the compiler? | Yes: you must **catch it or declare it with `throws`** | No |
| Typical meaning | External, recoverable failures: I/O, network, files | Bugs and contract violations: nulls, bad indexes, bad arguments |
| Examples | `IOException`, `SQLException`, `InterruptedException` | `NullPointerException`, `IllegalStateException` |
:::

:::pitfall[A checked exception does not have to be inside a try-catch]{level=junior}
The compiler's rule for checked exceptions is "catch or declare": either catch it, or declare it with `throws` and make it the caller's problem. Also, "unchecked = logic error" only holds for `RuntimeException`; `Error` is unchecked too, but it isn't a bug in your logic.
:::

:::til[Checked vs unchecked exists only in the compiler]{level=mid}
The JVM doesn't distinguish checked from unchecked exceptions at the bytecode level; it is purely a Java compiler rule. That's why Kotlin, Scala and Lombok's `@SneakyThrows` can throw checked exceptions without declaring them.
:::

## 3. Throwing: `throw` and `throws`

- `throw` is a **statement**: it throws a specific instance right now.
- `throws` is **part of the method signature**: it lists the checked exceptions the method may throw so callers know to handle them.

```java
public class AccountService {

    // Checked: the caller must handle it or declare it too
    public String readStatement(Path file) throws IOException {
        return Files.readString(file);
    }

    // Unchecked: no declaration required, but document it in the Javadoc
    public void withdraw(Account account, long amount) {
        if (amount <= 0) {
            throw new IllegalArgumentException("amount must be positive, got " + amount);
        }
        if (account.balance() < amount) {
            throw new InsufficientBalanceException(account.id(), amount);
        }
        // ...
    }
}
```

Overriding comes with a rule: an overriding method **can't throw broader checked exceptions** than the method it overrides. If an interface declares `void run()` with no `throws`, an implementation can't throw `IOException`.

## 4. Catching: `try-catch`

```java
try {
    String content = Files.readString(path);
    int value = Integer.parseInt(content.trim());
    process(value);
} catch (NoSuchFileException e) {          // most specific first
    log.warn("Config file missing: {}", path);
} catch (NumberFormatException | IllegalStateException e) {  // multi-catch
    log.warn("Bad config content", e);
} catch (IOException e) {                   // more general later
    throw new UncheckedIOException(e);
}
```

Rules to remember:

- `catch` blocks are checked **top to bottom**, and **only one** handler (the first match) runs.
- Order matters: **subclasses first, superclasses last**. Put `catch (IOException)` before `catch (NoSuchFileException)` and the compiler rejects it ("exception has already been caught"), because the second block is unreachable.
- Multi-catch `catch (A | B e)`: `A` and `B` **must not** be related by inheritance (compile error), and `e` is effectively final.
- If you don't want to handle it here, let it propagate (and declare `throws` if it's checked).

### How exceptions travel up the call stack

Say `main` calls `method1`, which calls `method2`, which calls `method3`, and each level has its own `try-catch` for a different exception type (`Ex1`, `Ex2`, `Ex3`). Then `method3` throws:

```mermaid
sequenceDiagram
  participant M as main (catch Ex1)
  participant A as method1 (catch Ex2)
  participant B as method2 (catch Ex3)
  participant C as method3
  M->>A: call
  A->>B: call
  B->>C: call
  C--)B: throws
  Note over B: Is it Ex3? If so, handle it and continue after method2's try-catch
  B--)A: No match: method2's frame is popped, exception goes up
  Note over A: Is it Ex2? If so, handle it, and the rest of method2 never runs
  A--)M: No match: method1's frame is popped
  Note over M: Is it Ex1? If not, the thread dies and prints the stack trace
```

The cases:

- **It's an `Ex3`**: `method2` catches it. The rest of `method2`'s `try` block (after the call to `method3`) is skipped, but the code **after** its try-catch runs normally. `method1` and `main` never learn anything happened.
- **It's an `Ex2`**: `method2` can't handle it, so its frame is discarded and the exception reaches `method1`, which handles it. Code after `method1`'s try-catch keeps running.
- **It's an `Ex1`**: it goes all the way to `main`.
- Nothing matches: the thread dies and the default `UncaughtExceptionHandler` prints the stack trace.

Under the hood, every method has an **exception table** in its bytecode (`from..to` instruction range, `target`, `type`). When an exception is thrown, the JVM looks up the current frame's table; if no entry matches, it pops the frame and checks the caller's (stack unwinding).

## 5. `finally`

`finally` runs whether the `try` finishes normally, throws, or `return`s halfway. Use it for cleanup.

```java
try {
    step1();
    step2();        // may throw
    step3();
} catch (BusinessException e) {
    recover();
} finally {
    cleanup();      // (*)
}
afterAll();         // (**)
```

| Scenario | `step3` | `recover` | `cleanup` (*) | `afterAll` (**) |
| --- | --- | --- | --- | --- |
| No exception | runs | no | runs | runs |
| `step2` throws `BusinessException` | skipped | runs | runs | runs |
| `step2` throws something else (no matching catch) | skipped | no | **runs** | **no**: the exception goes to the caller |
| `recover()` itself throws | | | runs | no |

"`finally` always runs" has exceptions of its own: `System.exit()`, a JVM crash or `kill -9`, a thread stuck forever inside `try`, or a daemon thread when the JVM shuts down.

### A `finally` trap

:::pitfall[A `return` in `finally` swallows the exception from `try`]{level=mid}
```java
static int trap() {
    try {
        throw new IllegalStateException("boom");
    } finally {
        return 42;   // swallows the exception; the method returns 42
    }
}
```

A `return` (or `throw`) in `finally` **overrides** whatever the `try` produced. The original exception vanishes without a trace. Never `return` from `finally`.
:::

### try-with-resources (Java 7+)

:::tradeoff[try-with-resources vs closing resources by hand in `finally`]{level=mid}
Rather than closing resources by hand in `finally`, use try-with-resources with anything that implements `AutoCloseable`:

```java
try (var conn = dataSource.getConnection();
     var ps = conn.prepareStatement("SELECT name FROM users WHERE id = ?")) {
    ps.setLong(1, id);
    try (var rs = ps.executeQuery()) {
        return rs.next() ? rs.getString(1) : null;
    }
}
```

- Resources are closed in **reverse** order of opening.
- If both the body and `close()` throw, the body's exception is the primary one and the `close()` failure is attached via `getSuppressed()`. With a hand-written `finally`, the `close()` exception typically overwrites the original.
:::

## 6. When to use exceptions

- A method should throw when it **can't fulfill its contract** and the caller is the one with enough context to decide what to do.
- If a handler can't deal with it, it should **rethrow**, or wrap it in a more meaningful exception, but **always keep the cause**:

```java
try {
    paymentGateway.charge(order);
} catch (IOException e) {
    throw new PaymentUnavailableException("Gateway unreachable for order " + order.id(), e); // keep the cause
}
```

- **Don't** use exceptions for normal control flow (like using `NumberFormatException` to test whether a string is numeric in a hot loop). Creating an exception is expensive because `fillInStackTrace()` walks the whole stack.
- **Don't** swallow exceptions: `catch (Exception e) {}` is how you get bugs that take a whole day to find. At minimum, log with the stack trace, or rethrow.
- **Don't** catch `Throwable`/`Error` except at the outermost boundary (top-level handlers, frameworks).
- `InterruptedException`: if you catch it and don't rethrow, call `Thread.currentThread().interrupt()` to restore the interrupt flag.

### Going deeper: cost and performance

- Most of the cost of an exception is **capturing the stack trace** at construction, not the `throw`/`catch` itself. The deeper the stack (Spring + Hibernate easily hit 100+ frames), the more it costs.
- For high-frequency business exceptions that don't need a stack trace, use the `Throwable(String message, Throwable cause, boolean enableSuppression, boolean writableStackTrace)` constructor with `writableStackTrace = false`.
:::pitfall[`OmitStackTraceInFastThrow` strips the stack trace from production NPEs]{level=senior}
HotSpot's `-XX:+OmitStackTraceInFastThrow` (on by default): when the same `NullPointerException`/`ArithmeticException` is thrown repeatedly from the same JIT-compiled spot, the JVM reuses a preallocated instance **with no stack trace**. If your production logs show a bare `java.lang.NullPointerException` with no lines under it, this is why; find the first occurrence in the logs or turn the flag off while debugging.
:::
:::til[Helpful NullPointerExceptions (Java 14+)]{level=junior}
Java 14+ has **helpful NullPointerExceptions** (on by default since 15): the message tells you exactly what was null, e.g. `Cannot invoke "String.length()" because "user.name" is null`.
:::

### Checked exceptions and lambdas

`Function`, `Supplier` and friends don't declare `throws`, so a lambda can't throw a checked exception. The usual fixes: wrap it in an unchecked exception (`UncheckedIOException`) inside the lambda, or define your own functional interface with `throws`. This is one reason modern frameworks (Spring, Hibernate) moved almost entirely to unchecked exceptions.

## 7. Custom exceptions

Your own exception types let you tell apart:

- **System exceptions**: thrown by the platform, frameworks or libraries (DB timeouts, NPEs, I/O failures).
- **Business/custom exceptions**: thrown deliberately by your logic (email already registered, insufficient balance, order already cancelled).

A tidy design: one base exception carrying a stable **error code**, with the specific errors listed in an enum.

```java
public enum ErrorCode {
    USER_EMAIL_TAKEN(HttpStatus.CONFLICT, "The email is already registered"),
    USERNAME_TAKEN(HttpStatus.CONFLICT, "The username is already taken"),
    USER_NOT_FOUND(HttpStatus.NOT_FOUND, "User not found"),
    ORDER_ALREADY_PAID(HttpStatus.CONFLICT, "Order has already been paid"),
    VALIDATION_FAILED(HttpStatus.BAD_REQUEST, "Request is invalid"),
    INTERNAL(HttpStatus.INTERNAL_SERVER_ERROR, "Something went wrong");

    private final HttpStatus status;
    private final String defaultMessage;

    ErrorCode(HttpStatus status, String defaultMessage) {
        this.status = status;
        this.defaultMessage = defaultMessage;
    }
    public HttpStatus status() { return status; }
    public String defaultMessage() { return defaultMessage; }
}

public class BusinessException extends RuntimeException {
    private final ErrorCode code;

    public BusinessException(ErrorCode code) {
        super(code.defaultMessage());     // pass the message up to Throwable
        this.code = code;
    }
    public BusinessException(ErrorCode code, String detail) {
        super(detail);
        this.code = code;
    }
    public ErrorCode code() { return code; }
}
```

:::pitfall[A custom `message` field in an exception makes `getMessage()` return null]{level=mid}
A pattern you'll see in tutorials: declaring `private String message;` inside the exception class and assigning to it. That field **shadows** `Throwable`'s own `detailMessage`, so unless you also override `getMessage()`, `getMessage()` returns `null` and your logs have no message. Call `super(message)` instead.
:::

:::tradeoff[Should custom exceptions be checked or unchecked]{level=mid}
Make them **unchecked**. Business errors are usually handled in one central place (a global handler), and the layers in between do nothing with them. Checked exceptions would force every layer to declare `throws`, adding noise with no value.
:::

### Gotcha: `@Transactional` and checked exceptions

:::pitfall[`@Transactional` still commits when the method throws a checked exception]{level=mid}
By default, Spring only **rolls back** on `RuntimeException` or `Error`. If a `@Transactional` method throws a checked exception, the transaction still **commits**. Either use unchecked exceptions or declare `@Transactional(rollbackFor = Exception.class)`. This comes up in interviews all the time.
:::

## 8. Exceptions in Spring Boot

### The problem with try-catch everywhere

```java
@PostMapping("/users")
public ResponseEntity<?> create(@RequestBody CreateUserRequest req) {
    try {
        return ResponseEntity.ok(userService.create(req));
    } catch (BusinessException e) {
        return ResponseEntity.status(409).body(e.getMessage());
    } catch (Exception e) {
        log.error("create user failed", e);
        return ResponseEntity.status(500).body("error");
    }
}
```

Multiply that by 50 endpoints: duplicated code, everyone invents their own error format, logging gets forgotten, details leak. The fix: let controllers throw freely and handle everything in **one place**.

### `@ControllerAdvice` and `@ExceptionHandler`

- `@ExceptionHandler(X.class)`: a method that handles exceptions of type `X` (and its subclasses).
- `@ControllerAdvice`: marks a class whose handlers apply to **all** controllers. `@RestControllerAdvice` = `@ControllerAdvice` + `@ResponseBody`.

```mermaid
flowchart LR
  C[Client] --> DS[DispatcherServlet]
  DS --> Ctrl[Controller]
  Ctrl --> Svc[Service]
  Svc -- throw BusinessException --> Ctrl
  Ctrl -- exception escapes --> DS
  DS --> HER[ExceptionHandlerExceptionResolver]
  HER --> Adv["@RestControllerAdvice<br/>picks the closest @ExceptionHandler"]
  Adv -- ProblemDetail JSON --> C
```

Spring picks the handler whose exception type is the **closest match** in the inheritance tree (declaration order of methods doesn't matter). Handlers declared in the controller itself win over advice handlers. With multiple advice classes, `@Order` decides.

### ProblemDetail (RFC 9457)

Since Spring 6 / Spring Boot 3, Spring supports `ProblemDetail` out of the box: the standard error format from RFC 9457 (which supersedes RFC 7807), served as `application/problem+json`:

```json
{
  "type": "https://api.example.com/errors/user-email-taken",
  "title": "Conflict",
  "status": 409,
  "detail": "The email is already registered",
  "instance": "/api/users",
  "code": "USER_EMAIL_TAKEN",
  "traceId": "6f1c2a9e8b7d4c10"
}
```

The standard members are `type`, `title`, `status`, `detail` and `instance`; extension members like `code`, `traceId` and `errors` are allowed.

Set `spring.mvc.problemdetails.enabled=true` so Spring MVC's built-in exceptions (wrong method, missing parameter, malformed JSON body...) are rendered as `ProblemDetail` automatically. Or extend `ResponseEntityExceptionHandler` yourself.

```java
@RestControllerAdvice
@Slf4j
public class GlobalExceptionHandler extends ResponseEntityExceptionHandler {

    // 1. Business errors: "expected" failures, log at WARN/INFO, no stack trace needed
    @ExceptionHandler(BusinessException.class)
    ProblemDetail handleBusiness(BusinessException ex, HttpServletRequest req) {
        ErrorCode code = ex.code();
        log.info("Business error {} on {}: {}", code, req.getRequestURI(), ex.getMessage());
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(code.status(), ex.getMessage());
        pd.setType(URI.create("https://api.example.com/errors/" + code.name().toLowerCase().replace('_', '-')));
        pd.setProperty("code", code.name());
        return pd;
    }

    // 2. @RequestBody validation errors: override the hook ResponseEntityExceptionHandler provides
    @Override
    protected ResponseEntity<Object> handleMethodArgumentNotValid(
            MethodArgumentNotValidException ex, HttpHeaders headers,
            HttpStatusCode status, WebRequest request) {
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, "Request is invalid");
        pd.setProperty("code", ErrorCode.VALIDATION_FAILED.name());
        pd.setProperty("errors", ex.getBindingResult().getFieldErrors().stream()
                .map(fe -> Map.of("field", fe.getField(),
                                  "message", Objects.requireNonNullElse(fe.getDefaultMessage(), "invalid")))
                .toList());
        return ResponseEntity.badRequest().body(pd);
    }

    // 3. Last safety net: log at ERROR with the stack trace, DON'T send details to the client
    @ExceptionHandler(Exception.class)
    ProblemDetail handleUnknown(Exception ex, HttpServletRequest req) {
        log.error("Unhandled error on {} {}", req.getMethod(), req.getRequestURI(), ex);
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(
                HttpStatus.INTERNAL_SERVER_ERROR, "Something went wrong, please try again later");
        pd.setProperty("code", ErrorCode.INTERNAL.name());
        return pd;
    }
}
```

### Designing the error response

- **Don't send internal details to the client**: no stack traces, no SQL, no class names, no raw messages from system exceptions. That's free reconnaissance for an attacker (library versions, table structure). Details go to the logs; the client gets a safe message plus a **traceId** to correlate with those logs.
- **A stable error code** (`code`) so web and mobile clients can branch on logic instead of comparing message strings (messages change and get translated).
- **Semantically correct HTTP status**: 400 bad input, 401 not authenticated, 403 not allowed, 404 resource not found, 409 state conflict, 422 syntactically valid but violates business rules (team convention), 429 rate limited, 500 server error, 503 a dependency is down.
- **One format for the whole system**, including errors from filters and Spring Security (anything that fails before `DispatcherServlet` never reaches `@ControllerAdvice`; handle it with an `AuthenticationEntryPoint`, `AccessDeniedHandler` or the `/error` page).
- **Log at the right level**: 4xx are usually the client's fault, WARN/INFO is enough; 5xx get ERROR with a stack trace and should trigger alerts.
- Spring Boot defaults to `server.error.include-stacktrace=never` and `include-message=never`. Don't turn them on in production.

## 9. DTO validation

### The layers of a Spring Boot project

| Layer | Responsibility |
| --- | --- |
| Controller | Receives requests, maps endpoints, converts DTOs, calls services |
| DTO | Carries data between layers and over the API, keeps sensitive entity fields from leaking |
| Service | Business logic, transactions, calls repositories |
| Repository | Queries and modifies data |
| Entity | Maps to database tables |

Validation belongs at **several levels**: format checks at the boundary (DTO), business rules in the service, and database constraints (NOT NULL, UNIQUE, FK, CHECK) as the last line of defense.

### Bean Validation with `spring-boot-starter-validation`

```xml
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-validation</artifactId>
</dependency>
```

This starter brings in Hibernate Validator (the Jakarta Bean Validation implementation). Since Spring Boot 2.3 it is **no longer** included in `spring-boot-starter-web`, so you have to add it explicitly.

| Annotation | Checks |
| --- | --- |
| `@NotNull` | not null |
| `@NotEmpty` | not null and not empty (String, Collection, Map, array) |
| `@NotBlank` | String not null and containing at least one non-whitespace character |
| `@Null` | must be null (e.g. `id` on create) |
| `@Size(min, max)` | length of a String/Collection/Map/array |
| `@Min`, `@Max` | integer bounds |
| `@Positive`, `@PositiveOrZero`, `@Negative`, `@NegativeOrZero` | sign of a number |
| `@Digits(integer, fraction)` | number of integer/fraction digits |
| `@Pattern(regexp)` | matches a regex |
| `@Email` | email format |
| `@Past`, `@PastOrPresent`, `@Future`, `@FutureOrPresent` | date/time relative to now |
| `@AssertTrue`, `@AssertFalse` | boolean value |
| `@Valid` | cascade validation into **nested objects** |

:::pitfall[Most Bean Validation constraints treat null as valid]{level=junior}
An easy detail to miss: most constraints (`@Size`, `@Email`, `@Min`, `@Pattern`...) treat **null as valid**. `@Size(min = 10) String password` happily accepts `null`. Combine with `@NotNull`/`@NotBlank` when the field is required.
:::

```java
public record CreateUserRequest(
        @NotBlank @Size(max = 50) String username,
        @NotBlank @Size(min = 10, max = 72) String password,   // bcrypt only uses the first 72 bytes
        @NotBlank @Email String email,
        @NotNull @Past LocalDate birthDate,
        @Valid @NotNull AddressDto address,
        @Size(max = 5) List<@NotBlank String> tags                // validate each element
) {}
```

### Two ways to handle validation failures

**Option 1: a `BindingResult` parameter in the controller.** Put it right after the validated parameter. When it's present, Spring **does not throw**; the controller deals with the errors itself.

```java
@PostMapping("/users")
public ResponseEntity<?> create(@Valid @RequestBody CreateUserRequest req, BindingResult result) {
    if (result.hasErrors()) {
        Map<String, String> errors = result.getFieldErrors().stream()
                .collect(Collectors.toMap(FieldError::getField,
                        fe -> Objects.requireNonNullElse(fe.getDefaultMessage(), "invalid"),
                        (first, second) -> first));
        return ResponseEntity.badRequest().body(errors);
    }
    return ResponseEntity.status(HttpStatus.CREATED).body(userService.create(req));
}
```

:::tradeoff[`BindingResult` in the controller vs a global exception handler for validation errors]{level=mid}
**Option 1: a `BindingResult` parameter right after the `@Valid` parameter.** Spring doesn't throw; the controller handles the errors itself. Pro: per-endpoint customization. Con: repeated in every endpoint, the same problem as try-catch everywhere.

**Option 2: let the exception escape and handle it globally** (`@RestControllerAdvice`, overriding `handleMethodArgumentNotValid`). This should be your default.
:::

:::pitfall[Declaring `@ExceptionHandler(MethodArgumentNotValidException)` while extending `ResponseEntityExceptionHandler` fails as ambiguous]{level=mid}
The course material says to catch `BindException`. More precisely, `@Valid @RequestBody` makes Spring throw **`MethodArgumentNotValidException`**. Since Spring 5.3 it extends `BindException`, so a `BindException` handler still catches it, but if you extend `ResponseEntityExceptionHandler`, the base class already handles `MethodArgumentNotValidException`; declaring another `@ExceptionHandler` for the same type fails at startup with "Ambiguous @ExceptionHandler". Override `handleMethodArgumentNotValid` instead.
:::

### Validating `@PathVariable` and `@RequestParam`

Put the constraints directly on the parameters:

```java
@GetMapping("/users/{id}")
public UserResponse get(@PathVariable @Positive long id,
                        @RequestParam(defaultValue = "20") @Max(100) int size) { ... }
```

How this works depends on the version, which is why "same as DTOs" isn't the whole story:

| Version | Requirement | Exception on failure | Default response |
| --- | --- | --- | --- |
| Spring 6.0 and earlier | `@Validated` on the controller class (method validation through an AOP proxy) | `ConstraintViolationException` | **500** unless you handle it |
| Spring 6.1+ (Boot 3.2+) | Built-in method validation, no `@Validated` needed | `HandlerMethodValidationException` | 400 |

On the older setup, remember to add a handler that maps `ConstraintViolationException` to 400.

### Manual validation

Only write validation by hand when the library can't do it, e.g. you need to call another system, or look something up in the database (username already taken):

```java
@Transactional
public UserResponse create(CreateUserRequest req) {
    if (userRepository.existsByUsername(req.username())) {
        throw new BusinessException(ErrorCode.USERNAME_TAKEN);
    }
    try {
        return UserResponse.from(userRepository.saveAndFlush(User.from(req)));
    } catch (DataIntegrityViolationException e) {
        // Two concurrent requests can both pass the exists check: the UNIQUE constraint is the real guard
        throw new BusinessException(ErrorCode.USERNAME_TAKEN);
    }
}
```

Two things a senior engineer should spot:


:::pitfall[Checking "does it exist?" before inserting is a race condition]{level=senior}
**Check-then-act is a race condition**: two simultaneous requests both see `existsByUsername = false` and both insert. You need a **UNIQUE constraint** in the database and must map the violation (`DataIntegrityViolationException`) to 409. The `exists` check is only there to fail early with a nice message.
:::

- `@Valid` on a parameter of a **service method** does nothing by itself. The service class needs `@Validated` so Spring wraps it in a proxy that performs method validation (throwing `ConstraintViolationException`). And since it's a proxy, internal calls (`this.create(...)`) bypass validation.

You can also write your own constraints (an annotation meta-annotated with `@Constraint` plus a `ConstraintValidator` implementation) for reusable rules like `@StrongPassword` or `@VietnamPhone`, or class-level rules such as "`endDate` must be after `startDate`".

## Exercises

### Exercise 1: Fix the compile error

The task (paraphrased): a method takes an int and throws `new Exception("...")` when the value is below a threshold, with no declaration. Make it compile.

Cause: `Exception` is **checked**, and the method throws it without catching it or declaring `throws`.

```java
// Option 1: declare throws and push the responsibility to callers
public void check(int value) throws Exception {
    if (value < 40) {
        throw new Exception("value is too small");
    }
}

// Option 2 (preferred): this is bad input, so use an unchecked exception with the right meaning
public void check(int value) {
    if (value < 40) {
        throw new IllegalArgumentException("value must be >= 40, got " + value);
    }
}
```

Option 1 compiles, but `throws Exception` is far too broad and forces every caller to handle something vague. Option 2 says what actually happened: the caller passed a bad argument.

### Exercise 2: Which ones throw?

The task (paraphrased): six tiny `main` methods; predict which throw at runtime and explain why.

| Snippet | Result | Why |
| --- | --- | --- |
| Print `1 / 0` | `ArithmeticException: / by zero` | Integer division by zero |
| 5-element array, read `list[5]` | `ArrayIndexOutOfBoundsException` | Valid indexes are 0..4 |
| `"abc".charAt(3)` | `StringIndexOutOfBoundsException` | Valid indexes are 0..2 |
| `(String) new Object()` | `ClassCastException` | The object isn't really a String; the compiler allows it because it's a legal downcast |
| `Object o = null; o.toString()` | `NullPointerException` | Calling a method on null |
| Print `1.0 / 0` | **No** exception, prints `Infinity` | IEEE 754 floating point: division by zero gives `Infinity`/`NaN` |

The first five are all unchecked (`RuntimeException`), so the compiler doesn't make you declare them and they only show up at runtime.

### Exercise 3: The `finally` questions

Given `try { s1; s2; s3; } catch (Ex1 e) { s4; } finally { s5; } s6;` where `s2` may throw:

- No exception: `s1, s2, s3, s5, s6`.
- It throws `Ex1`: `s1, s2 (throws), s4, s5, s6`.
- It throws something else: `s1, s2 (throws), s5`, then the exception goes to the caller; `s6` does **not** run.

### Exercise 4: Validation in the pet project

The task (paraphrased): in the pet project, use the `spring-boot-starter-validation` annotations to validate client input, and demonstrate both ways of handling failures: `BindingResult` for about 10 APIs and `@ExceptionHandler` for the rest.

A suggested solution:

1. Create a `record` request DTO per endpoint with constraints like `CreateUserRequest` above; use `@Valid` for nested objects and list elements.
2. For the 10 `BindingResult` APIs, write one shared helper that turns a `BindingResult` into the same format the global handler uses, so the APIs don't each return something different.

```java
public final class ValidationErrors {
    private ValidationErrors() {}

    public static ResponseEntity<ProblemDetail> badRequest(BindingResult result) {
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, "Request is invalid");
        pd.setProperty("code", "VALIDATION_FAILED");
        pd.setProperty("errors", result.getFieldErrors().stream()
                .map(fe -> Map.of("field", fe.getField(),
                                  "message", Objects.requireNonNullElse(fe.getDefaultMessage(), "invalid")))
                .toList());
        return ResponseEntity.badRequest().body(pd);
    }
}
```

3. For the rest: just `@Valid @RequestBody` and let `GlobalExceptionHandler.handleMethodArgumentNotValid` deal with it. Add constraints to `@PathVariable`/`@RequestParam` and the matching handler (`HandlerMethodValidationException` or `ConstraintViolationException`, depending on version).
4. Write a `@WebMvcTest` for each style: send a body with a missing field and assert a 400 status and `errors[*].field`.

Once you've done both, you'll see for yourself why option 2 wins: lean controllers and one consistent error format.

## Interview questions

### Junior

:::interview[What's the difference between checked and unchecked exceptions?]{level=junior}
Checked exceptions (subclasses of `Exception` outside `RuntimeException`) are enforced by the compiler: catch them or declare them with `throws`. Unchecked ones (`RuntimeException`, `Error`) aren't. Checked is meant for recoverable external failures (I/O); unchecked for programming errors and contract violations.
:::

:::interview[How is `throw` different from `throws`?]{level=junior}
`throw` is a statement that throws an exception instance. `throws` is part of a method signature and declares which checked exceptions the method may throw, so callers handle them.
:::

:::interview[Does `finally` always run?]{level=junior}
Almost always, even when the `try` returns or throws. The exceptions: `System.exit()`, a JVM crash or kill, a thread stuck forever, or a daemon thread at JVM shutdown.
:::

:::interview[Why must a subclass catch come before its superclass?]{level=junior}
Catch blocks are checked top to bottom and only the first match runs. If the superclass came first, the subclass handler could never be reached, and the compiler reports it as unreachable.
:::

### Mid

:::interview[What problem does try-with-resources solve, and what is a suppressed exception?]{level=mid}
It closes `AutoCloseable` resources automatically in reverse order. If both the body and `close()` throw, the body's exception is primary and the `close()` failure is attached via `getSuppressed()`, instead of overwriting the original as often happens with a hand-written `finally`.
:::

:::interview[How does `@ControllerAdvice` work, and which handler wins when several match?]{level=mid}
The exception escapes the controller to `DispatcherServlet`, and `ExceptionHandlerExceptionResolver` handles it: it looks for an `@ExceptionHandler` in the controller first, then in advice classes (ordered by `@Order`). Within a class, the handler whose exception type is the closest match in the hierarchy wins.
:::

:::interview[Why shouldn't you return stack traces or system exception messages to clients?]{level=mid}
They leak internals (libraries, versions, DB structure, paths) to attackers, and technical messages mean nothing to users. Return a safe message, an error code and a traceId; keep the details in the logs.
:::

:::interview[What's the difference between `@Valid` and `@Validated`?]{level=mid}
`@Valid` is the standard Jakarta annotation; it triggers validation and cascades into nested objects. Spring's `@Validated` supports validation groups, and on a class it enables method validation through an AOP proxy (needed for services, and for simple controller parameters before Spring 6.1).
:::

:::interview[A `@Transactional` method throws a checked exception. Does it roll back?]{level=mid}
No. By default it only rolls back on `RuntimeException` and `Error`. Use `rollbackFor = Exception.class` or switch to unchecked exceptions.
:::

### Senior

:::interview[Are exceptions expensive? How would you optimize?]{level=senior}
The main cost is capturing the stack trace at construction (`fillInStackTrace`), proportional to stack depth. Don't use exceptions for frequent control flow; for high-volume business exceptions you can disable the stack trace with the `writableStackTrace=false` constructor. Also be aware that `OmitStackTraceInFastThrow` makes repeated NPEs lose their stack traces in logs.
:::

:::interview[How would you design error responses for a system with many services?]{level=senior}
One shared format (ProblemDetail, RFC 9457) with `type`, `title`, `status`, `detail`, plus a stable `code` for clients, a `traceId` for distributed log lookup and `errors` for field-level problems. Correct HTTP statuses. Filter and security errors use the same format. When calling other services, map their errors to your own instead of passing them through verbatim.
:::

:::interview[What's wrong with calling `existsByUsername` and then inserting?]{level=senior}
It's a check-then-act race: two concurrent requests can both pass the check. You need a UNIQUE constraint in the database and should catch `DataIntegrityViolationException` to return 409. The upfront check is only for failing early with a clear message.
:::

:::interview[Where does an exception thrown in an `@Async` method or an executor thread go?]{level=senior}
Not to the caller or to `@ControllerAdvice`. With `Future`/`CompletableFuture` it's wrapped and surfaces on `get()`/`join()` (as `ExecutionException`/`CompletionException`). For a `void` `@Async` method it goes to the `AsyncUncaughtExceptionHandler` (which just logs by default). For a plain thread, the `UncaughtExceptionHandler`. You have to handle it deliberately or it's lost.
:::

:::interview[When would you choose a checked exception in modern code?]{level=senior}
When the caller genuinely can and should recover, and forgetting to handle it is dangerous, e.g. in low-level libraries (I/O). In Spring applications, business errors are usually unchecked and handled centrally, because checked exceptions clutter every layer, don't work through lambdas/streams and don't trigger rollback by default.
:::

## Useful phrases for interviews

- "The compiler enforces a catch-or-declare rule for checked exceptions; unchecked ones are left to the developer."
- "I keep detection and handling separate: the service throws a domain exception, and a global handler turns it into an HTTP response."
- "When I wrap an exception, I always pass the original as the cause so we don't lose the stack trace."
- "We return a ProblemDetail with a stable error code and a trace ID, and we never expose stack traces to clients."
- "Bean Validation covers the format of the input, the service enforces business rules, and the database constraint is the final guarantee."
- "One thing that often surprises people is that `@Transactional` doesn't roll back on checked exceptions by default."
- "If we see a bare NullPointerException with no stack trace in production, I'd suspect OmitStackTraceInFastThrow."
- "The existence check is just for a friendly error; the unique index is what actually prevents duplicates under concurrency."

---

Notes based on the Fundamentals of Backend course (Ronin Engineer), rewritten in my own words.
