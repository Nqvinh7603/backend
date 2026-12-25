---
status: hidden
title: "How do you choose log levels, why log to stdout in containers, and what does structured logging buy you?"
level: junior
access: pro
order: 710
subtopic: observability
tier: core
tags: [logging, structured-logging, container]
posts: [logging-tap-trung-elk-va-structured-log, twelve-factor-app]
related: [traceid-mdc-request-logging, centralized-logging-elk-architecture, twelve-factor-app-spring-boot]
quiz:
  question: "A client sends a malformed request and the API returns 400. Which log level is right?"
  options:
    - "ERROR, because the request failed and the user saw an error"
    - "Not ERROR: it is the client's mistake and needs no human action"
    - "ERROR with a full stack trace to make later debugging easier"
    - "ERROR, because any non-2xx response is a system failure"
  answer: 1
  why: "ERROR is only for system failures that need a human; client errors (400, 404) are not ERROR. Logging them at ERROR makes alerts noisy and hides real failures."
  wrong:
    - "The server did its job by rejecting bad input; nothing is broken for anyone to fix."
    - "A validation failure is an expected path; a stack trace per bad request only floods the logs."
    - "4xx means the client got it wrong. Only 5xx are system failures."
---

## Short answer

**ERROR** is a failure someone must handle, **WARN** an anomaly already handled, **INFO** an important business event, **DEBUG** for diagnosis, off in production. In containers, write logs to **stdout** as **JSON**.

```mermaid
flowchart TD
  Q["What happened?"] -->|"needs a human"| E["ERROR"]
  Q -->|"anomaly, handled"| W["WARN"]
  Q -->|"business event"| I["INFO"]
  Q -->|"diagnostic detail"| D["DEBUG, off in prod"]
  Q -->|"client sent bad data, 4xx"| N["Not an ERROR"]
```



**3 points to say:**

1. Client mistakes aren't ERROR.
2. Containers log to stdout.
3. JSON logs with fixed fields.

## 1. When is each level used?

Like a building's alarms: ERROR is the fire bell, call someone now; WARN is a yellow light; INFO is the visitor log; DEBUG is a camera turned on only to investigate.

- **ERROR**: a request failed from a **system fault** and needs an alert. Client errors (400, 404) are **not ERROR**, or alerts turn into noise.
- **WARN**: a retry succeeded, a fallback was used.
- **INFO**: startup, an order created, a job finished.
- **DEBUG**: turned on briefly for one logger via `/actuator/loggers`.

## 2. Why stdout?

Writing files inside a container means **losing logs** when it's deleted and files **filling the disk**. With stdout, an agent on the node (Fluent Bit, Vector) collects and ships them.

## 3. What does a JSON log look like?

```json
{"@timestamp":"2026-11-25T10:00:01Z","level":"INFO","service":"order",
 "traceId":"4bf92f35","orderId":"A123","msg":"order created"}
```

You can search by `orderId` and count errors per service; a stack trace stays in one field. Spring Boot 3.4+ enables it with `logging.structured.format.console=ecs`.

## Follow-up questions

- **How do you write a log line?** `log.error("payment failed for {}", id, ex)`: use `{}`, exception as the last argument.
- **Log everything?** No; logs cost storage, and never log sensitive data.
- **Paged all night for ERRORs that are 400s?** Validation failures logged at ERROR: log them at INFO, alert on the 5xx rate.
- **Trap:** "Log exceptions at ERROR in every layer." Log once where it's handled, to avoid duplicates.
