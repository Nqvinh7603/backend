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
    - "A validation failure is an expected path; a stack trace per bad request only makes the logs long and hard to read."
    - "4xx means the client got it wrong. Only 5xx are system failures."
---

## Short answer

ERROR needs a human, WARN is an anomaly already handled, INFO is a business event, and DEBUG stays off in production. Containers write JSON to stdout.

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

## 1. Choosing between ERROR, WARN, INFO and DEBUG

Suppose an alert that counts ERROR lines goes off at midnight, and the log shows only a client that got a 400 for leaving out the `email` field. The server was right to reject it and there is nothing to fix. Log those at INFO and keep ERROR for when the system really breaks: the DB connection is lost, or a payment dies halfway.

If the second attempt worked, or a fallback had to step in, that is WARN. INFO is for normal events worth remembering, such as an order created or a job finished. When you need a closer look, turn DEBUG on for one logger through `/actuator/loggers`.

## 2. Why containers should log to stdout

Every deploy starts a new container, and files inside the old one disappear. If the container lives long, the file grows until the disk is full. Write to stdout and Docker or Kubernetes keeps the output, then an agent on the node such as Fluent Bit or Vector collects and ships it.

## 3. JSON logs let you filter by field

```json
{"@timestamp":"2026-11-25T10:00:01Z","level":"INFO","service":"order",
 "traceId":"4bf92f35","orderId":"A123","msg":"order created"}
```

Each piece of information has its own field, so filtering `orderId` for `A123` finds it, and counting errors per `service` is just as easy. A multi-line stack trace stays inside one field. Spring Boot 3.4+ turns this on with `logging.structured.format.console=ecs`; field names then follow the ECS standard, for example `message` instead of `msg`.

## Follow-up questions

- **How do you write a log line?** `log.error("payment failed for {}", id, ex)`: use `{}` and put the exception last.
- **Should you log everything?** No. Storage costs money, and passwords, tokens and card numbers must never be logged.
- **Trap:** If every layer catches the exception, logs ERROR and rethrows it, one failure becomes three or four stack traces. Log it once, where it is handled.
