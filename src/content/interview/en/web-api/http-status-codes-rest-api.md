---
title: "Which status codes should a REST API return for create, delete, auth failures and server errors?"
level: junior
access: free
order: 220
subtopic: rest-design
tags: [http, status-code, rest]
posts: [web-va-rest-api, dto-response-va-validation-rest-spring, thiet-ke-rest-api-spring-boot]
related: [http-methods-get-post-put-delete, spring-api-error-response-design, async-job-202-accepted-rest]
quiz:
  question: "A logged-in user with a valid token calls the API to delete someone else's order and lacks that permission. What should the API return?"
  options:
    - "`403 Forbidden`"
    - "`401 Unauthorized`"
    - "`400 Bad Request`"
    - "`500 Internal Server Error`"
  answer: 0
  why: "The server knows who the user is but they lack permission, so it is `403`. `401` is for a missing or invalid token, i.e. not authenticated."
---

## Short answer

Creating returns **`201 Created`** with **`Location`**, a successful delete returns **`204 No Content`**. **`401`** means not authenticated, **`403`** means we know who you are but you lack permission.

```mermaid
flowchart TD
  R["request outcome"] -->|"created"| C["201 + Location"]
  R -->|"deleted"| D["204 No Content"]
  R -->|"missing or bad token"| A["401"]
  R -->|"no permission"| F["403"]
  R -->|"server error"| S["5xx: retry + backoff"]
```

**3 points to say:**

1. **`201`** with a `Location` header pointing at the new resource; **`204`** for success with no body.
2. **`401`** missing/bad token; **`403`** authenticated but **not allowed**.
3. **`4xx`**: the client fixes the request before resending; **`5xx`** may be **retried with backoff**; `429` comes with **`Retry-After`**.

## 1. Which codes come up most?

| Code | When |
|---|---|
| 200 OK | Successful read/update with a body |
| 201 Created | Resource created, with `Location: /bookings/123` |
| 202 Accepted | Work accepted, processed asynchronously |
| 204 No Content | Success, no body (DELETE, PUT) |
| 400 / 422 | Malformed / business-rule violation, validation |
| 401 / 403 | Not authenticated / not authorized |
| 404 / 409 | Not found / state conflict (duplicate email, version) |
| 429 | Rate limit exceeded, with `Retry-After` |
| 500 / 502 / 503 / 504 | App error / bad upstream / overloaded / upstream timeout |

## 2. How do you return 201 in Spring?

```java
@PostMapping("/bookings")
ResponseEntity<BookingResponse> create(@Valid @RequestBody CreateBookingRequest req) {
    BookingResponse b = service.create(req);
    return ResponseEntity.created(URI.create("/bookings/" + b.id())).body(b);   // 201 + Location
}
```

## 3. What does a second DELETE return?

DELETE is idempotent **in state**: after the second call the resource is still gone. The response may differ: **`404`** is valid, or **`204`** so retrying clients need no special handling. Pick one convention and document it.

## 4. Which codes are retryable?

- **Retry**: `502`, `503`, `504`, `429` (honoring `Retry-After`), network errors; with idempotent methods or an idempotency key.
- **Don't retry**: `400/401/403/404/422`.
- **`500`**: retry only if the operation is idempotent.

## Follow-up questions

- **Why not put a `statusCode` in the body?** It duplicates the HTTP status and drifts; clients, gateways and monitoring read only the real status.
- **Another user's resource: `403` or `404`?** `404`, so existence isn't revealed.
- **`400` vs `422`?** `400` can't be parsed; `422` parses but breaks rules. Clients show better errors.
- **What status does a controller return for a plain object?** Always `200`. For `201`/`204`, return a `ResponseEntity`, or put `@ResponseStatus(HttpStatus.CREATED)` on the method.
- **Trap:** "Return `200` with `"success": false` for every error." It breaks retries, caching, alerts and status-based metrics.
