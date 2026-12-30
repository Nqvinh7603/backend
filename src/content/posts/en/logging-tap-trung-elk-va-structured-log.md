---
title: "Logging for backends: log levels, structured logs, MDC and a centralized log pipeline with ELK or Loki"
description: "Two in the morning, 5% of payments fail, the logs are spread over 30 pods and no line has an order id. How to write logs so that next time one filter finds it: Spring Boot's built-in JSON logs, a traceId that follows the request, what must never be logged, and Elasticsearch or Loki."
date: 2026-11-19
area: devops-tooling
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [logging, elk, structured-logging, mdc, observability]
---

:::summary
A log line is useful when the person reading it at night can tell at once which order and which request it is about. Write JSON logs with fixed fields, let the traceId follow the request, and use ERROR only for things worth waking someone up. The app writes to stdout, and an agent outside it collects the lines into Elasticsearch or Loki.
:::

::::sheet
### How logs differ from metrics and traces
Metrics show whether something is wrong, traces show which hop is slow, and logs show what happened to one request. Logs cost the most, so write only what you need.

- Count errors and measure latency with metrics
- A good log line has an id, outcome and reason
- `payment failed orderId=98765 code=24` names the order and error
- Keep audit logs separate and append-only

### Choosing a log level: ERROR, WARN, INFO, DEBUG
Choose the level by who needs to read the line. ERROR is for failures the on-call engineer must handle, not bad user input.

| Level | When |
| --- | --- |
| ERROR | the system failed and needs a person |
| WARN | abnormal but handled |
| INFO | business events, app start and stop |
| DEBUG | investigation, off by default |

### JSON structured logs and MDC
**Structured logs** are JSON with fixed fields, so you can filter `orderId:98765` without a regex. **MDC** puts the `traceId` on every line of a request, but doesn't follow work to another thread.

```java
log.atInfo()
   .addKeyValue("orderId", order.id())
   .addKeyValue("provider", r.provider())
   .log("payment succeeded");
// Boot 3.4+: logging.structured.format.console=ecs
```

### Sensitive data to keep out of logs
Method, path, status, duration and traceId cover most needs. Stop sensitive data inside the application, before it reaches a log file.

- Never log passwords, tokens, `Authorization` or `Cookie`
- Never log OTPs, full card numbers or CVVs
- Don't call `log.info("{}", user)` with Lombok `@Data`
- Logs hold personal data, so limit their retention

### Centralized logging with ELK or Loki
The app only writes to **stdout**, and an agent on the node ships the logs. They survive when the pod is deleted.

```mermaid
flowchart TD
  A["Spring Boot: JSON to stdout"] --> N["Log file on the node"]
  N --> F["Agent: Fluent Bit, Filebeat"]
  F --> Q[("Kafka, optional")]
  Q --> ES[("Elasticsearch / OpenSearch")]
  ES --> K["Kibana"]
  F -.->|cheaper| LO[("Loki + Grafana")]
```

### Remember
- Log each error once, where it's handled.
- Pass values with `{}` instead of concatenating strings.
- Call `MDC.clear()` after each request; pools need a `TaskDecorator`.
- Loki indexes only labels, so it's cheap; Elasticsearch indexes full text.
### Interview points
- Why log to stdout in containers? → Files disappear with the pod; agents collect stdout.
- What do structured logs give you? → Filtering and counting by field, and links to traces.
- Why is `traceId` lost after `@Async`? → MDC is a ThreadLocal, so you must copy it.
### Common mistakes
- Every layer logs and rethrows, so one error becomes three stack traces.
- DEBUG on every production request fills the log cluster's disk.
- User-supplied keys become field names and exceed the 1,000-field limit.
::::

`Payment failed`. That is the line the engineer on call finds, repeated hundreds of times over 30 pods, at 2 a.m. while 5% of payments are failing. There is no order id or request id, so grepping pod by pod takes 40 minutes to piece together one customer's story. Logging more doesn't help either: the week before, someone turned on DEBUG in production, the logs reached 1.24 TB a day and Elasticsearch ran out of disk.

## Writing JSON structured logs in Spring Boot

**A log line must say which order, which provider and which error. Written as JSON, each one is its own field you can filter on without a regex.**

Spring Boot has had this built in since 3.4:

```properties
# application-prod.properties (Spring Boot 3.4+ and 4.x); keep text logs locally
# ecs, or logstash, gelf
logging.structured.format.console=ecs
logging.structured.ecs.service.name=order-service
logging.structured.ecs.service.environment=prod
```

```java
log.atInfo()
   .addKeyValue("orderId", order.id())        // its own JSON field, filterable as orderId:98765
   .addKeyValue("provider", r.provider())
   .log("payment succeeded");
// {"@timestamp":"...","log":{"level":"INFO","logger":"PaymentService"},"service":{"name":"order-service",
//  "environment":"prod"},"message":"payment succeeded","traceId":"4bf92f35...","spanId":"00f067aa...",
//  "orderId":98765,"provider":"vnpay", ...}
```

- `addKeyValue` adds a field to that one line.
- `traceId` and `spanId` appear by themselves with Micrometer Tracing. Filter by `traceId` and you see every log line of that request, including those from other services.
- If you still see plain text, look for a `logback-spring.xml`. That file replaces the default configuration, so `StructuredLogEncoder` has to be declared in it.

