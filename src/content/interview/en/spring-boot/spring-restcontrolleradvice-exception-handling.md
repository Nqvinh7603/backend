---
title: "Why handle errors with @RestControllerAdvice instead of try-catch in every controller?"
level: junior
access: free
order: 440
subtopic: web-mvc
tags: [error-handling, controller-advice, validation]
posts: [xu-ly-loi-spring-boot]
related: [spring-api-error-response-design, servlet-filter-vs-handlerinterceptor, transactional-self-invocation-rollback-rules]
---

## Short answer

**`@RestControllerAdvice`** puts the job of turning exceptions into HTTP responses in **one place**: controllers keep only the happy path, every endpoint returns errors in **the same format** with consistent status codes, and it's easy to test. Scattered try-catch leads to mismatched formats, forgotten logs, even a 200 carrying an error message. When several handlers match, Spring picks **the closest exception type** in the hierarchy.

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

## Summary

- One advice, one error format for every endpoint.
- Controllers keep only the happy path.
- Local handlers win; the closest type wins.
- The catch-all `Exception` handler logs ERROR and returns a 500 without details.
- Custom exceptions are unchecked and carry an error code; the service throws, the advice converts.

## Follow-up questions

- **Built-in handling for standard Spring MVC exceptions?** Extend `ResponseEntityExceptionHandler`.
- **RFC 9457 for framework errors?** Turn on `spring.mvc.problemdetails.enabled=true`.
- **Which log level?** Expected business errors: WARN without a stack trace; only unexpected errors get ERROR.
- **Why are custom exceptions unchecked?** Checked exceptions force every layer to declare `throws`, and by default `@Transactional` doesn't roll back on them.
- **Trap:** "`@Valid` validates nested objects automatically." A nested field must itself be marked `@Valid` to cascade.
