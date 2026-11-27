---
title: "Custom exceptions and centralized error handling in Spring Boot: @RestControllerAdvice, ProblemDetail, validation"
description: "Designing custom exceptions with error codes, why try-catch in every controller is a bad idea, @RestControllerAdvice and @ExceptionHandler, ProblemDetail (RFC 9457), designing error responses, and DTO validation with Bean Validation."
date: 2026-11-17
area: java-core
level: mid
kind: concept
series: backend-fundamentals
tags: [custom-exception, restcontrolleradvice, problem-detail, bean-validation, error-response]
---

> **Exceptions and error handling** series: [1. Exceptions in Java](/en/posts/exception-trong-java) · **2. Custom exceptions and error handling in Spring Boot**

[Part 1](/en/posts/exception-trong-java) covered exceptions in core Java. This post answers: which exception describes a business error, **where** you catch it, and what the client gets back; that is, custom exceptions with error codes, `@RestControllerAdvice`, `ProblemDetail` and Bean Validation.

:::summary
- Business errors are **unchecked** exceptions carrying a stable **error code** (an enum with HTTP status + message).
- Controllers don't try-catch; one `@RestControllerAdvice` maps exceptions to status, body and log level.
- Return `ProblemDetail` (RFC 9457): `type`, `title`, `status`, `detail` + `code`, `traceId`, `errors`.
- Never send stack traces, SQL or system exception messages; details go to logs, the client gets a traceId.
- Errors from filters/Spring Security never reach `@ControllerAdvice`: use `AuthenticationEntryPoint`, `AccessDeniedHandler`.
- Most Bean Validation constraints treat null as valid; add `@NotNull`/`@NotBlank`.
- #1 trap: `@Transactional` **still commits** on a checked exception; check-then-insert is a race, the UNIQUE constraint is the real guard.

**Picture it:** controllers are front-desk staff who just pass complaints upstairs; `@RestControllerAdvice` is the single customer-care office that answers them all with the same template.
:::

::::sheet
### Custom exceptions with error codes
Separate **business** errors (thrown on purpose) from system errors. The base exception is **unchecked** and carries a stable **error code** from an enum.

```java
public enum ErrorCode {
  USER_EMAIL_TAKEN(HttpStatus.CONFLICT,
      "The email is already registered"), ...
}
public class BusinessException
    extends RuntimeException {
  // call super(message), don't declare a message field
}
```

### Transactional and checked exceptions
By default Spring only **rolls back** on `RuntimeException` and `Error`. A `@Transactional` method throwing a checked exception still **commits**.

- Use unchecked exceptions for business errors
- Or `@Transactional(rollbackFor = Exception.class)`
- Checked forces `throws` on every layer, adding noise
- Rollback only undoes what lives in the database

### Handle errors in one place
Controllers and services just throw; one **@RestControllerAdvice** maps exceptions to status, body and log level. The **closest matching** exception type wins.

```mermaid
flowchart TD
  S["Service throws BusinessException"] --> C["Controller, no try-catch"]
  C --> D["DispatcherServlet"]
  D --> R["ExceptionHandlerExceptionResolver"]
  R --> A["@RestControllerAdvice picks a handler"]
  A --> P["ProblemDetail JSON"]
```

### ProblemDetail and safety
**ProblemDetail** (RFC 9457) is the standard error format: `type`, `title`, `status`, `detail`, plus `code`, `traceId`, `errors`. Never return stack traces or SQL.

| Error | Status | Log level |
| --- | --- | --- |
| Bad input | 400 | WARN/INFO |
| Not authenticated / not allowed | 401 / 403 | WARN/INFO |
| State conflict | 409 | WARN/INFO |
| Unexpected failure | 500 | ERROR + stack trace |

### Three layers of validation
The DTO checks form with **Bean Validation**, the service checks business rules, the DB is the last guard. Most constraints treat **null as valid**.

- `@Size(min = 10)` still lets `null` through: add `@NotBlank`
- Extending `ResponseEntityExceptionHandler`: override `handleMethodArgumentNotValid`
- Spring 6.1+: invalid simple params return 400 without `@Validated`
- `existsByUsername` then insert races; a UNIQUE constraint really stops it