## Keeping the traceId in MDC across threads

**The `traceId` lives in the MDC, a map attached to the running thread, so it is lost when work moves to `@Async`, a `CompletableFuture` or your own executor.**

- Declare a `TaskDecorator` that copies the map to the new thread and restores that thread's old map when the work is done.
- Anything you `MDC.put` yourself has to be cleaned up in a `finally`. Threads are reused, so if you forget, one customer's log lines carry another customer's id.

## Choosing log levels and blocking sensitive data

**ERROR is only for things that need a person. Passwords, tokens and card numbers must not be logged at any level.**

| Level | Use it for |
| --- | --- |
| ERROR | Something that needs a person, such as losing the database after retries |
| WARN | Something odd that the app dealt with |
| INFO | Business events such as a successful payment |
| DEBUG | Off; turn it on for one package through `/actuator/loggers`, then off again |

- If a mistyped password is logged as ERROR, within days nobody looks at ERROR any more.
- Log each exception once, where it is handled, usually in `@RestControllerAdvice`. If every layer logs and rethrows, your error counts are wrong.
- Also stop the `Authorization` and `Cookie` headers, one-time codes and national id numbers inside the app. If you wait for Logstash to mask them, they are already in a file on the node.
- Be careful with `log.info("Updated {}", user)`: if `User` has Lombok's `@Data`, `toString` prints the password hash.

## Collecting logs in Elasticsearch or Loki

**The app only writes to stdout; an agent such as Fluent Bit on each node ships the logs. They survive a deleted pod, and the app survives a broken log store.**

```mermaid
flowchart LR
  A["App: JSON to stdout"] --> F["Agent on the node"]
  F --> ES[("Elasticsearch")]
  F -.->|cheaper| LO[("Loki")]
  A -.->|OTLP| C["OTel Collector"]
```

| | Loki | Elasticsearch |
| --- | --- | --- |
| Indexes | A few labels, such as service name and environment | All of the content |
| Cost | Much cheaper | More disk, more RAM, someone to look after the cluster |
| Fits when | You know which service and what time; a small team already uses Grafana | You often need full-text search, or security people analyse the logs |

With Loki, don't use `userId` or `traceId` as a label: with that many different values it slows right down. If nobody on the team can run either, use your cloud's logging service and track the monthly cost.

## Exercises

### Exercise 1: Find the problems in a request logging filter

This filter was introduced as safe. Find at least three problems, then think of a test that proves the worst one.

```java
protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
        throws ServletException, IOException {
    MDC.put("userId", req.getHeader("X-User-Id"));
    var wrapped = new ContentCachingRequestWrapper(req);
    chain.doFilter(wrapped, res);
    String body = new String(wrapped.getContentAsByteArray(), UTF_8);
    log.info("{} {} auth={} body={}", req.getMethod(), req.getRequestURI(),
             req.getHeader("Authorization"), LogMasker.mask(body));
}
```

::::deep[Solution to Exercise 1]
The `Authorization` header is printed in full. `LogMasker` is only applied to the body. Drop this header from the log altogether.

The body is logged for every endpoint, login and payment included, with no limit on length. All you need is the method, path, status and duration, and the filter is missing exactly the last two.

`MDC.put` has no cleanup in a `finally`, so the next request on that thread carries the wrong `userId`. Taking `userId` from a header the client sends can't be trusted either.

If `chain.doFilter` throws, there is no log line at all, just when you need it most. Move the logging into the `finally` as well.

Test: call `/login` with `Authorization: Bearer x`, read the log with `OutputCaptureExtension`, and check that neither `Bearer x` nor the password is in it.
::::

### Exercise 2: Work out log volume when the disk is nearly full

The Elasticsearch disk is at 92%. There are 40 pods, each with 150 requests a second, 4 log lines per request, 600 bytes per line, 1 replica, and 14 days of retention. Work out the volume, what you do in the first 15 minutes, and the real fix.

::::deep[Solution to Exercise 2]
40 × 150 × 4 = 24,000 lines a second, times 600 bytes is 14.4 MB a second, about 1.24 TB a day. Assume the size on disk is close to the raw logs, double it for the replica, and 14 days is about 35 TB.

In the first 15 minutes, count by `service.name` and `log.level` to find the service that logs the most, lower its level through `/actuator/loggers`, then delete a few of the oldest indices early.

The real fix is one INFO line per request, which brings 14 days down to about 8.7 TB. Drop access logs for health checks. Keep error logs longer than INFO.
::::

## Useful phrases for interviews

- "We log JSON with a shared schema, so every line has a trace id and a service name."
- "An exception is logged once, where it's handled; lower layers just add context and rethrow."
- "Client errors like validation failures are INFO, not ERROR, so ERROR stays actionable."
- "MDC is thread-local, so our executors copy it with a task decorator."
- "Tokens and passwords are masked before the line leaves the process."
- "The app only writes to stdout; a DaemonSet agent ships logs with a disk buffer."
- "Loki indexes labels only, so it's much cheaper but slower for full-text search."
- "Most of our log cost came from DEBUG logging per request; cutting it saved four times the storage."
