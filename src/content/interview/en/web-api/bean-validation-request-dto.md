---
title: "How do you validate request DTOs in Spring, and why is API-level validation not enough?"
level: mid
access: pro
order: 90
tags: [validation, spring, dto]
posts: [dto-response-va-validation-rest-spring]
related: [rest-dto-vs-jpa-entity, put-vs-patch-rest-api, rest-error-response-format]
---

## Short answer

Use Bean Validation (`@NotBlank`, `@Size`, `@Email`…) on DTOs with `@Valid` in the controller to reject malformed input early and return `400` with a list of field errors. That is only shape checking, though; data-dependent rules (email not taken, referenced ids exist) belong in the service, and uniqueness must ultimately be enforced by a database `UNIQUE` constraint because check-then-insert races.

## Deep dive

### Create vs update: groups or two DTOs?
Validation groups (`@NotNull(groups = Create.class)`) keep one class but are hard to read and easy to get wrong. Two DTOs (`CreateUserRequest`, `UpdateUserRequest`) are clearer, each has its own constraints, and they evolve independently — that's the default worth recommending.

### existsByEmail still needs UNIQUE
```java
if (repo.existsByEmail(req.email())) throw new EmailTakenException();
repo.save(user); // two concurrent requests both pass the check above
```
Two concurrent requests both see "not found" and both insert. The `UNIQUE` index is the real guard; catch `DataIntegrityViolationException` and map it to `409 Conflict`. The pre-check is still useful for a friendly message in the common case.

### Referenced ids that don't exist
`findAllById(permissionIds)` silently ignores bad ids, and the client gets `200` despite missing data. Accept ids as a `Set`, compare the result size to the input, and return `404`/`422` naming the missing ids.

### Passwords and BCrypt
BCrypt only uses the first 72 bytes. `@Size(max=72)` counts characters, not UTF-8 bytes — use a byte-counting constraint or Argon2. Always set an upper bound to prevent DoS via huge inputs.

## Tips & follow-ups

- Centralise errors with a `@RestControllerAdvice` handling `MethodArgumentNotValidException`, returning Problem Details with an `errors[{field, message}]` array.
- Validating path/query params: put `@Validated` on the controller so `@Min` on a `@RequestParam` takes effect.
- Senior point: separate three layers — shape (DTO), business rules (service/domain), integrity (DB constraints) — and say which is the source of truth.
- **Common misconception:** frontend validation is enough. Any client can call the API directly; the server must validate itself.