### Remember
- Stable error codes for clients; messages may change.
- Errors from filters and Spring Security never reach `@ControllerAdvice`.
- The response traceId must match logs and tracing.
- The validation starter must be added separately since Boot 2.3.
### Interview points
- Does a checked exception roll back? → No; only `RuntimeException` and `Error`.
- Why not return stack traces? → They leak internals to attackers.
- Do Spring Security errors reach the advice? → No; use `AuthenticationEntryPoint`, `AccessDeniedHandler`.
### Common mistakes
- A catch-all `@ExceptionHandler(Exception.class)` swallowing `AccessDeniedException`, turning 403 into 500.
- Adding `@ExceptionHandler(MethodArgumentNotValidException)` too: Ambiguous error at startup.
- try-catch in 50 endpoints, each with its own error format.
::::

## 1. Custom exceptions

**Key idea:** one unchecked base exception carrying an error code from an enum, separating business errors from system errors.

| Kind | Thrown by | Examples |
| --- | --- | --- |
| **System exceptions** | The platform, frameworks, libraries | DB timeouts, NPEs, I/O failures |
| **Business/custom exceptions** | Your logic, deliberately | Email already registered, insufficient balance, order already cancelled |

The error code must be **stable**: clients branch on it, while messages may change or get translated.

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
`private String message;` **shadows** `Throwable`'s own `detailMessage`, so `getMessage()` returns `null`. Call `super(message)` instead.
:::

:::tradeoff[Should custom exceptions be checked or unchecked]{level=mid}
Make them **unchecked**: business errors are handled in one place (a global handler); checked exceptions force every layer to declare `throws` with no added value.
:::

:::pitfall[`@Transactional` still commits when the method throws a checked exception]{level=mid}
By default, Spring only **rolls back** on `RuntimeException` or `Error`. Use unchecked exceptions, or `@Transactional(rollbackFor = Exception.class)`.
:::

::::deep[Shadowed message, cause, serialVersionUID and rollback outside the database]
- A pattern you'll see in tutorials is declaring `private String message;` inside the exception class and assigning to it. Unless you also override `getMessage()`, your logs have no message.
- The layers in between do nothing with business errors, so checked exceptions are just noise. The code-design side of this question (why checked exceptions break Open-Closed, wrapping library exceptions at the boundary with their `cause`) is in [Clean code: error handling, boundaries and refactoring](/en/posts/clean-code-loi-boundary-va-refactor).
- Add a constructor that takes a `Throwable cause` (`super(message, cause)`). When you wrap an infrastructure failure (`SQLException`, `IOException`), the cause keeps the original stack trace. Without it the log tells you where it was thrown but not why.
- IDEs often warn about a missing `serialVersionUID`, because `Throwable` implements `Serializable`. Modern applications almost never send exceptions through Java serialization (API errors go out as JSON). Declaring `private static final long serialVersionUID = 1L;` or turning the warning off is all you need.
- Checked exceptions not rolling back comes up in interviews all the time.
- A rollback can only undo what lives in the database. A "save then publish" method (`repo.save(order); kafkaTemplate.send(...)`) can still drift: if the commit succeeds and the publish fails, other services never learn the order exists; if the publish goes out and the transaction rolls back, they learn about an order that doesn't exist. The fix with a transactional outbox is in the "dual write" pitfall of [Message brokers and how to choose one](/en/posts/message-broker-va-cach-chon).
::::

## 2. Exceptions in Spring Boot

**Key idea:** controllers and services just throw; one `@RestControllerAdvice` catches everything and returns the same `ProblemDetail` format, logged at the right level.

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

Multiply that by 50 endpoints: duplicated code, everyone's own format, forgotten logging, leaked details.

### `@ControllerAdvice` and `@ExceptionHandler`

`@ExceptionHandler(X.class)` handles `X` and its subclasses; `@ControllerAdvice` holds handlers that apply to **all** controllers (`@RestControllerAdvice` = `@ControllerAdvice` + `@ResponseBody`).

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

| Handler choice order | Rule |
| --- | --- |
| 1 | Handlers in the controller win over advice handlers |
| 2 | Several advice classes: `@Order` decides |
| 3 | Within a class: the **closest match** in the inheritance tree, not declaration order |

::::deep[The request path through DispatcherServlet]
The path a request takes through `DispatcherServlet`, where exceptions from handlers are passed to `@ControllerAdvice`, is in [Spring MVC: the path of a request through DispatcherServlet](/en/posts/spring-mvc-dispatcherservlet-va-view).
::::

