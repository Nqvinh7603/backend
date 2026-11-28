---
title: "How do you design a consistent error response format across many services?"
level: senior
access: pro
order: 180
tags: [error-handling, rest, api-design]
posts: [thiet-ke-rest-api-spring-boot, rest-api-async-job-va-idempotency-key, dto-response-va-validation-rest-spring]
related: [http-status-codes-rest-api, bean-validation-request-dto, rest-api-versioning-breaking-changes]
---

## Short answer

Use **Problem Details** (RFC 9457, `application/problem+json`) as the shared format: `type`, `title`, `status`, `detail`, `instance`, plus extensions such as **a stable business error code**, a **`traceId`** and a list of field errors. **The HTTP status must always be truthful**; the business code is a documented constant clients can switch on, not a message string. Roll it out through a **shared library/starter** and `@RestControllerAdvice` so every service behaves the same.

## 1. What does an error response look like?

```json
{
  "type": "https://errors.example.com/booking/room-unavailable",
  "title": "Room unavailable",
  "status": 409,
  "detail": "Room 204 is already booked for 2026-12-01",
  "instance": "/bookings",
  "code": "409003",
  "traceId": "4bf92f3577b34da6",
  "errors": [{"field": "checkIn", "message": "must be in the future"}]
}
```

Spring Boot 3 and 4 support it out of the box via `ProblemDetail` and `spring.mvc.problemdetails.enabled=true`.

## 2. Which rules matter?

- **Don't leak internals**: no stack traces, table names or SQL; details live in logs, linked by `traceId`.
- **Six-digit business codes** (first 3 = HTTP status, last 3 = sequence): the group is obvious at a glance, but only if the prefix **always matches the real status** (enforced by automated tests). One meaning per code, never reused.
- **User-facing messages** stay separate from the technical `detail`; clients localize based on `code`.
- **Gateways/BFFs** normalize upstream errors and never pass another service's internal errors through raw.

## 3. Why not a `{meta, data}` envelope + `200` for everything?

- It isn't standard; clients must unwrap `data` everywhere.
- It leads to **returning `200` for errors too**: breaking retries, caching, alerts and status-based SLOs.

If an envelope is mandatory, the HTTP status **must still be correct** and any `statusCode` in the body must not disagree.

## Summary

- RFC 9457 Problem Details as the shared format.
- Real HTTP status + stable business code + `traceId`.
- No stack traces or SQL.
- A shared starter + `@RestControllerAdvice` in every service.

## Follow-up questions

- **Which errors deserve their own code?** Ones clients must handle differently (no rooms vs expired voucher), not every exception.
- **Is the code catalog part of the contract?** Yes: adding a code is non-breaking, changing a code's meaning is breaking.
- **Telling clients whether to retry?** Add `Retry-After` or a `retryable` field.
- **Trap:** "Return `exception.getMessage()` to the client." It leaks internals and is too unstable for clients to rely on.
