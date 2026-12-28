---
status: hidden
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
  wrong:
    - "`message` is written for people: reword it or translate it and the client's logic breaks."
    - "One `409` covers many conflicts, such as out of stock, duplicate order or version mismatch. The status cannot tell them apart."
    - "A stack trace leaks internals, so it is never sent to clients. Exception names also change with every refactor."
---

## Short answer

Error bodies follow RFC 9457 (Problem Details), plus a stable `code` field for machines and a `traceId` for finding the logs. Stack traces are written to the log only and never sent to clients.

```mermaid
flowchart TD
  X["business exception<br/>carries ErrorCode"] --> A["@RestControllerAdvice"]
  A --> P["ProblemDetail RFC 9457"]
  P --> M["stable code for machines"]
  P --> T["traceId for log lookup"]
  A -->|"stack trace"| L["written to log only"]
```

**3 points to say:**

1. The body follows RFC 9457.
2. Clients rely on `code`.
3. Stack traces stay in the logs.

## 1. Clients branch on `code`, people read `detail`

A mobile app gets a `409` when placing an order. The status alone doesn't say whether the item is out of stock or the order is a duplicate, so the body has to:

```json
{ "type": "https://errors.acme.vn/order-out-of-stock", "status": 409,
  "detail": "SKU-123 has only 2 left",
  "code": "ORDER_OUT_OF_STOCK", "traceId": "4bf92f3577b34da6" }
```

The app compares `code` with `ORDER_OUT_OF_STOCK` and shows the right screen. `detail` is for people, so rewording or translating it doesn't break the app.

## 2. Stack traces reveal table names, SQL and library versions

An attacker reading a stack trace learns which libraries you run and which versions, then looks up published vulnerabilities for exactly those. Users can't do anything with it.

A customer reporting a problem only needs to send the `traceId`; search the logs for it and the full exception is there. Spring Boot doesn't return stack traces by default, so don't turn them on in production.

## 3. All services share one list of `code` values

If the order service returns `OUT_OF_STOCK` and the inventory service returns `NO_STOCK` for the same error, clients have to handle both. Keep one documented list of error codes and never change the meaning of a published one.

The gateway turns downstream errors into ones the client understands and keeps the `traceId`. In Spring, `@RestControllerAdvice` returns a `ProblemDetail`, with `code` and `traceId` added through `setProperty(...)`.

## Follow-up questions

- **Where are error messages translated?** On the client by `code`, or on the server from the `Accept-Language` header.
- **How should a login API report errors?** With the same message for an unknown user and a wrong password, so nobody can probe which emails have accounts.
- **Trap:** Returning exception details so the frontend can debug means anyone calling the API can read them too. A `traceId` is enough to find the log line.
