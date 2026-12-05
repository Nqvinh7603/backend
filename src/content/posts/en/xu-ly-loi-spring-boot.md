---
title: "Custom exceptions and centralized error handling in Spring Boot: @RestControllerAdvice, ProblemDetail, validation"
description: "Designing custom exceptions with error codes, why try-catch in every controller is a bad idea, @RestControllerAdvice and @ExceptionHandler, ProblemDetail (RFC 9457), designing error responses, and DTO validation with Bean Validation."
date: 2026-11-17
area: java-core
level: mid
access: free
kind: concept
series: backend-fundamentals
tags: [custom-exception, restcontrolleradvice, problem-detail, bean-validation, error-response]
---

> **Exceptions and error handling** series: [1. Exceptions in Java](/en/posts/exception-trong-java) · **2. Custom exceptions and error handling in Spring Boot**

[Part 1](/en/posts/exception-trong-java) covered exceptions in core Java. This post answers: which exception describes a business error, **where** you catch it, and what the client gets back; that is, custom exceptions with error codes, `@RestControllerAdvice`, `ProblemDetail` and Bean Validation.

:::summary
```mermaid
flowchart LR
  C["Client"] --> DS["DispatcherServlet"]
  DS --> Ctrl["Controller: no try-catch"]
  Ctrl --> Svc["Service: throws BusinessException"]
  Svc -.->|"exception"| ADV["@RestControllerAdvice"]
  ADV --> PD["ProblemDetail + code + traceId"]
  F["Filters / Spring Security"] -.->|"bypass the advice"| EP["EntryPoint, AccessDeniedHandler"]
```

- Business errors are **unchecked** exceptions carrying a stable **error code** (an enum with HTTP status + message).
- Controllers don't try-catch; one **`@RestControllerAdvice`** maps exceptions to status, body and log level.
- Return **`ProblemDetail`** (RFC 9457); never stack traces or SQL; the client gets a `traceId`.
- Most Bean Validation constraints **treat null as valid**; add `@NotNull`/`@NotBlank`.
- `@Transactional` **still commits** on checked exceptions; check-then-insert races, and only a UNIQUE constraint truly blocks it.

**Read on if:** your API returns errors in a different shape everywhere, or you are about to review an AI-written global handler.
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

## 1. The problem

50 endpoints, each with its own try-catch: some return `{"error": "..."}`, some a plain string, and one returns `e.getMessage()` verbatim, SQL and table names included. The mobile app compares message strings to detect "email taken", and breaks when the backend fixes a typo.

## 2. Key idea

The controller is a front-desk clerk who only passes complaints upward; `@RestControllerAdvice` is the single customer-care office answering in one template. Error codes must be **stable**: clients branch on them, while messages may change or be translated.

| Kind | Thrown by | Examples | Log |
| --- | --- | --- | --- |
| Business exception | your logic, on purpose | email taken, insufficient balance | WARN/INFO |
| System exception | frameworks, libraries, infrastructure | DB timeout, NPE | ERROR + stack trace + alert |

| Status | When |
| --- | --- |
| 400 | invalid data |
| 401 / 403 | not authenticated / not permitted |
| 404 / 409 | resource missing / state conflict |
| 422 | well-formed but violates business rules (team choice) |
| 500 / 503 | server error / an external dependency is down |

### 2.1 Common traps

| Trap | Effect | Fix |
| --- | --- | --- |
| Checked custom exceptions | `@Transactional` **commits** on error | unchecked, or `rollbackFor = Exception.class` |
| Declaring `private String message` in the exception | shadows `Throwable`'s field, `getMessage()` returns `null` | call `super(message)` |
| A catch-all `@ExceptionHandler(Exception.class)` | swallows `@PreAuthorize`'s `AccessDeniedException`, turning 403 into 500 | a handler that rethrows security errors |
| `@Size(min = 10)` without `@NotBlank` | `null` passes | add `@NotNull`/`@NotBlank` |
| `existsByUsername` then insert | two concurrent requests both pass | a UNIQUE constraint, mapping `DataIntegrityViolationException` to 409 |

401/403 raised in the filter chain (missing token, URL rules) never reach `@ControllerAdvice`: write an `AuthenticationEntryPoint` and `AccessDeniedHandler` returning the same format.

## 3. In Java

```java
public enum ErrorCode {
    USER_EMAIL_TAKEN(HttpStatus.CONFLICT, "The email is already registered"),
    USER_NOT_FOUND(HttpStatus.NOT_FOUND, "User not found");
    final HttpStatus status; final String message;
    ErrorCode(HttpStatus s, String m) { status = s; message = m; }
}

public class BusinessException extends RuntimeException {    // unchecked: rolls back by default
    final ErrorCode code;
    public BusinessException(ErrorCode code) { super(code.message); this.code = code; }
}

@RestControllerAdvice
class GlobalExceptionHandler extends ResponseEntityExceptionHandler {
    @ExceptionHandler(BusinessException.class)
    ProblemDetail business(BusinessException e) {
        ProblemDetail p = ProblemDetail.forStatusAndDetail(e.code.status, e.getMessage());
        p.setProperty("code", e.code.name());                  // clients branch on code
        p.setProperty("traceId", Span.current().getSpanContext().getTraceId());
        return p;                                              // application/problem+json
    }
}
// 409 {"title":"Conflict","detail":"The email is already registered","code":"USER_EMAIL_TAKEN",...}
```