### ProblemDetail (RFC 9457)

Since Spring 6 / Boot 3, `ProblemDetail` is built in (RFC 9457 supersedes RFC 7807), served as `application/problem+json`.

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

Standard members: `type`, `title`, `status`, `detail`, `instance`; you can add `code`, `traceId`, `errors`. The handler below has three layers: business errors, validation errors, safety net.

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

:::pitfall[A catch-all `@ExceptionHandler(Exception.class)` turns 403 into 500]{level=mid}
`@PreAuthorize` throws `AccessDeniedException` inside the controller call, and the `Exception` net swallows it and returns 500. Add handlers that re-throw (`throw ex`) `AccessDeniedException` and `AuthenticationException`.
:::

::::deep[problemdetails.enabled, Error vs OOMKilled, 401/403 from the filter chain]
- Set `spring.mvc.problemdetails.enabled=true` so Spring MVC's built-in exceptions (wrong method, missing parameter, malformed JSON body...) render as `ProblemDetail` automatically. Or extend `ResponseEntityExceptionHandler` yourself, as above.
- This net catches `Exception`, not `Error`: an `OutOfMemoryError` still flies past it. When a pod is `OOMKilled`, the kernel kills the process with SIGKILL, so no handler and no log line gets to run. How the two differ and how to size a JVM container's memory limit is in [Virtual memory, page cache and the JVM in containers](/en/posts/bo-nho-ao-page-cache-va-jvm).
- Re-throwing lets Spring Security answer 403/401. Conversely, 401/403 raised in the filter chain (missing token, URL rules) never reach `@ControllerAdvice` at all. The lab hit exactly this in [common Spring Boot errors](/en/posts/loi-thuong-gap-spring-boot-va-cach-debug).
::::

### Designing the error response

| Principle | What to do |
| --- | --- |
| **No internal details** | No stack traces, SQL, class names; the client gets a safe message + a **traceId** |
| **A stable error code** | `code` so web and mobile clients branch on logic, not message strings |
| **One format** | Including filter/Spring Security errors: `AuthenticationEntryPoint`, `AccessDeniedHandler`, the `/error` page |
| **Right log level** | 4xx: WARN/INFO; 5xx: ERROR with a stack trace and alerts |

Spring Boot defaults to `server.error.include-stacktrace=never` and `include-message=never`; don't turn them on in production.

| Status | When |
| --- | --- |
| 400 | bad input |
| 401 / 403 | not authenticated / not allowed |
| 404 | resource not found |
| 409 | state conflict |
| 422 | syntactically valid but violates business rules (team convention) |
| 429 | rate limited |
| 500 / 503 | server error / a dependency is down |

::::deep[Why no internal details, and the traceId matching logs and tracing]
- Stack traces, SQL and raw messages from system exceptions are free reconnaissance for an attacker (library versions, table structure). Details go to logs for correlation.
- Anything failing before `DispatcherServlet` never reaches `@ControllerAdvice`. 4xx are usually the client's fault.
- Leaking error details falls under A05 Security Misconfiguration in the OWASP Top 10; how the other items map to Spring Security is in [Web attacks and the OWASP Top 10](/en/posts/tan-cong-web-va-owasp-top-10).
- A `traceId` only helps if it matches the id in your logs and your tracing system. With the OpenTelemetry Java agent, `trace_id` is already in the MDC (the key-value map attached to the logging thread), so the handler just reads it or takes it from `Span.current()` instead of generating its own UUID.
- How the trace id travels between services in the `traceparent` header, and how to print it in logs, is covered in [Distributed tracing with OpenTelemetry](/en/posts/distributed-tracing-opentelemetry).
::::

## 3. DTO validation

**Key idea:** format on the DTO with Bean Validation, business rules in the service, database constraints as the last guard; let validation errors escape to the global handler.

| Level | Checks |
| --- | --- |
| **Boundary (DTO)** | Format, with annotations |
| **Service** | Business rules (is the username taken?) |
| **Database** | NOT NULL, UNIQUE, FK, CHECK |

::::deep[Record DTOs and responsibilities per layer]
Record DTOs, custom constraints and normalizing before the uniqueness check are in [DTOs, responses and validation for a REST API](/en/posts/dto-response-va-validation-rest-spring).

The layers of a Spring Boot project:

