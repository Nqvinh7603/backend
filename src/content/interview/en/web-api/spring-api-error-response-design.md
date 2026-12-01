---
title: "How do you design error responses for a multi-service system, and why not return stack traces to clients?"
level: senior
access: pro
order: 300
subtopic: rest-design
tags: [error-handling, problem-details, api-design, security]
posts: [xu-ly-loi-spring-boot, thiet-ke-rest-api-spring-boot, rest-api-async-job-va-idempotency-key, dto-response-va-validation-rest-spring]
related: [spring-restcontrolleradvice-exception-handling, servlet-filter-vs-handlerinterceptor, http-status-codes-rest-api, bean-validation-request-dto]
quiz:
  question: "A mobile app must show a special message when an order fails for being out of stock. What should the client rely on in the error response?"
  options:
    - "Parsing the `message` string for the words out of stock"
    - "Just status `409`, since the status tells every error apart"
    - "A stable `code` field such as `ORDER_OUT_OF_STOCK`"
    - "The stack trace in the body to see which exception was thrown"
  answer: 2
  why: "`code` is a stable machine-readable contract; `message` wording or language can change any time. One status like `409` covers many different errors, and stack traces are never returned to clients."
---

## Short answer

Standardize on **RFC 9457 (Problem Details)**, add a **stable `code`** for machines and a **`traceId`** for log lookup. **Never return stack traces**: they leak internals and users can't read them.

```mermaid
flowchart TD
  X["business exception<br/>carries ErrorCode"] --> A["@RestControllerAdvice"]
  A --> P["ProblemDetail RFC 9457"]
  P --> M["stable code for machines"]
  P --> T["traceId for log lookup"]
  A -->|"stack trace"| L["written to log only"]
```

**3 points to say:**

1. Body follows **RFC 9457**: `type`, `title`, `status`, `detail`, `instance`, plus `errors` for validation failures.
2. Clients rely on the **stable `code`** (`ORDER_OUT_OF_STOCK`), **never parse `message`**.
3. Stack traces stay in the logs, linked by **`traceId`**; the gateway **maps downstream errors** and keeps the trace id.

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

## Follow-up questions

- **Where does i18n happen?** On the client by `code`, or on the server with `MessageSource` and `Accept-Language`.
- **How should a login API fail?** The same message for "no such user" and "wrong password", to prevent user enumeration.
- **Keeping the error contract between services?** Define it in OpenAPI and add contract tests.
- **Your own `record ErrorResponse` or `ProblemDetail`?** Prefer `ProblemDetail` (Spring 6+): it already follows RFC 9457, and `instance` replaces a `path` field; add `code`, `traceId`, `timestamp` with `setProperty(...)`. A hand-written record only makes sense when an existing error contract already has clients.
- **Why not wrap every response in `{meta, data}` and always return `200`?** It breaks retries, caching, alerts and SLOs, which all key off the HTTP status; if an envelope is mandatory, the real status must still be correct.
- **Trap:** "Returning exception details helps the frontend debug faster." Debugging uses the `traceId` and central logs; leaking stack traces is a security misconfiguration in the OWASP Top 10.

::::deep[Logging and measuring errors]
Log 4xx errors at a low level (INFO/DEBUG) so they don't flood alerts: they are usually bad client input. The 5xx rate is the SLI worth alerting on. Using `code` as a metric tag is fine because the catalog has a bounded set of values.
::::

::::deep[Enabling ProblemDetail, validation errors and numeric codes]
- Spring Boot 3 and 4 ship an RFC 9457 handler you switch on with `spring.mvc.problemdetails.enabled=true`; validation errors add an `errors: [{"field": "checkIn", "message": "must be in the future"}]` array.
- Some teams use **6-digit business codes** (first 3 digits = HTTP status, last 3 = sequence, e.g. `409003`). That only helps if the prefix **always matches the real status**, enforced by an automated test; one meaning per code, never reused.
- The error code catalog is a **contract**: adding a code is non-breaking, changing what an existing code means is breaking.
- Give a dedicated code only to errors the client must handle differently (room sold out vs voucher expired), not to every exception.
- Share it through an internal starter so every service returns the same format.
::::
