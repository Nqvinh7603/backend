---
title: "How do you choose log levels, why log to stdout in containers, and what does structured logging buy you?"
level: junior
access: free
order: 510
subtopic: observability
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
---

## Short answer

**ERROR** is a failure that needs a human, **WARN** is an anomaly already handled, **INFO** is an important business event, **DEBUG** is for diagnosis and off in production. In a container, log to **stdout** as **JSON with fixed fields**.

```mermaid
flowchart TD
  Q["What happened?"] -->|"needs a human"| E["ERROR"]
  Q -->|"anomaly, handled"| W["WARN"]
  Q -->|"business event"| I["INFO"]
  Q -->|"diagnostic detail"| D["DEBUG, off in prod"]
  Q -->|"client sent bad data, 4xx"| N["Not an ERROR"]
```

**3 points to say:**

1. **ERROR only when a human must act**; client errors (4xx) are not ERRORs; log an exception **once**, where it is handled.
2. Containers log to **stdout/stderr**: the container filesystem is temporary and the runtime already collects stdout for the **agent**.
3. **Structured logging**: each line is JSON with fixed fields plus **traceId**; use **placeholders**, exception as the last argument.

## 1. When is each level used?

- **ERROR**: a request failed due to **a system fault**, worth alerting. Client errors (400, 404) are **not ERROR**.
- **WARN**: a retry succeeded, a fallback was used, config about to expire.
- **INFO**: startup, an order created, a job finished: **enough to reconstruct the story**.
- **DEBUG/TRACE**: detail, **enabled temporarily per logger** via `/actuator/loggers`.

## 2. Why log to stdout?

- Writing files inside a container: deleting the container **loses the logs**, `kubectl logs` can't read them, files grow and **fill the node's disk**.
- Per **12-factor**: the app only writes a stream; Fluent Bit/Vector (DaemonSet) reads `/var/log/containers` and ships it; the kubelet handles rotation.

## 3. What does structured logging look like?

```json
{"@timestamp":"2026-11-25T10:00:01Z","level":"INFO","service":"order",
 "traceId":"4bf92f35","orderId":"A123","msg":"order created","durationMs":42}
```

- Query `orderId:A123`, count errors per service.
- **Newlines don't break it**: the stack trace lives in one field.
- Spring Boot **3.4+** supports it natively: `logging.structured.format.console=ecs` (or `logstash`, `gelf`); older versions use `logstash-logback-encoder`.

## 4. How do you write a log statement properly?

```java
log.info("order {} created", id);              // placeholder, no string concatenation
log.error("payment failed for {}", id, ex);    // exception as the last argument → stack trace
```

## Follow-up questions

- **Is logging expensive?** Yes (storage, indexing): log deliberately, not per loop iteration, and never sensitive data.
- **Multi-line stack traces?** JSON keeps them in one field, so the agent doesn't split them into many events.
- **Trap:** "Log every exception at ERROR in every layer." Log once where it's handled, to avoid duplicates.

::::deep[Why client errors aren't ERROR]
ERROR is usually tied to alerts and on-call. If every 404 or 400 from a user typo is ERROR, the count rises with traffic and user behaviour, alerts become noise, and real system faults get buried. Client errors belong at INFO, or WARN when they spike unusually, and are tracked with a 4xx-rate metric.
::::