| Layer | Responsibility |
| --- | --- |
| Controller | Receives requests, maps endpoints, converts DTOs, calls services |
| DTO | Carries data between layers and over the API, keeps sensitive entity fields from leaking |
| Service | Business logic, transactions, calls repositories |
| Repository | Queries and modifies data |
| Entity | Maps to database tables |
::::

### Bean Validation with `spring-boot-starter-validation`

```xml
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-validation</artifactId>
</dependency>
```

Since Spring Boot 2.3 this starter is **no longer** included in `spring-boot-starter-web`. Most used: `@NotNull`, `@NotBlank`, `@Size`, `@Min`/`@Max`, `@Email`, `@Pattern`, `@Past`, and `@Valid` for nested objects.

:::pitfall[Most Bean Validation constraints treat null as valid]{level=junior}
`@Size(min = 10) String password` happily accepts `null`. Combine with `@NotNull`/`@NotBlank` when the field is required.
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

::::deep[Full table of Bean Validation annotations and ReDoS with @Pattern]
The starter brings in Hibernate Validator (the implementation of Jakarta Bean Validation, the standard set of annotations for declaring validity rules). Constraints that treat null as valid include `@Size`, `@Email`, `@Min`, `@Pattern`...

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

`@Pattern` runs `java.util.regex` on user input, and Java regexes have no timeout: an ambiguous pattern is a ReDoS hole (a regex that runs for ages on crafted input). An `@Size` next to it doesn't help, because Bean Validation doesn't guarantee constraint order.
::::

### Two ways to handle validation failures

**Option 1:** a `BindingResult` parameter right after the validated parameter; Spring **does not throw**, the controller deals with the errors itself.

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

**Option 2:** let the exception escape to the global handler (override `handleMethodArgumentNotValid` as in section 2).

:::tradeoff[`BindingResult` in the controller vs a global exception handler for validation errors]{level=mid}
**`BindingResult`:** per-endpoint customization, but repeated in every endpoint like try-catch.

**Global handler:** lean controllers, one consistent format; your default.
:::

:::pitfall[Declaring `@ExceptionHandler(MethodArgumentNotValidException)` while extending `ResponseEntityExceptionHandler` fails as ambiguous]{level=mid}
The base class already handles this exception; declaring another fails at startup with "Ambiguous @ExceptionHandler". Override `handleMethodArgumentNotValid` instead.
:::

::::deep[BindException and MethodArgumentNotValidException]
A common tip is to catch `BindException`. More precisely, `@Valid @RequestBody` makes Spring throw **`MethodArgumentNotValidException`**; since Spring 5.3 it extends `BindException`, so a `BindException` handler still catches it.
::::

### Validating `@PathVariable` and `@RequestParam`

```java
@GetMapping("/users/{id}")
public UserResponse get(@PathVariable @Positive long id,
                        @RequestParam(defaultValue = "20") @Max(100) int size) { ... }
```

| Version | Requirement | Exception on failure | Default response |
| --- | --- | --- | --- |
| Spring 6.0 and earlier | `@Validated` on the controller class (AOP proxy) | `ConstraintViolationException` | **500** unless you handle it |
| Spring 6.1+ (Boot 3.2+) | Built-in, no `@Validated` needed | `HandlerMethodValidationException` | 400 |

On the older setup, add a handler mapping `ConstraintViolationException` to 400.

::::deep[Parameter constraints differ by version]
Put the constraints directly on the parameters. How this works depends on the version, so "same as DTOs" isn't the whole story; Spring 6.0 and earlier do method validation through an AOP proxy.
::::

### Manual validation

Only write it by hand when the library can't: calling another system, or a database lookup.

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

:::pitfall[Checking "does it exist?" before inserting is a race condition]{level=senior}
Two requests both see `existsByUsername = false` and both insert. You need a **UNIQUE constraint** and must map `DataIntegrityViolationException` to 409; the `exists` check only fails early.
:::

:::pitfall[`@Valid` on a service method does nothing by itself]{level=senior}
The service class needs `@Validated` so Spring wraps it in a proxy; internal calls (`this.create(...)`) bypass validation.
:::

