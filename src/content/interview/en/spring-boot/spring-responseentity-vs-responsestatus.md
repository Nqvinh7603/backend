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

**`ResponseEntity<T>`** is the whole HTTP response: **status, headers, body**. Returning an object directly always gives **`200`**; when status or headers **depend on the result** use `ResponseEntity`, and for a fixed status **`@ResponseStatus`** is shorter.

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

## 1. How do the three approaches differ?

Like shipping a parcel: standard post (object, always 200), a pre-printed label (`@ResponseStatus`), or filling in the full waybill yourself (`ResponseEntity`).

| Approach | Status | Headers |
|---|---|---|
| Return object | Always 200 | Can't set |
| `@ResponseStatus(CREATED)` | Fixed | No |
| `ResponseEntity` | Per result | Can set |

## 2. Common cases?

```java
@PostMapping
ResponseEntity<UserResponse> create(@Valid @RequestBody CreateUserRequest req) {
    UserResponse u = service.create(req);
    return ResponseEntity.created(URI.create("/api/users/" + u.id())).body(u); // 201 + Location
}
@DeleteMapping("/{id}")
ResponseEntity<Void> delete(@PathVariable long id) { service.delete(id); return ResponseEntity.noContent().build(); }
```

## 3. Should `ResponseEntity` return 404?

It can, but the 404 has **no body**, out of line with the shared error format. Better: the service throws `NotFoundException` and `@RestControllerAdvice` returns 404 with a `ProblemDetail`.

## Follow-up questions

- **Add cache headers?** `ResponseEntity.ok().eTag(v).cacheControl(...).body(dto)`.
- **What's wrong with `ResponseEntity<?>`?** OpenAPI docs can't tell what the body looks like.
- **Trap:** "Always return `ResponseEntity` to be proper." For a GET returning 200 it's just extra code.
