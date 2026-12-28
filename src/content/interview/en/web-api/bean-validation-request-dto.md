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

`@Valid` with `@NotBlank` and `@Email` stops badly formed data and returns `400`. It doesn't know what the database holds, so preventing duplicates takes a `UNIQUE` constraint.

```mermaid
flowchart TD
  R["request JSON"] --> D["@Valid DTO<br/>checks shape"]
  D -->|"invalid"| E1["400 + field errors"]
  D --> S["service<br/>business rules"]
  S --> DB["DB UNIQUE<br/>source of truth"]
  DB -->|"duplicate"| E2["409 Conflict"]
```

**3 points to say:**

1. `@Valid` only checks format.
2. Business rules live in the service.
3. The real duplicate guard is `UNIQUE` in the DB.

## 1. `@Valid` returns `400` before the controller method runs

A client sends `{"email": "", "password": "123"}` to this endpoint:

```java
public record CreateUserRequest(
    @NotBlank @Email String email,
    @NotBlank @Size(min = 8, max = 72) String password) {}
@PostMapping("/users")
ResponseEntity<UserDto> create(@Valid @RequestBody CreateUserRequest req) { ... } // bad → 400
```

Jackson turns the JSON into the record, then Spring checks the annotations. The email is empty and the password has 3 characters, so both fields fail, the client gets `400` and the body of `create` never runs. Leave out `@Valid` and the annotations in the record aren't checked, so bad data goes straight to the service.

## 2. `existsByEmail` can't stop two simultaneous requests

A user double-clicks the sign-up button. Both requests call `existsByEmail` before either has committed, both get `false`, and both insert. Only a `UNIQUE` index stops the second insert. Spring throws `DataIntegrityViolationException`, and you turn it into a `409`.

Do that in a `@RestControllerAdvice`, because with JPA the error may only show up at commit, after the service code has finished. Keep `existsByEmail` too, so most people get a clear message.

## 3. Separate DTOs for create and update

Creating an account requires a password; editing a profile doesn't. With one shared DTO, `@NotBlank` on `password` is always wrong for one of them. Write two records and accept a few repeated fields. Validation groups can keep it in one class but are harder to read.

## Follow-up questions

- **Validating path and query params?** Spring 6.1+ (Boot 3.2+) checks `@Min` on a `@RequestParam` by itself and returns `400`; older versions need `@Validated` on the class.
- **How do you return the errors to the client?** A `@RestControllerAdvice` catches validation errors and returns a `{field, message}` list.
- **Trap:** The server must validate even when the frontend form already does. Anyone can call the API directly with `curl` and send bad data.
