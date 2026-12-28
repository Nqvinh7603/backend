---
title: "Why handle errors with @RestControllerAdvice instead of try-catch in every controller?"
level: junior
access: pro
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
  wrong:
    - "Declaration order in the file is not considered. Spring compares how close the thrown exception is to each handler's type."
    - "The general handler is only the fallback when no more specific handler matches."
    - "Each exception is handled by exactly one handler, which produces one response."
---

## Short answer

`@RestControllerAdvice` puts the code that turns exceptions into HTTP responses in one class. Controllers keep only the happy path, and every endpoint returns errors in the same format. When several handlers match, the closest exception type is chosen.

```mermaid
flowchart TD
  C["Controller<br/>happy path only"] -->|"throws exception"| A["@RestControllerAdvice"]
  A -->|"OrderNotFoundException"| N["404 ProblemDetail"]
  A -->|"MethodArgumentNotValidException"| V["400 with errors"]
  A -->|"generic Exception"| E["500, log ERROR"]
```

**3 points to say:**

1. One advice, one error format.
2. Closest exception type wins.
3. The generic handler returns 500 without details.

## 1. Moving `try-catch` from controllers into one advice

Three endpoints call `orderService.get(id)`, and each handles `OrderNotFoundException` on its own. One returns `{"error": ...}`, another `{"message": ...}`, and the one that forgot to catch it gives the client a 500. Move that work into an advice and the controllers need no `try-catch`:

```java
@RestControllerAdvice
class GlobalExceptionHandler {
    @ExceptionHandler(OrderNotFoundException.class)
    ProblemDetail notFound(OrderNotFoundException e) { return ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, e.getMessage()); }
    @ExceptionHandler(Exception.class)
    ProblemDetail unexpected(Exception e) { log.error("Unhandled", e); return ProblemDetail.forStatus(HttpStatus.INTERNAL_SERVER_ERROR); }
}
```

The last handler logs everything but returns only status 500, so the client never sees a stack trace or a SQL statement.

## 2. The handler with the closest exception type is chosen

When `OrderNotFoundException` is thrown, both handlers above match. Spring picks the `OrderNotFoundException` one because that type is closer than `Exception`, whether you declare it first or last. Only one handler runs per exception. An `@ExceptionHandler` written in the controller itself is checked before the advice.

The `Exception` handler also catches Spring's own errors: a call with the wrong HTTP method should be a 405 but becomes a 500. Have the advice extend `ResponseEntityExceptionHandler` to keep those codes right.

## 3. Business exceptions extend `BusinessException`

Give each business error its own unchecked class that extends `BusinessException` and carries an error code and a status. The advice then needs one handler, for the parent class. Adding an out-of-stock error later means writing one more exception class and leaving the advice alone.

## Follow-up questions

- **Why unchecked?** Checked exceptions force `throws` onto the layers above, and `@Transactional` doesn't roll back on them by default.
- **How do you return validation errors?** Handle `MethodArgumentNotValidException` and return a 400 with the list of bad fields.
- **Trap:** `@Valid` on the request doesn't check nested objects by itself. Forget `@Valid` on the nested field and bad data still reaches the service.
