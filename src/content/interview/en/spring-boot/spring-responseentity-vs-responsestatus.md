---
title: "What is ResponseEntity? When do you return a ResponseEntity, a plain object, or use @ResponseStatus?"
level: junior
access: free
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
---

## Short answer

**`ResponseEntity<T>`** is the whole HTTP response: **status, headers, body**. Returning an object directly always gives **`200 OK`**; when status or headers **depend on the outcome** use `ResponseEntity`, and for a fixed status **`@ResponseStatus`** is shorter.

```mermaid
flowchart TD
  Q["What does the response need?"] -->|"always 200"| O["Return the object"]
  Q -->|"fixed status, 201"| S["@ResponseStatus"]
  Q -->|"depends on outcome, headers"| R["ResponseEntity"]
  Q -->|"errors, 404"| E["Throw exception<br/>advice handles it"]
```

**3 points to say:**

1. **`ResponseEntity`** controls status, headers, body; returning the object directly is **always 200**.
2. Fixed status: **`@ResponseStatus`**; outcome-dependent (201 + `Location`, 204, `ETag`): **`ResponseEntity`**.
3. 404s and errors in general: **throw an exception** and let the advice return one consistent format.

## 1. How do the three ways of returning a response differ?

| Way | Status | Headers | Fits |
|---|---|---|---|
| Return the object | Always 200 | Can't set | Simple GETs |
| `@ResponseStatus(CREATED)` | Fixed | No | A POST that always returns 201 |
| `ResponseEntity` | Depends on the outcome | Can set | 201 + `Location`, 404, cache headers |

## 2. How do you write the common cases?

```java
@PostMapping
ResponseEntity<UserResponse> create(@Valid @RequestBody CreateUserRequest req) {
    UserResponse u = service.create(req);
    return ResponseEntity.created(URI.create("/api/users/" + u.id())).body(u);  // 201 + Location
}
@DeleteMapping("/{id}")
ResponseEntity<Void> delete(@PathVariable long id) {
    service.delete(id);
    return ResponseEntity.noContent().build();                                  // 204
}
```

## 3. Should you use `ResponseEntity` to return a 404?

You can, but don't let every controller handle it on its own:

```java
return service.find(id).map(ResponseEntity::ok)
              .orElse(ResponseEntity.notFound().build());   // 404, empty body
```

This returns a 404 **with no body**, out of line with the shared error format. It's usually better for the service to throw `NotFoundException` and for `@RestControllerAdvice` to return a 404 with a `ProblemDetail`.

## 4. Any traps in declaring the return type?

- **`ResponseEntity<?>`** or `ResponseEntity<Object>`: the OpenAPI docs can't tell what the body looks like; declare the concrete type.
- **Returning `null`** from a method that returns an object: Spring sends `200` with an empty body, which clients struggle to tell apart from an error.

## Follow-up questions

- **How do you add cache headers?** `ResponseEntity.ok().eTag(v).cacheControl(CacheControl.maxAge(Duration.ofMinutes(5))).body(dto)`.
- **What about `@ResponseStatus` on an exception?** Spring returns that status when the exception escapes; handy, but it ties a business class to HTTP, so mapping in the advice is better.
- **What does WebFlux use?** Still `ResponseEntity`, wrapped in a `Mono`.
- **Trap:** "Always return `ResponseEntity` to be proper REST." For a GET returning 200 it's just extra code; use it when you really need the status or headers.
