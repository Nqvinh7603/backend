---
title: "How do you validate request DTOs in Spring, and why is API-level validation not enough?"
level: mid
access: pro
order: 270
subtopic: rest-design
tags: [validation, spring, dto]
posts: [dto-response-va-validation-rest-spring]
related: [jpa-entity-vs-dto-api-response, put-vs-patch-rest-api, spring-api-error-response-design, database-constraints-vs-app-validation, check-then-act-race-get-or-create]
---

## Short answer

Use **Bean Validation** (`@NotBlank`, `@Size`, `@Email`…) on the DTO with **`@Valid`** in the controller to reject malformed data early and return a `400` listing the bad fields. But that's only **syntax checking**. Data-dependent rules (email not taken, referenced id exists) belong in the **service**, and uniqueness is ultimately guaranteed by a **database `UNIQUE` constraint**.

## 1. How do you validate a DTO?

```java
public record CreateUserRequest(
    @NotBlank @Email String email,
    @NotBlank @Size(min = 8, max = 72) String password) {}

@PostMapping("/users")
ResponseEntity<UserDto> create(@Valid @RequestBody CreateUserRequest req) { ... }  // invalid → 400
```

Collect errors in a `@RestControllerAdvice` handling `MethodArgumentNotValidException`, returning Problem Details with an `errors[{field, message}]` array.

## 2. Create and update: groups or two DTOs?

**Validation groups** (`@NotNull(groups = Create.class)`) fit in one class but are hard to read and easy to get wrong. **Two DTOs** (`CreateUserRequest`, `UpdateUserRequest`) are clearer, with their own constraints, evolving independently: the sensible default.

## 3. With `existsByEmail`, why still `UNIQUE`?

Two concurrent requests can both pass `existsByEmail` and both insert, so the `UNIQUE` index is the real guard; catch `DataIntegrityViolationException` and return `409`. Details in [DB constraints vs Java validation](/en/interview/data-modeling/database-constraints-vs-app-validation/) and [Check-then-act and get-or-create](/en/interview/transactions/check-then-act-race-get-or-create/).

## 4. Any other traps?

- **Missing referenced ids**: `findAllById(ids)` silently drops bad ids. Take a `Set`, compare result size with input, and return `404`/`422` naming the missing ids.
- **Passwords and BCrypt**: BCrypt only uses the first **72 bytes**. `@Size(max=72)` counts characters, not UTF-8 bytes; you need a byte-counting constraint or Argon2. Always set an upper bound to avoid DoS with huge strings.

## Summary

- `@Valid` + Bean Validation rejects malformed input with a 400.
- Business rules are checked in the service.
- Uniqueness comes from the DB's `UNIQUE`, mapped to 409.
- Create/update: two separate DTOs.

## Follow-up questions

- **Validating path/query params?** Put `@Validated` on the controller so `@Min` on `@RequestParam` takes effect.
- **What are the three layers of checks?** Shape (DTO), business (service/domain), integrity (DB constraints); the DB is the source of truth.
- **What do method-parameter validation failures throw?** `HandlerMethodValidationException` (Spring 6.1+).
- **Trap:** "Frontend validation is enough." Any client can call the API directly; the server must validate itself.