::::deep[Method validation in services and custom constraints]
- Check-then-act is a race condition: two simultaneous requests both pass the check.
- `@Valid` on a parameter of a **service method** throws `ConstraintViolationException` on failure.
- You can also write your own constraints (an annotation meta-annotated with `@Constraint` plus a `ConstraintValidator` implementation) for reusable rules like `@StrongPassword` or `@VietnamPhone`, or class-level rules such as "`endDate` must be after `startDate`".
::::

## Exercises

### Exercise 1: A bank account with checked and unchecked custom exceptions

The task: write a program that opens a bank account and then withdraws money. You need two custom exceptions:

- a **checked** one for withdrawing more than the balance;
- an **unchecked** one for a password shorter than 6 characters.

A `BankAccount` class holds a username, a password and a balance; its constructor checks the password, and `withdraw(amount)` checks the balance, subtracts the amount and prints what's left. `main` reads the username, password, starting balance and amount, catches both exceptions, and always prints "Transaction finished." at the end.

The task calls the checked exception `NegativeBalanceException`; I renamed it `InsufficientBalanceException`, because the balance never goes negative: what's missing is money. An exception's name should say what actually happened.

::::deep[Solution to Exercise 1: code, output and what a senior would improve]
```java
import java.util.Scanner;

public class BankApp {

    // Checked: callers must handle it, because overdrawing is an expected business case
    static class InsufficientBalanceException extends Exception {
        private final double balance;
        private final double requested;

        InsufficientBalanceException(double balance, double requested) {
            super("Not enough balance to withdraw: balance " + balance + ", requested " + requested);
            this.balance = balance;
            this.requested = requested;
        }

        double shortfall() { return requested - balance; }
    }

    // Unchecked: bad input, so it extends IllegalArgumentException
    static class WeakPasswordException extends IllegalArgumentException {
        WeakPasswordException(int minLength) {
            super("Password must be at least " + minLength + " characters long.");
        }
    }

    static class BankAccount {
        static final int MIN_PASSWORD_LENGTH = 6;

        private final String username;
        private final String password;   // demo only; a real app stores a hash
        private double balance;

        BankAccount(String username, String password, double balance) {
            if (password == null || password.length() < MIN_PASSWORD_LENGTH) {
                throw new WeakPasswordException(MIN_PASSWORD_LENGTH);
            }
            if (balance < 0) {
                throw new IllegalArgumentException("Initial balance must not be negative: " + balance);
            }
            this.username = username;
            this.password = password;
            this.balance = balance;
        }

        void withdraw(double amount) throws InsufficientBalanceException {
            if (amount <= 0) {
                throw new IllegalArgumentException("Withdrawal amount must be positive: " + amount);
            }
            if (amount > balance) {
                throw new InsufficientBalanceException(balance, amount);
            }
            balance -= amount;
            System.out.println("Withdrawal successful. Remaining balance: " + balance);
        }

        double balance() { return balance; }
    }

    public static void main(String[] args) {
        Scanner in = new Scanner(System.in);
        try {
            System.out.print("Username: ");
            String username = in.nextLine().trim();
            System.out.print("Password: ");
            String password = in.nextLine();
            System.out.print("Initial balance: ");
            double balance = Double.parseDouble(in.nextLine().trim());
            System.out.print("Amount to withdraw: ");
            double amount = Double.parseDouble(in.nextLine().trim());

            BankAccount account = new BankAccount(username, password, balance);
            account.withdraw(amount);
        } catch (WeakPasswordException e) {
            System.out.println("WeakPasswordException: " + e.getMessage());
        } catch (InsufficientBalanceException e) {
            System.out.println("InsufficientBalanceException: " + e.getMessage()
                    + " (short by " + e.shortfall() + ")");
        } catch (NumberFormatException e) {
            System.out.println("Invalid number: " + e.getMessage());
        } catch (IllegalArgumentException e) {
            System.out.println("Invalid input: " + e.getMessage());
        } finally {
            System.out.println("Transaction finished.");
        }
    }
}
```

The three cases from the task, run on JDK 21 (`java BankApp.java`):

```text
Username: vinhnq
Password: 123456
Initial balance: 5000
Amount to withdraw: 3000
Withdrawal successful. Remaining balance: 2000.0
Transaction finished.

Username: vinhnq
Password: 123
Initial balance: 5000
Amount to withdraw: 3000
WeakPasswordException: Password must be at least 6 characters long.
Transaction finished.

Username: vinhnq
Password: 123456
Initial balance: 2000
Amount to withdraw: 3000
InsufficientBalanceException: Not enough balance to withdraw: balance 2000.0, requested 3000.0 (short by 1000.0)
Transaction finished.
```

