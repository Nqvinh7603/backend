---
title: "How do you choose log levels, why log to stdout in containers, and what does structured logging buy you?"
level: junior
access: free
order: 100
tags: [logging, structured-logging, container]
posts: [logging-tap-trung-elk-va-structured-log, twelve-factor-app]
related: [traceid-mdc-request-logging, centralized-logging-elk-architecture, twelve-factor-app-spring-boot]
---

## Short answer

ERROR is a failure someone must act on, WARN is an anomaly that was handled but deserves attention, INFO is a significant business event, and DEBUG is for diagnostics and stays off in production. In containers, log to stdout/stderr because the container filesystem is ephemeral and the runtime already captures stdout for an agent to ship. Structured logging writes each line as JSON with fixed fields, so machines can filter and aggregate without regex.

## Deep dive

### Log levels

- **ERROR:** a request failed because of a system fault and should alert. Client errors (400, 404) are not ERROR.
- **WARN:** a retry succeeded, a fallback was used, a certificate is about to expire.
- **INFO:** startup, order created, job finished — enough to reconstruct the story.
- **DEBUG/TRACE:** details, switched on temporarily per logger via the actuator `/actuator/loggers`.

### Why stdout

Writing to files in a container: logs vanish with the container, `kubectl logs` cannot read them, and growing files fill the node's disk. Per twelve-factor, the app only writes a stream; Fluent Bit/Vector run as a DaemonSet, read `/var/log/containers` and ship it, while the kubelet handles rotation.

### Structured logging

```json
{"@timestamp":"2026-11-25T10:00:01Z","level":"INFO","service":"order",
 "traceId":"4bf92f35","orderId":"A123","msg":"order created","durationMs":42}
```

Benefits: query `orderId:A123`, count errors per service, and multi-line messages do not break parsing (the stack trace lives in one field). Spring Boot 3.4+ supports it natively: `logging.structured.format.console=ecs` (or `logstash`, `gelf`); older versions use `logstash-logback-encoder`.

## Tips & follow-ups

- Strong signal: logs cost money (storage, indexing); log with intent, not on every loop iteration, and never log sensitive data.
- Use placeholders `log.info("order {}", id)` instead of string concatenation; pass the exception as the last argument to get the stack trace.
- Follow-up: "What about multi-line stack traces?" — JSON keeps them in one field, so the agent does not split them into many events.
- **Common misconception:** log every exception at ERROR in every layer; log it once where it is handled to avoid duplicates.