Validation errors: override `handleMethodArgumentNotValid` (declaring another `@ExceptionHandler` for it fails startup as Ambiguous). Since Spring 6.1, constraints on `@PathVariable`/`@RequestParam` run built in and throw `HandlerMethodValidationException` (400). Other languages: NestJS has exception filters; ASP.NET Core ships `ProblemDetails`.

::::deep[Where to validate]
| Layer | Checks |
| --- | --- |
| DTO (Bean Validation) | shape: `@NotBlank`, `@Size`, `@Email`, `@Pattern`, `@Valid` for nested objects |
| Service | business rules: is the username taken? |
| Database | NOT NULL, UNIQUE, FK, CHECK: the last line of defense |

`spring-boot-starter-validation` hasn't been bundled with `starter-web` since Boot 2.3. `@Valid` on service method parameters needs `@Validated` on the class for a proxy; internal calls (`this.create(...)`) skip validation. A `BindingResult` in the controller allows per-endpoint tweaks but repeats like try-catch; by default, let errors flow to the global handler.
::::

## 4. Working with AI

**Give the AI:** an error-code enum from the business error list, the global handler, `@WebMvcTest` tests for each error code.

**Check in AI-written code:**

- [ ] No try-catch in controllers to build error responses by hand.
- [ ] Error responses contain no stack traces, SQL or class names; they carry `code` and `traceId`.
- [ ] Custom exceptions are unchecked and call `super(message)` (and `super(message, cause)`).
- [ ] The `Exception.class` catch-all doesn't swallow `AccessDeniedException`/`AuthenticationException`.
- [ ] Every "create if missing" has a UNIQUE constraint in the DB.

## 5. Exercises

### Exercise 1: A bank account

Write `BankAccount` (username, password, balance) with two custom exceptions: a **checked** one when withdrawing more than the balance, an **unchecked** one when the password is shorter than 6 characters. `main` catches both and always prints "Transaction finished." The task calls the checked exception `NegativeBalanceException`; is that a good name?

::::deep[Solution to Exercise 1]
- `InvalidPasswordException extends RuntimeException`: thrown in the constructor; the caller passed bad input.
- `InsufficientBalanceException extends Exception`: thrown in `withdraw(amount)` when `amount > balance`; the caller must handle it (e.g. ask for another amount).
- `main`: `try { ... } catch (InsufficientBalanceException e) { ... } catch (InvalidPasswordException e) { ... } finally { System.out.println("Transaction finished."); }`.
- The name: the balance never goes negative; what's missing is money, so `InsufficientBalanceException` is more accurate. Also check `amount <= 0` (`IllegalArgumentException`) and use `BigDecimal` for money.
- In Spring, both become unchecked `BusinessException`s with error codes, so `@Transactional` rolls back and the global handler returns 409/400.
::::

### Exercise 2: An AI-written handler

The AI adds `@ExceptionHandler(Exception.class) ProblemDetail all(Exception e) { return ProblemDetail.forStatusAndDetail(INTERNAL_SERVER_ERROR, e.getMessage()); }` to the advice, described as "catches everything, clients always get JSON". Afterwards a `@PreAuthorize` endpoint returns 500 for users lacking permission, and a DB error returns the SQL. How do you fix it?

::::deep[Solution to Exercise 2]
- **403 becomes 500**: `@PreAuthorize` throws `AccessDeniedException` inside the controller call, and the catch-all swallows it. Add handlers for `AccessDeniedException` and `AuthenticationException` that rethrow (`throw e`) so Spring Security returns 403/401.
- **Leaked SQL**: a system exception's `e.getMessage()` contains internals. The catch-all returns a generic message ("Internal error") plus `traceId`; the details and stack trace go to an ERROR log.
- Tests: a `@WebMvcTest` with an unauthorized user expecting 403; a simulated `DataAccessException` expecting a body without `select`.
::::

## Summary

- Business errors are unchecked and carry stable error codes.
- One `@RestControllerAdvice` returns `ProblemDetail`; controllers don't try-catch.
- Never return stack traces or SQL; clients get `code` and `traceId`.
- Filter and Spring Security errors need their own entry points.
- Constraints treat null as valid; a UNIQUE constraint is what truly stops races.

Read more: [DTOs, responses and validation for REST APIs](/en/posts/dto-response-va-validation-rest-spring).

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
