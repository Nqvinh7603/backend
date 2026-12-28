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
### What logs are for
**Metrics** answer "is something wrong", **traces** "which hop is slow", **logs** "what exactly happened to this request". Logs cost the most, so write only what helps rebuild events.

- Count errors and latency with metrics, not log lines
- Good logs carry context: id, outcome, reason
- `payment failed orderId=98765 code=24` is usable
- Keep audit logs separate and immutable

### Choosing a log level
Ask "**who needs to read this line, and when**". ERROR must be worth waking the on-call engineer, so not for bad user input.

| Level | When |
| --- | --- |
| ERROR | the system couldn't do its job; a human needed |
| WARN | abnormal but handled |
| INFO | business events, app lifecycle |
| DEBUG | investigation, off by default |

### Structured logs and MDC
**JSON** logs with fixed field names let you filter `orderId:98765` without regex. **MDC** puts the `traceId` on every line of a request, but it's a ThreadLocal.

```java
log.atInfo()
   .addKeyValue("orderId", order.id())
   .addKeyValue("provider", r.provider())
   .log("payment succeeded");
// Boot 3.4+: logging.structured.format.console=ecs
```

### Sensitive data
Per-request metadata (method, path, status, duration, traceId) covers most needs. Mask sensitive data **inside the application**, not later in the pipeline.

- Never log passwords, tokens, `Authorization`, `Cookie`
- Never log OTPs, full card numbers, CVV
- No `log.info("{}", user)` with Lombok `@Data`
- Logs are personal data: they need a retention limit

### The central log pipeline
The app only writes to **stdout**; an agent on the node ships it to storage. Logs survive after the pod is gone.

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
- Use `{}` parameters, not string concatenation.
- `MDC.clear()` after each request; use a `TaskDecorator` for pools.
- Loki indexes only labels, so it's cheap; Elasticsearch indexes full text.
### Interview points
- Why log to stdout in containers? → Files die with the pod; agents collect stdout.
- What do structured logs buy you? → Filter and count by field, link to traces.
- `traceId` lost after `@Async`? → MDC is a ThreadLocal; copy it yourself.
### Common mistakes
- Log-and-rethrow at every layer: one error, three stack traces.
- DEBUG per request in production; the log cluster dies before the app.
- User-supplied keys as field names, blowing the 1,000-field limit.
::::

`Payment failed`. That is the line the engineer on call finds, repeated hundreds of times over 30 pods, at 2 a.m. while 5% of payments are failing. There is no order id and no request id. Grepping pod by pod, it takes 40 minutes to piece together what happened to a single customer.

The reflex the next morning is usually "log more". This team had tried that the week before: someone turned on DEBUG in production, the logs reached 1.24 TB a day, and the Elasticsearch cluster ran out of disk before the app had any trouble. What is missing here is information in each line.

## Give every line an id to search by

The line `payment failed orderId=98765 provider=vnpay code=24` tells you which order, which provider and which error. Written as JSON, `orderId` is a field of its own, so you can filter on it without a regex. Spring Boot has had this built in since 3.4:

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

`addKeyValue` adds a field to that one line. You don't have to write `traceId` and `spanId`: with Micrometer Tracing they appear on every line of the same request. Find one failing line, filter by its `traceId`, and you get the whole story, including the parts in other services.

If you turned it on and still see plain text, check whether the project has a `logback-spring.xml`. That file replaces the default configuration, so `StructuredLogEncoder` has to be declared in it.

## Another thread has no traceId

Those two ids live in the MDC, a map attached to the running thread. When work moves to `@Async`, a `CompletableFuture` or your own executor, it moves to another thread, and the log lines there lose the ids. Declare a `TaskDecorator` that copies the map over and puts things back when the work is done.

Anything you `MDC.put` yourself has to be cleaned up in a `finally`. Threads are reused for later requests, so if you forget, one customer's log lines carry another customer's id, and whoever reads them will believe it.

## Which lines are worth waking someone for

I choose the level by thinking about who will read the line. ERROR needs a person, such as losing the database after retries. WARN is something odd that the app dealt with. INFO is for business events such as a successful payment. DEBUG stays off; when you need it, turn it on for one package through `/actuator/loggers` and then off again. A customer mistyping a password or calling a path that doesn't exist is an ordinary event. Log those as ERROR and within days nobody looks at ERROR any more.

Log each exception once, where it is handled, usually in `@RestControllerAdvice`. Lower layers add context and rethrow. If every layer logs and rethrows, one failure shows up as three stack traces and your error counts are wrong too.

Some things must not be logged at any level: passwords, tokens, the `Authorization` and `Cookie` headers, one-time codes, card numbers, national id numbers. Stop them inside the app. If you wait for Logstash to mask them, they are already in a file on the node. The most common leak looks harmless: `log.info("Updated {}", user)`, where `User` has Lombok's `@Data` and `toString` prints the password hash.

## Collecting them in one place

The app only writes to stdout. On each node an agent such as Fluent Bit reads the logs, adds the pod name and sends them on. That way the logs survive when a pod is deleted, and if the log store dies it doesn't take the app with it.

```mermaid
flowchart LR
  A["App: JSON to stdout"] --> F["Agent on the node"]
  F --> ES[("Elasticsearch")]
  F -.->|cheaper| LO[("Loki")]
  A -.->|OTLP| C["OTel Collector"]
```

To choose where to store them, look at how your team searches. Loki only indexes a few labels, such as service name and environment, so it is much cheaper. It fits when you usually know which service and what time, and then filter the content. Don't use `userId` or `traceId` as a label: with that many different values Loki slows right down. Elasticsearch indexes all of the content and finds any word quickly, but it needs more disk, more RAM and someone to look after the cluster.

For a small team that already uses Grafana, I would choose Loki. If you often need full-text search, or the security people need to analyse logs, Elasticsearch is worth the money. If nobody has time to look after either, use your cloud's logging service and keep an eye on the bill.

## Exercises

### Exercise 1: Review a "safe, masked" logging filter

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

### Exercise 2: The log cluster's disk is nearly full

The Elasticsearch disk is at 92%. There are 40 pods, each with 150 requests a second, 4 log lines per request, 600 bytes per line, 1 replica, and 14 days of retention. Work out the volume, what you do in the first 15 minutes, and the real fix.

::::deep[Solution to Exercise 2]
40 × 150 × 4 = 24,000 lines a second, times 600 bytes is 14.4 MB a second, about 1.24 TB a day. Assume the size on disk is close to the raw logs, double it for the replica, and 14 days is about 35 TB.

In the first 15 minutes, count by `service.name` and `log.level` to find the noisiest service, lower its level through `/actuator/loggers`, then delete a few of the oldest indices early.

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
