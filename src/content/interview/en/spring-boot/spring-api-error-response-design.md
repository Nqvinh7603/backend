---
title: "How do you design error responses for a multi-service system, and why not return stack traces to clients?"
level: senior
access: pro
order: 180
tags: [error-handling, problem-details, api-design, security]
posts: [xu-ly-loi-spring-boot]
related: [spring-restcontrolleradvice-exception-handling, servlet-filter-vs-handlerinterceptor]
---

## Short answer

Standardise on RFC 9457 (Problem Details): `type`, `title`, `status`, `detail`, `instance`, plus extensions such as a stable machine-readable `code` (`ORDER_OUT_OF_STOCK`), a `traceId` to find the logs, and `errors` for validation failures. Clients rely on `code`, never on parsing `message`. Don't return stack traces or system exception messages: they leak internals (table names, SQL, library versions, paths) to attackers and mean nothing to users; details stay in the logs, linked to the response via `traceId`.

## Deep dive

```json
{
  "type": "https://errors.acme.vn/order-out-of-stock",
  "title": "Out of stock",
  "status": 409,
  "detail": "Only 2 units of SKU-123 left",
  "code": "ORDER_OUT_OF_STOCK",
  "traceId": "4bf92f3577b34da6a3ce929d0e0e4736"
}
```

Design decisions in a multi-service system:

- **A shared error-code catalog** with domain prefixes, documented and versioned; changing `message` never breaks clients.
- **Classification** into 4xx (client can fix) and 5xx (system). 5xx responses carry only a generic message.
- **Propagation across services:** service B does not pass service C's error straight through. The gateway/BFF maps downstream errors into something meaningful for the client, keeping the `traceId` via the W3C `traceparent` header.
- **Retryable or not:** add hints (`Retry-After`, or 503 vs 409) so clients can decide whether to retry.
- **Security:** `server.error.include-stacktrace=never`, `include-message=never` (Boot's defaults); avoid returning different errors for "user not found" and "wrong password" on login (user enumeration).

In code, each business exception carries an `ErrorCode` (an enum with status + title) and the advice just converts it, so adding a new error needs no new handler.

## Tips & follow-ups

- Follow-up: where does i18n happen? On the client by `code`, or on the server with `MessageSource` and `Accept-Language`.
- Senior point: define the error contract in OpenAPI and add contract tests between services.
- Log 4xx at a low level to avoid alert noise; track the 5xx rate as an SLI.
- **Common misconception:** "returning exception details helps the frontend debug faster". Debugging uses `traceId` + centralised logs; leaking stack traces is an OWASP security-misconfiguration issue.
