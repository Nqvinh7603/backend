---
title: "Custom exceptions and centralized error handling in Spring Boot: @RestControllerAdvice, ProblemDetail, validation"
description: "The backend fixes the spelling of an error message, and the Log in button disappears from the app. How to keep that from happening: a code for every error, a single place that answers for all 50 endpoints, and bad data stopped at the door."
date: 2026-11-17
area: spring
level: mid
access: free
kind: concept
series: backend-fundamentals
tags: [custom-exception, restcontrolleradvice, problem-detail, bean-validation, error-response]
---

> **Exceptions and error handling** series: [1. Exceptions in Java](/en/posts/exception-trong-java) · **2. Custom exceptions and error handling in Spring Boot**

:::summary
The service throws an exception that carries a fixed error code, controllers catch nothing, and one `@RestControllerAdvice` class turns every exception into a response of the same shape. The app relies on the code, so you are free to change the wording at any time. For errors nobody planned for, return a general sentence and an id for finding the log.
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

The sign-up screen of a phone app has a small detail: when the email is already in use, it shows a "Log in" button. The backend only returns `{"error": "Email alredy exists"}`, so the app has to compare that sentence letter by letter. One day somebody on the backend corrects the spelling, and the button is gone.

Open the backend code and there are 50 endpoints (addresses the app calls), each with its own `try/catch`. Some return JSON, some a plain string. One returns `e.getMessage()` as it is, complete with the SQL statement and the table name.

## A code for every error

The app needs something that doesn't change. So every business error, meaning one that comes from your own rules, like "email in use" or "not enough balance", gets a code. An exception carries it:

```java
public enum ErrorCode {
    USER_EMAIL_TAKEN(HttpStatus.CONFLICT, "The email is already registered"),
    USER_NOT_FOUND(HttpStatus.NOT_FOUND, "User not found");
    final HttpStatus status; final String message;
    ErrorCode(HttpStatus s, String m) { status = s; message = m; }
}

public class BusinessException extends RuntimeException {
    final ErrorCode code;
    public BusinessException(ErrorCode code) { super(code.message); this.code = code; }
}
```

The app compares `USER_EMAIL_TAKEN`, and you can reword or translate the sentence as you like. Each code comes with an HTTP status, the number that says how the request went: `CONFLICT` is 409, the data clashes with something that already exists. `NOT_FOUND` is 404. When the service finds a duplicate email, it only has to write `throw new BusinessException(ErrorCode.USER_EMAIL_TAKEN)`.

I extend `RuntimeException`, the group of exceptions that Java doesn't force you to declare ([part 1](https://steelreed.com/en/posts/exception-trong-java/) covers the two groups). It saves the methods in between from writing `throws`. The weightier reason is `@Transactional`: by default Spring only rolls back, meaning it undoes what was just written to the database, for a `RuntimeException` or an `Error`. Extend `Exception` and the error is reported while the half-finished data is still saved. The message goes through `super(...)`; forget that and `getMessage()` returns `null`.

## One place that answers for all 50 endpoints

Now delete every `try/catch` in the controllers. When an exception leaves a controller, Spring looks for the class marked `@RestControllerAdvice` and calls the method that accepts that kind of exception:

```java
@RestControllerAdvice
class GlobalExceptionHandler extends ResponseEntityExceptionHandler {
    @ExceptionHandler(BusinessException.class)
    ProblemDetail business(BusinessException e) {
        ProblemDetail p = ProblemDetail.forStatusAndDetail(e.code.status, e.getMessage());
        p.setProperty("code", e.code.name());
        p.setProperty("traceId", Span.current().getSpanContext().getTraceId());
        return p;
    }
}
// 409 {"title":"Conflict","detail":"The email is already registered","code":"USER_EMAIL_TAKEN",...}
```

`ProblemDetail` is Spring's ready-made class for the standard error format, RFC 9457. I use it as it is and don't invent my own. The `traceId` identifies a single request: when a customer reads it to you, you can find the right part of the log. That line needs OpenTelemetry in your app; leave it out until you have it.

```mermaid
flowchart LR
  C["Client"] --> DS["DispatcherServlet"]
  DS --> Ctrl["Controller: no try-catch"]
  Ctrl --> Svc["Service: throws BusinessException"]
  Svc -.->|"exception"| ADV["@RestControllerAdvice"]
  ADV --> PD["ProblemDetail + code + traceId"]
  F["Filters / Spring Security"] -.->|"bypass the advice"| EP["EntryPoint, AccessDeniedHandler"]
```

