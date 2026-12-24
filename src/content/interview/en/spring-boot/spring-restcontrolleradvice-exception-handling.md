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

**`@RestControllerAdvice`** puts turning exceptions into HTTP responses in **one place**: controllers hold only the happy path, and every endpoint returns errors in **the same format**. When several handlers match, the **closest exception type** wins.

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

## 1. What does an advice look like?

Like a shared customer-care desk: complaints from every department get answered with one template.

```java
@RestControllerAdvice
class GlobalExceptionHandler {
    @ExceptionHandler(OrderNotFoundException.class)
    ProblemDetail notFound(OrderNotFoundException e) { return ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, e.getMessage()); }
    @ExceptionHandler(Exception.class)
    ProblemDetail unexpected(Exception e) { log.error("Unhandled", e); return ProblemDetail.forStatus(HttpStatus.INTERNAL_SERVER_ERROR); }
}
```

## 2. Several handlers match, who wins?

- A handler **in the controller itself** beats the advice.
- Within one place, the **closest** type wins: `OrderNotFoundException` > `RuntimeException` > `Exception`. Declaration order doesn't matter.

## 3. How should custom exceptions look?

Each business error is an **unchecked** exception carrying an **error code**. Services just throw; one handler for the parent `BusinessException` is enough, so new errors need no new handler.

## Follow-up questions

- **Why unchecked?** Checked forces `throws` on every layer, and `@Transactional` doesn't roll back on them by default.
- **Validation errors?** Catch `MethodArgumentNotValidException` and return the list of bad fields.
- **Trap:** "`@Valid` validates nested objects automatically." Nested fields need `@Valid` too.
