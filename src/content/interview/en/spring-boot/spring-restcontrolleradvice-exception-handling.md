---
title: "Why handle errors with @RestControllerAdvice instead of try-catch in every controller?"
level: junior
access: free
order: 340
subtopic: web-mvc
tags: [error-handling, controller-advice, validation]
posts: [xu-ly-loi-spring-boot]
related: [spring-api-error-response-design, servlet-filter-vs-handlerinterceptor, transactional-self-invocation-rollback-rules]
quiz:
  question: "An advice has handlers for `RuntimeException` and for `OrderNotFoundException extends RuntimeException`. When `OrderNotFoundException` is thrown, which handler runs?"
  options:
    - "The handler declared first in the file"
    - "The `RuntimeException` handler, since it is more general"
    - "The `OrderNotFoundException` handler, since the closest type wins"
    - "Both handlers run, one after the other"
  answer: 2
  why: "Spring picks the handler whose exception type is closest in the inheritance tree, not by declaration order. Each exception is handled by exactly one handler."
---

## Short answer

**`@RestControllerAdvice`** turns exceptions into HTTP responses in **one place**: controllers hold only the happy path, and every endpoint returns errors in **the same format**. When several handlers match, Spring picks the **closest exception type**.

```mermaid
flowchart TD
  C["Controller<br/>happy path only"] -->|"throws exception"| A["@RestControllerAdvice"]
  A -->|"OrderNotFoundException"| N["404 ProblemDetail"]
  A -->|"MethodArgumentNotValidException"| V["400 with errors"]
  A -->|"generic Exception"| E["500, log ERROR"]
```

**3 points to say:**

1. One advice, **one error format** for every endpoint; scattered try-catch leads to drifting formats, missed logs, even **200 with an error message**.
2. When several handlers match: **the local handler wins**, then the **closest exception type** in the hierarchy.
3. Services throw **unchecked custom exceptions** with an error code; the generic `Exception` handler **logs ERROR and returns 500 without details**.

## 1. What does an advice look like?

```java
@RestControllerAdvice
class GlobalExceptionHandler {
    @ExceptionHandler(OrderNotFoundException.class)
    ProblemDetail notFound(OrderNotFoundException e) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, e.getMessage());   // 404
    }
    @ExceptionHandler(Exception.class)
    ProblemDetail unexpected(Exception e) {
        log.error("Unhandled", e);
        return ProblemDetail.forStatus(HttpStatus.INTERNAL_SERVER_ERROR);                // 500, no details leaked
    }
}
```

For validation errors (`MethodArgumentNotValidException`), add an `errors` property listing `field` and `message`.

## 2. Several handlers match: which wins?

- An `@ExceptionHandler` **inside the controller itself** beats the advice.
- Then the advices by **`@Order`**; with several advices and no order, the order isn't guaranteed.
- Within each, the **closest type** wins: `OrderNotFoundException` > `RuntimeException` > `Exception`.

## 3. How does `@Valid` differ from `@Validated`?

| Criterion | `@Valid` (Jakarta) | `@Validated` (Spring) |
|---|---|---|
| Used for | Parameters, nested objects | Validation groups; on a class to validate method parameters |
| `@RequestBody` failure | `MethodArgumentNotValidException` | |
| Method parameter failure | `HandlerMethodValidationException` (Spring 6.1+) or `ConstraintViolationException` | |

## 4. How should you write custom exceptions?

Each business error is an **unchecked** exception that carries an **error code**. The service just throws; the advice decides the status and body.

```java
public class OrderNotFoundException extends BusinessException {
    public OrderNotFoundException(long id) {
        super(ErrorCode.ORDER_NOT_FOUND, "Order not found: " + id);   // ErrorCode already holds status 404
    }
}
orderRepo.findById(id).orElseThrow(() -> new OrderNotFoundException(id));
```

One handler for `BusinessException` covers every business error: adding a new error needs no new handler.

## Follow-up questions

- **Built-in handling for standard Spring MVC exceptions?** Extend `ResponseEntityExceptionHandler`.
- **RFC 9457 for framework errors?** Turn on `spring.mvc.problemdetails.enabled=true`.
- **Which log level?** Expected business errors: WARN without a stack trace; only unexpected errors get ERROR.
- **Why are custom exceptions unchecked?** Checked exceptions force every layer to declare `throws`, and by default `@Transactional` doesn't roll back on them.
- **Trap:** "`@Valid` validates nested objects automatically." A nested field must itself be marked `@Valid` to cascade.
