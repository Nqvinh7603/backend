---
title: "Which status codes should a REST API return for create, delete, auth failures and server errors?"
level: junior
access: pro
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
  wrong:
    - "`401` is for a missing or invalid token, when the user is unknown. Here the token is valid; only the permission is missing."
    - "`400` is for a malformed request or bad data. This request is well-formed; the problem is permission."
    - "`500` means the server failed. Here the server works correctly and refuses on purpose, so it must be a 4xx code."
---

## Short answer

Creating returns `201 Created` with a `Location` header, and a finished delete returns `204 No Content`. A missing or bad token is `401`; logged in but not allowed is `403`. Server failures are `5xx`.

```mermaid
flowchart TD
  R["request outcome"] -->|"created"| C["201 + Location"]
  R -->|"deleted"| D["204 No Content"]
  R -->|"missing or bad token"| A["401"]
  R -->|"no permission"| F["403"]
  R -->|"server error"| S["5xx: retry + backoff"]
```

**3 points to say:**

1. `201` with `Location`, `204` with no body.
2. `401` not logged in, `403` no permission.
3. `4xx` the client fixes; `5xx` may be retried.

## 1. Creating a booking returns `201` with `Location`

The method below saves the booking and returns `201`, with a `Location` header holding the new booking's address. The client reads that header to know where to send its `GET`.

```java
@PostMapping("/bookings")
ResponseEntity<BookingResponse> create(@Valid @RequestBody CreateBookingRequest req) {
    BookingResponse b = service.create(req);
    return ResponseEntity.created(URI.create("/bookings/" + b.id())).body(b); // 201 + Location
}
```

## 2. Common status codes to look up

| Code | When |
|---|---|
| 200 / 201 / 204 | Success / created / no body |
| 400 / 422 | Bad syntax / broken rule |
| 401 / 403 | Not authenticated / not allowed |
| 404 / 409 | Not found / conflict (duplicate, wrong version) |
| 429 | Rate limited, with `Retry-After` |
| 500 / 503 | App error / overloaded |

## 3. Which status codes can be retried

Resending the same request after `400`, `401`, `403`, `404` or `422` fails again; the client has to fix it first. For `429`, wait the time given in `Retry-After` and resend.

`502`, `503`, `504` and network errors are usually temporary, so retry them with growing delays. A `POST` that hits `502`, `504` or a network error may already have been processed, so retry it only with an idempotency key. Retry `500` only if the operation is idempotent.

## Follow-up questions

- **Someone else's order: `403` or `404`?** `403` is the accurate one. Return `404` when you don't want to reveal that the order exists.
- **What does a second DELETE return?** `404` or `204`, as long as it's documented.
- **Trap:** If every error comes back as `200` with `"success": false`, status-based alerts stay quiet, clients can't tell when to retry, and a cache may keep the error response.
