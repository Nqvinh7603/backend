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
  wrong:
    - "Bean Validation only checks that each value is well-formed. It does not know whether the email is already in the DB."
    - "There is a gap between the check and the insert: both requests see no row, then both insert."
    - "`@Transactional` does not queue requests. Two transactions still run in parallel and cannot see each other's uncommitted row."
---

## Short answer

**`@Valid`** with `@NotBlank`, `@Email` stops **badly shaped** data at the door and returns `400`. Preventing duplicates has to be done by the **database's `UNIQUE` constraint**.

```mermaid
flowchart TD
  R["request JSON"] --> D["@Valid DTO<br/>checks shape"]
  D -->|"invalid"| E1["400 + field errors"]
  D --> S["service<br/>business rules"]
  S --> DB["DB UNIQUE<br/>source of truth"]
  DB -->|"duplicate"| E2["409 Conflict"]
```


**3 points to say:**

1. `@Valid` only checks shape.
2. Business rules live in the service.
3. The real duplicate guard is `UNIQUE` in the DB.

## 1. How do you validate a DTO?

Like a guard checking tickets at the door: he only checks the ticket looks right; whether the seat is free is someone else's job.

```java
public record CreateUserRequest(
    @NotBlank @Email String email,
    @NotBlank @Size(min = 8, max = 72) String password) {}
@PostMapping("/users")
ResponseEntity<UserDto> create(@Valid @RequestBody CreateUserRequest req) { ... } // bad → 400
```

## 2. With `existsByEmail`, why still need UNIQUE?

Two requests with the same email at the same time can **both pass `existsByEmail`** and both insert. Only a **`UNIQUE` index** stops it for sure; catch `DataIntegrityViolationException` and return **`409`**.

## 3. One DTO for create and update?

Better to **split into two DTOs** (`CreateUserRequest`, `UpdateUserRequest`): the rules stay clear and changing one doesn't affect the other. Validation groups can share one class but are hard to read.

## Follow-up questions

- **Validating path and query params?** Spring 6.1+ (Boot 3.2+) checks `@Min` on a `@RequestParam` by itself and returns `400`; older versions need `@Validated` on the class.
- **How do you return nice errors?** A `@RestControllerAdvice` catches validation errors and returns a `{field, message}` list.
- **Trap:** "The frontend already validates." Anyone can call the API directly; the server must check too.
