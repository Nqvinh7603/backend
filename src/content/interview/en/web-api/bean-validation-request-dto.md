---
title: "How do you validate request DTOs in Spring, and why is API-level validation not enough?"
level: mid
access: pro
order: 270
subtopic: rest-design
tags: [validation, spring, dto]
posts: [dto-response-va-validation-rest-spring]
related: [jpa-entity-vs-dto-api-response, put-vs-patch-rest-api, spring-api-error-response-design, database-constraints-vs-app-validation, check-then-act-race-get-or-create]
quiz:
  question: "The DTO has `@NotBlank @Email email`, and the service calls `existsByEmail` before saving. Two requests with the same email arrive at once. What reliably prevents a duplicate?"
  options:
    - "A `UNIQUE` constraint in the DB, with the violation mapped to `409`"
    - "`@Valid` on the DTO, since Bean Validation also checks uniqueness"
    - "`existsByEmail` in the service, since it runs before the insert"
    - "`@Transactional` on the method, since it makes requests run one by one"
  answer: 0
  why: "Bean Validation only checks shape; `existsByEmail` races because both requests see no row. Only the DB's `UNIQUE` blocks it atomically, then map the error to `409`."
---

## Short answer

**`@Valid`** + Bean Validation on the DTO rejects **badly shaped** data early with `400` and a list of field errors. Data-dependent rules are checked in the **service**, and uniqueness is guaranteed by the **database `UNIQUE` constraint**.

```mermaid
flowchart TD
  R["request JSON"] --> D["@Valid DTO<br/>checks shape"]
  D -->|"invalid"| E1["400 + field errors"]
  D --> S["service<br/>business rules"]
  S --> DB["DB UNIQUE<br/>source of truth"]
  DB -->|"duplicate"| E2["409 Conflict"]
```

**3 points to say:**

1. `@NotBlank`, `@Size`, `@Email` + **`@Valid`** are only **syntax checks**, returning `400` with the failing fields.
2. Business rules (email not taken yet, referenced id exists) are checked in the **service**.
3. `existsByEmail` still races: the **DB `UNIQUE` constraint** is the real guarantee, mapped to `409`; create/update get **two separate DTOs**.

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

## Follow-up questions

- **Validating path/query params?** Put `@Validated` on the controller so `@Min` on `@RequestParam` takes effect.
- **What are the three layers of checks?** Shape (DTO), business (service/domain), integrity (DB constraints); the DB is the source of truth.
- **What do method-parameter validation failures throw?** `HandlerMethodValidationException` (Spring 6.1+).
- **Trap:** "Frontend validation is enough." Any client can call the API directly; the server must validate itself.
