---
title: "Which status codes should a REST API return for create, delete, auth failures and server errors?"
level: junior
access: free
order: 40
tags: [http, status-code, rest]
posts: [web-va-rest-api, dto-response-va-validation-rest-spring, thiet-ke-rest-api-spring-boot]
related: [http-methods-get-post-put-delete, rest-error-response-format, async-job-202-accepted-rest]
---

## Short answer

Create returns `201 Created` with a `Location` header pointing at the new resource, usually with a body; a successful delete returns `204 No Content`. `401` means not authenticated (missing/invalid token), `403` means we know who you are but you lack permission. `4xx` is a client error — fix the request before resending; `5xx` is a server error — it may be retried with backoff.

## Deep dive

### The common set
| Code | When |
|---|---|
| 200 OK | Successful read/update with a body |
| 201 Created | Resource created, with `Location: /bookings/123` |
| 202 Accepted | Work accepted, processed asynchronously |
| 204 No Content | Success, no body (DELETE, PUT) |
| 400 / 422 | Malformed request / business-rule or validation failure |
| 401 / 403 | Not authenticated / not authorised |
| 404 / 409 | Not found / state conflict (duplicate email, version) |
| 429 | Rate limited, with `Retry-After` |
| 500 / 502 / 503 / 504 | App bug / bad upstream / overloaded / upstream timeout |

```java
@PostMapping("/bookings")
ResponseEntity<BookingResponse> create(@Valid @RequestBody CreateBookingRequest req) {
    BookingResponse b = service.create(req);
    URI location = URI.create("/bookings/" + b.id());
    return ResponseEntity.created(location).body(b);
}
```

### Deleting twice
DELETE is idempotent in terms of **state**: after the second call the resource is still gone. The response may differ: `404` on the second call is valid, or `204` if you want retries to need no special handling. Pick one convention and document it.

### Retries
Safe to retry: `502`, `503`, `504`, `429` (honouring `Retry-After`), network errors — for idempotent methods or requests with an idempotency key. Never retry `400/401/403/404/422`. Retry `500` only if the operation is idempotent.

## Tips & follow-ups

- Why not put `statusCode` in the body? It duplicates the HTTP status and drifts from it; clients, gateways and monitoring read only the real status.
- `403` or `404` for someone else's resource? Return `404` so you don't leak that it exists.
- Senior point: distinguishing `400` (unparseable) from `422` (parsed but breaks rules) lets clients display errors correctly.
- **Common misconception:** returning `200` with `"success": false` for every error. It breaks retries, caching, alerts and status-based metrics.