Two cases the task doesn't mention: a balance of `abc` prints `Invalid number: For input string: "abc"`; withdrawing `-5` prints `Invalid input: Withdrawal amount must be positive: -5.0`. Both still end with "Transaction finished.".

**Notes:**

- `InsufficientBalanceException extends Exception` is checked: `withdraw` has to declare `throws`, and `main` won't compile if it forgets to catch it. The exception carries `balance` and `requested`, so the caller can compute the shortfall (`shortfall()`) instead of parsing the message.
- `WeakPasswordException extends IllegalArgumentException`: still unchecked (`IllegalArgumentException` is a `RuntimeException`) and it means exactly "bad input"; code that already catches `IllegalArgumentException` handles it too.
- Catch order: `WeakPasswordException` and `NumberFormatException` both extend `IllegalArgumentException`, so they must come **before** it, or the compiler complains the exception "has already been caught".
- If the constructor throws, no object is created, so a `BankAccount` with a weak password or a negative balance can never exist. That's how a class protects its own **invariants** (things that are always true about the object).
- `finally` prints "Transaction finished." in every case, even when the user types a bad number.

**What a senior would improve:**

- **Never use `double` for money**: `0.1 + 0.2` gives `0.30000000000000004`. Use `BigDecimal` (compare with `compareTo`, not `equals`) or a `long` in the smallest unit (cents).
- **Don't keep the password in plain text**: store only a hash (BCrypt, Argon2). The length rule belongs to input validation (`@Size(min = ...)` on the DTO, see section 3), not to the account object.
- **Checked or unchecked**: in a Spring application, "insufficient balance" is usually an unchecked `BusinessException` with an error code (`INSUFFICIENT_BALANCE`, returned as 409 or 422), handled by the global handler. A checked exception fits this exercise because it makes you see the catch-or-declare rule in action.
- **Concurrency**: two withdrawals at the same moment can both pass the balance check (check-then-act) and both subtract. Inside one JVM you need a lock; with several instances, let the database enforce it: `UPDATE account SET balance = balance - ? WHERE id = ? AND balance >= ?` and check the affected row count (see [race conditions](/en/posts/race-condition-volatile-deadlock)).
- Add a `cause` constructor to the exceptions, and write unit tests for all three branches (success, weak password, insufficient balance) instead of testing by hand.
::::

### Exercise 2: Validation in the pet project

The task: in the pet project, use the `spring-boot-starter-validation` annotations to validate client input, and demonstrate both ways of handling failures: `BindingResult` for about 10 APIs and `@ExceptionHandler` for the rest.

::::deep[Solution to Exercise 2: a shared helper and tests]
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

Once you've done both, you'll see why option 2 wins: lean controllers and one consistent error format.
::::

## Remember

- [ ] Business errors are unchecked and carry a stable error code.
- [ ] `@Transactional` only rolls back on `RuntimeException`/`Error`; change it with `rollbackFor`.
- [ ] Exceptions travel from the service to `@RestControllerAdvice`; filter/Spring Security errors don't.
- [ ] The members of `ProblemDetail`, and what never goes to the client.
- [ ] Constraints treat null as valid; add `@NotNull`/`@NotBlank`.
- [ ] `existsByUsername` then insert is a race; the UNIQUE constraint is the real guard.

## Useful phrases for interviews

- "I keep detection and handling separate: the service throws a domain exception, and a global handler turns it into an HTTP response."
- "We return a ProblemDetail with a stable error code and a trace ID, and we never expose stack traces to clients."
- "Bean Validation covers the format of the input, the service enforces business rules, and the database constraint is the final guarantee."
- "One thing that often surprises people is that `@Transactional` doesn't roll back on checked exceptions by default."
- "The existence check is just for a friendly error; the unique index is what actually prevents duplicates under concurrency."
- "Business errors are logged at WARN without a stack trace; unexpected ones are logged at ERROR and raise an alert."
- "Errors from filters and Spring Security never reach the controller advice, so we render them in the same format with an entry point and an access-denied handler."
- "Clients should branch on a stable error code, never on the message text."
- "Since Spring 6.1, validation of controller method parameters is built in and fails with a 400 instead of a 500."
