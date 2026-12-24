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

Errors follow **RFC 9457 (Problem Details)**, plus a **stable `code`** for machines and a **`traceId`** to find the logs. **Never return stack traces**.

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

## 1. What does an error response look like?

Like a repair-shop fault slip: an error code for the technician, a description for the customer, a slip number to find the file.

```json
{ "type": "https://errors.acme.vn/order-out-of-stock", "status": 409,
  "detail": "SKU-123 has only 2 left",
  "code": "ORDER_OUT_OF_STOCK", "traceId": "4bf92f3577b34da6" }
```

## 2. Why no stack traces?

- **Leaks internals**: table names, SQL, library versions, all useful to attackers.
- **Useless to users**: they can't read it.
- **Use `traceId`**: details are in the logs, found by this id.

Spring Boot doesn't return stack traces by default; don't turn them on in production.

## 3. What does a multi-service system need?

- **A shared catalogue of error codes**, documented; rewording a message never breaks clients.
- **The gateway maps downstream errors** into ones meaningful to the client, keeping the `traceId`.
- Use Spring's **`ProblemDetail`**, adding `code` and `traceId` with `setProperty(...)`.

## Follow-up questions

- **Where does translation happen?** On the client by `code`, or on the server by `Accept-Language`.
- **How should a login API report errors?** The same message for "no such user" and "wrong password".
- **Trap:** "Send exception details so the frontend can debug fast." Debug with the `traceId` and logs.
