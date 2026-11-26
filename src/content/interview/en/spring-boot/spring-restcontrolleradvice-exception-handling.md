---
title: "Why handle errors with @RestControllerAdvice instead of try-catch in every controller?"
level: junior
access: free
order: 170
tags: [error-handling, controller-advice, validation]
posts: [xu-ly-loi-spring-boot]
related: [spring-api-error-response-design, servlet-filter-vs-handlerinterceptor, transactional-self-invocation-rollback-rules]
---

## Short answer

`@RestControllerAdvice` centralises turning exceptions into HTTP responses: controllers hold only the happy path, every endpoint returns errors in the same format, status codes stay consistent and it is easy to test. Scattered try-catch leads to inconsistent formats, forgotten logging and responses that return 200 with an error message. When several handlers match, Spring picks the one whose exception type is closest in the inheritance hierarchy.

## Deep dive

```java
@RestControllerAdvice
class GlobalExceptionHandler {
    @ExceptionHandler(OrderNotFoundException.class)
    ProblemDetail notFound(OrderNotFoundException e) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, e.getMessage());
    }
    @ExceptionHandler(MethodArgumentNotValidException.class)
    ProblemDetail invalid(MethodArgumentNotValidException e) {
        var pd = ProblemDetail.forStatus(HttpStatus.BAD_REQUEST);
        pd.setProperty("errors", e.getFieldErrors().stream()
            .map(f -> Map.of("field", f.getField(), "message", f.getDefaultMessage())).toList());
        return pd;
    }
    @ExceptionHandler(Exception.class)
    ProblemDetail unexpected(Exception e) {
        log.error("Unhandled", e);
        return ProblemDetail.forStatus(HttpStatus.INTERNAL_SERVER_ERROR);
    }
}
```

Handler selection: `ExceptionHandlerExceptionResolver` looks in the controller itself first (a local `@ExceptionHandler` wins), then in advices by `@Order`; within each, it chooses the closest matching type (`OrderNotFoundException` beats `RuntimeException`, which beats `Exception`). With several advices, set `@Order` explicitly, otherwise the order is not guaranteed.

On validation: `@Valid` (Jakarta) triggers validation of a parameter/nested object; `@Validated` (Spring) adds validation groups and, on a class, enables method-parameter validation (`@Min` on a `@RequestParam`, or in a service). A `@RequestBody` failure throws `MethodArgumentNotValidException`; method-parameter failures throw `HandlerMethodValidationException` (Spring 6.1+) or `ConstraintViolationException`.

## Tips & follow-ups

- Follow-up: extend `ResponseEntityExceptionHandler` to get handling for Spring MVC's standard exceptions out of the box.
- Set `spring.mvc.problemdetails.enabled=true` so Boot returns RFC 9457 for framework errors.
- Scoring point: log expected business errors at WARN without stack traces; only unexpected errors at ERROR.
- **Common misconception:** "@Valid validates nested objects automatically". The nested field must itself be marked `@Valid` to cascade.
