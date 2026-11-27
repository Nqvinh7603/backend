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

Use Problem Details (RFC 9457, `application/problem+json`) as the shared format: `type`, `title`, `status`, `detail`, `instance`, plus extensions such as a stable business error code, a `traceId` and a list of field errors. The HTTP status must always be the real one; the business code is a documented constant clients can switch on, not a message string. Roll it out via a shared library/starter and `@RestControllerAdvice` so every service behaves the same.

## Deep dive

### Example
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
Spring Boot 3 and 4 support this out of the box with `ProblemDetail` and `spring.mvc.problemdetails.enabled=true`.

### Rules that matter
- **Don't leak internals**: no stack traces, table names, SQL; details go to logs, linked by `traceId`.
- **6-digit business codes** (first 3 = HTTP status, last 3 = sequence): the group is obvious at a glance, but only if the prefix always matches the real status — enforce it with automated tests; one meaning per code, never reused.
- **User-facing messages** are separate from the technical `detail`; clients localise based on `code`.
- **The gateway/BFF** normalises upstream errors rather than passing another service's internal errors straight out.

### Why not a `{meta, data}` envelope + `200` for everything
Envelopes are non-standard, clients must unwrap `data` everywhere, and they lead to returning `200` even for errors — breaking retries, caching, alerts and status-based SLOs. If an envelope is mandated, the HTTP status must still be correct and any `statusCode` in the body must never drift.

## Tips & follow-ups

- Follow-up: which errors deserve their own code? Those the client must handle differently (room sold out vs expired voucher), not every exception.
- Senior point: treat the error code catalogue as part of the API contract — adding codes is non-breaking, changing an existing code's meaning is breaking.
- Mark retryable client-facing errors: add `Retry-After` or a `retryable` field.
- **Common misconception:** returning `exception.getMessage()` to clients. It leaks internals and is too unstable for clients to depend on.
