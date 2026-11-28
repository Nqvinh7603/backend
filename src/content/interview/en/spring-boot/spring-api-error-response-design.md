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

Standardize on **RFC 9457 (Problem Details)**: `type`, `title`, `status`, `detail`, `instance`, plus a **stable `code`** for machines (`ORDER_OUT_OF_STOCK`), a **`traceId`** for finding logs and `errors` for validation failures. Clients rely on `code`, never on parsing `message`. **Don't return stack traces**: they leak internals and help no user.

## 1. What does an error response look like?

```json
{
  "type": "https://errors.acme.vn/order-out-of-stock",
  "title": "Out of stock",
  "status": 409,
  "detail": "Only 2 left of SKU-123",
  "code": "ORDER_OUT_OF_STOCK",
  "traceId": "4bf92f3577b34da6a3ce929d0e0e4736"
}
```

## 2. Why no stack traces?

- **Leaks internals**: table names, SQL, library versions, file paths, all useful to an attacker.
- **Useless to users**: they can't read it.
- **Use the `traceId` instead**: the detail lives in the logs, linked to the response by this id.

Spring Boot defaults to `server.error.include-stacktrace=never` and `include-message=never`; don't turn them on in production.

## 3. What must a multi-service system decide?

- **A shared error-code catalog**, prefixed by domain, documented and versioned; changing `message` doesn't break clients.
- **Classification**: 4xx the client can fix; 5xx are system errors and get only a generic message.
- **Don't pass downstream errors through raw**: the gateway/BFF maps service C's error to something meaningful for the client and keeps the `traceId` via the W3C `traceparent` header.
- **Retry hints**: `Retry-After`, or 503 (retryable) versus 409 (don't retry).

## 4. How is the server code organized?

Each business exception carries an **`ErrorCode`** (an enum with status and title). The `@RestControllerAdvice` just converts it, so a new error needs no new handler.

## Summary

- Follow RFC 9457, add a stable `code` and a `traceId`.
- Clients read `code`, never parse `message`.
- No stack traces or system exception messages.
- The gateway maps downstream errors and keeps the trace id.

## Follow-up questions

- **Where does i18n happen?** On the client by `code`, or on the server with `MessageSource` and `Accept-Language`.
- **How should a login API fail?** The same message for "no such user" and "wrong password", to prevent user enumeration.
- **Keeping the error contract between services?** Define it in OpenAPI and add contract tests.
- **Your own `record ErrorResponse` or `ProblemDetail`?** Prefer `ProblemDetail` (Spring 6+): it already follows RFC 9457, and `instance` replaces a `path` field; add `code`, `traceId`, `timestamp` with `setProperty(...)`. A hand-written record only makes sense when an existing error contract already has clients.
- **Trap:** "Returning exception details helps the frontend debug faster." Debugging uses the `traceId` and central logs; leaking stack traces is a security misconfiguration in the OWASP Top 10.

::::deep[Logging and measuring errors]
Log 4xx errors at a low level (INFO/DEBUG) so they don't flood alerts: they are usually bad client input. The 5xx rate is the SLI worth alerting on. Using `code` as a metric tag is fine because the catalog has a bounded set of values.
::::
