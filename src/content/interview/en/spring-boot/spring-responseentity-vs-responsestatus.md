---
title: "What is ResponseEntity? When do you return a ResponseEntity, a plain object, or use @ResponseStatus?"
level: junior
access: pro
order: 330
subtopic: web-mvc
tags: [spring-mvc, response-entity, http-status]
posts: [thiet-ke-rest-api-spring-boot, dto-response-va-validation-rest-spring]
related: [http-status-codes-rest-api, spring-controller-vs-restcontroller, spring-restcontrolleradvice-exception-handling]
quiz:
  question: "A create-order endpoint must return `201` with a `Location` header holding the new id. Which approach fits best?"
  options:
    - "Return the object directly; Spring sets 201 for every POST"
    - "Return `ResponseEntity.created(uri).body(dto)`"
    - "Just add `@ResponseStatus(HttpStatus.CREATED)`; the header is automatic"
    - "Throw an exception annotated `@ResponseStatus(HttpStatus.CREATED)`"
  answer: 1
  why: "The `Location` header depends on the result (the new id), so it needs `ResponseEntity`. Returning the object is always 200, and `@ResponseStatus` only sets a fixed status, no headers."
  wrong:
    - "Returning the object directly gives `200`, for POST too. And there is nowhere to set the `Location` header."
    - "`@ResponseStatus` only sets a fixed status. `Location` holds the new id, so you must set it yourself; nothing generates it."
    - "Exceptions are for the error path. Throwing one means the method returns no body, and there is still no `Location` header."
---

## Short answer

`ResponseEntity<T>` is the whole HTTP response: status, headers, body. Returning an object directly gives `200`. When the status or headers depend on the result, use `ResponseEntity`; for a fixed status, `@ResponseStatus` is shorter.

```mermaid
flowchart TD
  Q["What does the response need?"] -->|"always 200"| O["Return the object"]
  Q -->|"fixed status, 201"| S["@ResponseStatus"]
  Q -->|"depends on outcome, headers"| R["ResponseEntity"]
  Q -->|"errors, 404"| E["Throw exception<br/>advice handles it"]
```

**3 points to say:**

1. Returning an object is always 200.
2. 201 + `Location` needs `ResponseEntity`.
3. For 404, throw an exception for the advice.

## 1. `POST` returns `201` with a `Location` header

A client that has just created a user needs to know the new user's URL. REST answers with status `201` and the header `Location: /api/users/57`. The 57 exists only after saving, so the method has to build the header itself:

```java
@PostMapping
ResponseEntity<UserResponse> create(@Valid @RequestBody CreateUserRequest req) {
    UserResponse u = service.create(req);
    return ResponseEntity.created(URI.create("/api/users/" + u.id())).body(u); // 201 + Location
}
@DeleteMapping("/{id}")
ResponseEntity<Void> delete(@PathVariable long id) { service.delete(id); return ResponseEntity.noContent().build(); }
```

The `DELETE` below it returns `204` with no body, also through `ResponseEntity`.

## 2. For a fixed status, use `@ResponseStatus`

If the API doesn't need `Location`, put `@ResponseStatus(HttpStatus.CREATED)` on the method, return the DTO as usual, and you get `201`. The annotation sets one status known in advance. It can't add headers or change with the result.

A `GET` that always returns `200` needs neither, so return the DTO directly and keep it readable. Spring doesn't switch to `201` for a `POST` by itself: returning the object still gives `200`.

## 3. Send 404 errors through `@RestControllerAdvice`

`ResponseEntity.notFound().build()` has the right status but an empty body, while the API's other errors carry a code and a message. Let the service throw `NotFoundException` and have `@RestControllerAdvice` turn it into a 404 with a `ProblemDetail`. Clients then read a single error format, and the controller needs no `if` branch.

## Follow-up questions

- **How do you add cache headers?** `ResponseEntity.ok().eTag(v).cacheControl(...).body(dto)`.
- **What's wrong with `ResponseEntity<?>`?** Tools that generate OpenAPI docs can't tell which fields the body has.
- **Trap:** Wrapping every method in `ResponseEntity.ok(...)` for consistency only makes the code longer; the response the client gets is the same.