In the diagram, `DispatcherServlet` is the door through which every Spring MVC request enters. The bottom branch is the one people forget. A request without a token is stopped by Spring Security in a filter, a layer in front of the controllers, so it never reaches the class we just wrote. If you want 401 (not logged in) and 403 (not allowed) from there to look the same, add an `AuthenticationEntryPoint` and an `AccessDeniedHandler`.

That leaves the errors nobody planned for, like a lost database connection or a `NullPointerException`. For those, return 500 with a general sentence and the `traceId`, and write the original message and the stack trace to the log at level ERROR. Business errors only need INFO or WARN, since nobody has to get up at night because a customer typed an email that is taken. This catch-all method is easy to get wrong, and Exercise 2 is one that did.

## Stop bad data at the door

A blank email or a three-character password doesn't need to reach the service. Add `spring-boot-starter-validation` to the project and write the conditions on the class that receives the data:

```java
record RegisterRequest(
    @NotBlank @Email String email,
    @NotBlank @Size(min = 10) String password) {}

@PostMapping("/users")
UserResponse register(@Valid @RequestBody RegisterRequest request) {
    return userService.register(request);
}
```

`@Valid` is the word that tells Spring to check; without it the conditions are just decoration. The most common stumble is `null`: `@Size(min = 10)` on its own still lets `null` through, because most conditions only look at a value when there is one. To make a field required, add `@NotBlank` or `@NotNull`.

When the data is wrong the customer gets a 400, because the class in the previous section extends `ResponseEntityExceptionHandler`. To also return the list of fields that failed, override `handleMethodArgumentNotValid`. If you write another `@ExceptionHandler` for `MethodArgumentNotValidException` instead, the app won't start: Spring reports it as Ambiguous because two methods accept the same exception.

"Is anyone using this email yet" is a question only the database can answer. Checking `existsByEmail` and then saving leaves a gap: two requests that arrive together both see that nobody has it, and both save. Only a UNIQUE constraint on the email column is certain to stop that. Spring then throws a `DataIntegrityViolationException`, you turn it into `USER_EMAIL_TAKEN`, and the button in the app still shows up.

DTOs and the response format for the whole API have [a post of their own](https://steelreed.com/en/posts/dto-response-va-validation-rest-spring/).

## Exercises

### Exercise 1: A bank account

Write a class `BankAccount` with a username, password and balance, plus two exceptions of your own: a checked one (Java forces you to handle it) for withdrawing more than the balance, and an unchecked one for a password shorter than 6 characters. `main` catches both and always prints "Transaction finished." The assignment calls the first exception `NegativeBalanceException`. Would you keep that name?

::::deep[Solution to Exercise 1]
`InvalidPasswordException extends RuntimeException`, thrown in the constructor, because the caller passed bad data.

`InsufficientBalanceException extends Exception`, thrown in `withdraw(amount)` when `amount > balance`. The caller has to think about this case, for example by asking for another amount. `withdraw` should also refuse amounts of 0 or less with an `IllegalArgumentException`, and the money belongs in a `BigDecimal`.

`main` has one `try`, two `catch` blocks, and "Transaction finished." in a `finally` so it is printed either way.

`NegativeBalanceException` doesn't describe what happened, because the balance was never negative; there just wasn't enough money. In a Spring app I would turn both into a `BusinessException` with a code, so that `@Transactional` can undo what was written.
::::

### Exercise 2: The method that catches everything

An AI adds this method to `GlobalExceptionHandler` with the note "catches every error, the client always gets JSON":

```java
@ExceptionHandler(Exception.class)
ProblemDetail all(Exception e) {
    return ProblemDetail.forStatusAndDetail(HttpStatus.INTERNAL_SERVER_ERROR, e.getMessage());
}
```

Since then, an endpoint with `@PreAuthorize` (check permission before running) returns 500 when the customer lacks permission, and a database error returns the whole SQL statement. How do you fix it?

::::deep[Solution to Exercise 2]
`@PreAuthorize` throws an `AccessDeniedException` during the call to the controller, so this method grabs it before Spring Security can return 403. Add a separate method for `AccessDeniedException` and `AuthenticationException` that only does `throw e`, and Spring Security takes it from there.

The SQL gets out because `e.getMessage()` of a system error contains internal details. Return a fixed sentence such as "Internal error" with the `traceId`, and write the exception to the log at level ERROR.

Write two tests with `@WebMvcTest`: a customer without permission must get 403, and when a fake service throws a `DataAccessException`, the body must not contain the word `select`.
::::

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
