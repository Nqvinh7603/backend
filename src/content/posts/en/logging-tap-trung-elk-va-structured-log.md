---
title: "Logging for backends: log levels, structured logs, MDC and a centralized log pipeline with ELK or Loki"
description: "What to log at which level, why structured JSON logs, carrying traceId and MDC across thread pools, never leaking passwords or tokens, logging requests and responses safely in Spring Boot, and the centralized pipeline stdout → Fluent Bit → Elasticsearch/Kibana or Loki, with how to estimate volume and cost."
date: 2026-11-19
area: devops-tooling
level: mid
kind: concept
series: backend-advanced
tags: [logging, elk, structured-logging, mdc, observability]
---

During an incident, logs are the first thing people open, and usually when they discover the logs lack context, are too noisy, or are scattered across 30 pods. This post covers writing logs machines can read, linking them to traces, not leaking sensitive data, and collecting them in one place. Tracing and context propagation are in the post on [distributed tracing with OpenTelemetry](/en/posts/distributed-tracing-opentelemetry).

:::summary
- Levels mean something: ERROR needs a human, WARN is unusual but handled, INFO is a business event, DEBUG is only on while investigating.
- Write **structured JSON logs** with fixed fields (`traceId`, `orderId`, `userId`) so you can filter and count, instead of grepping prose.
- Log each error **once**, where it's handled; don't "log and rethrow" at every layer.
- MDC puts `traceId` on every log line of a request, but it's a ThreadLocal: across thread pools you must carry it yourself.
- Never log passwords, tokens, full card numbers, OTPs; mask in the application, don't rely on the pipeline.
- The app writes to stdout; a node agent (Fluent Bit, Filebeat, OTel Collector) ships to Elasticsearch/OpenSearch or Loki.
- #1 trap: DEBUG logging every request in production. A few dozen pods make terabytes a day, and the log cluster dies before the app does.

**Picture it:** logs are an aircraft's black box: they must record enough to reconstruct what happened, but not every noise in the cabin, and they must be somewhere you can find them after the crash.
:::

**At a glance:**

```mermaid
flowchart LR
  A[Spring Boot writes JSON to stdout] --> N[Container log file on the node]
  N --> F[Agent: Fluent Bit / Filebeat]
  F --> Q[(Kafka, optional)]
  Q --> L[Logstash: parse, enrich]
  F --> L
  L --> ES[(Elasticsearch / OpenSearch)]
  ES --> K[Kibana: search, dashboards, alerts]
  F -.->|cheaper alternative| LO[(Loki + Grafana)]
```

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

## 1. Logs, metrics, traces: what logs are for

**Key idea:** metrics answer "is something wrong, how badly", traces answer "which hop is slow or failing", logs answer "exactly what happened to this request". Logs are the most expensive of the three, so only log what helps reconstruct events.

- Count errors and measure latency with metrics (cheap, pre-aggregated), not by counting log lines.
- A good log line has **context**: entity ids, the outcome, the reason. `Payment failed` is useless; `payment failed orderId=98765 provider=vnpay code=24 reason=user_cancelled` is usable.
- Logs are also evidence: audit logs (who did what, when) have retention requirements and must not be altered, so keep them apart from application logs.

## 2. Log levels and what to log

**Key idea:** choose the level by asking "who needs to read this line, and when". ERROR should be able to wake the on-call engineer, so don't use it for user input mistakes.

| Level | When | Example |
| --- | --- | --- |
| ERROR | the system can't do what it must, a human should look | DB unreachable after retries, outbox stuck, unexpected `500` |
| WARN | unusual but handled, or trouble coming | retry #2 succeeded, pool nearly exhausted, falling back to a default because config is missing |
| INFO | business and lifecycle events | order created, payment succeeded, app started with profile `prod` |
| DEBUG | detail for investigation, off by default | parameters of an outbound call, branches in logic |
| TRACE | extremely detailed, mostly inside libraries | every byte sent |

- Validation errors, `404`, wrong passwords are normal client behaviour: INFO or not logged at all (you have metrics), not ERROR.
- Log each exception **once** with its stack trace, at the layer that decides how to handle it (usually a `@RestControllerAdvice` or the consumer loop). Lower layers add context and rethrow.
- Use parameters, not concatenation: `log.info("Order {} paid", orderId)` doesn't build the string when the level is off.
- Change levels at runtime without a deploy: `POST /actuator/loggers/com.shop.payment` with `{"configuredLevel":"DEBUG"}`, and remember to set it back; that endpoint and how to lock it down are covered in [Spring Boot Actuator and production monitoring](/en/posts/spring-boot-actuator-va-giam-sat-production).

:::pitfall[Logging and rethrowing at every layer]{level=mid}
The repository logs and rethrows, the service logs and rethrows, the controller advice logs again: one error becomes three identical stack traces, error counts triple, and readers can't tell where it started. Rule: either handle it (and log), or rethrow (optionally wrapping with context), never both.
:::

## 3. Structured logs: JSON instead of prose

**Key idea:** JSON logs with fixed field names let you filter `orderId:98765`, count by `errorCode` and join with traces via `traceId`, without writing a regex for every sentence shape.

- Spring Boot 3.4 and later has it built in: `logging.structured.format.console=ecs` (or `logstash`, `gelf`). Older versions use `logstash-logback-encoder`.
- Fields on every line: time (UTC, ISO-8601), level, logger, message, `service.name`, environment, `traceId`, `spanId`. Business fields per event.
- SLF4J 2 has a fluent API for structured fields: `log.atInfo().addKeyValue("orderId", id).addKeyValue("amount", amount).log("order paid")`.
- Keep field names consistent company-wide (ECS or OpenTelemetry semantic conventions), otherwise each service has its own `user_id`, `userId`, `uid` and nothing can be queried together.

::::deep[Structured log configuration and a sample line]
```properties
# application.properties (Spring Boot 3.4+)
logging.structured.format.console=ecs
logging.structured.ecs.service.name=order-service
logging.structured.ecs.service.environment=prod
logging.level.root=INFO
logging.level.com.shop=INFO
```

```java
@Slf4j
@Service
class PaymentService {
    void onPaid(Order order, PaymentResult r) {
        log.atInfo()
           .addKeyValue("orderId", order.id())
           .addKeyValue("amount", order.total())
           .addKeyValue("provider", r.provider())
           .log("payment succeeded");
    }
}
```

One line on stdout (wrapped for readability):

```json
{"@timestamp":"2026-11-19T03:15:42.118Z","log.level":"INFO","process.thread.name":"http-nio-8080-exec-7",
 "log.logger":"com.shop.payment.PaymentService","message":"payment succeeded",
 "orderId":98765,"amount":150000,"provider":"vnpay",
 "traceId":"4bf92f3577b34da6a3ce929d0e0e4736","spanId":"00f067aa0ba902b7",
 "service.name":"order-service","service.environment":"prod","ecs.version":"8.11"}
```

Locally, keep the text format for human eyes: enable the structured format only in the `prod` profile or via an environment variable.
::::

## 4. MDC and correlation ids

**Key idea:** MDC (Mapped Diagnostic Context) is a map tied to the current thread; the logger adds its values to every log line. Micrometer Tracing or OpenTelemetry already put `traceId` and `spanId` there; add `userId` or `tenantId` if you need them.

- On the way in, a filter reads or creates the trace id (the `traceparent` header) and puts it in MDC; when the request ends you must `MDC.clear()`, or the next request on that pooled thread carries the old id.
- MDC is a **ThreadLocal**: handing work to `@Async`, `CompletableFuture` or your own executor loses it. Use a `TaskDecorator` that copies MDC, or the context-propagation library (Spring Boot does this for executors it manages when tracing is on).
- Across Kafka: put the trace id in a message header; the consumer reads it and puts it back into MDC.
- Return the `traceId` in error responses (`ProblemDetail`) so users can report a reference.

::::deep[A TaskDecorator that copies MDC to another thread]
```java
@Bean
ThreadPoolTaskExecutor reportExecutor() {
    ThreadPoolTaskExecutor ex = new ThreadPoolTaskExecutor();
    ex.setCorePoolSize(4);
    ex.setTaskDecorator(task -> {
        Map<String, String> context = MDC.getCopyOfContextMap();   // captured on the calling thread
        return () -> {
            Map<String, String> previous = MDC.getCopyOfContextMap();
            if (context != null) MDC.setContextMap(context); else MDC.clear();
            try { task.run(); }
            finally {                                              // restore the pool thread's state
                if (previous != null) MDC.setContextMap(previous); else MDC.clear();
            }
        };
    });
    ex.initialize();
    return ex;
}
```

Virtual threads are threads too, and MDC is still their ThreadLocal: creating a new virtual thread per task still needs context passed as above. See [ExecutorService and virtual threads](/en/posts/executorservice-va-virtual-thread).
::::

## 5. Logging requests/responses and sensitive data

**Key idea:** logging metadata for every request (method, path, status, duration, traceId) covers most needs; log bodies only when needed, size-capped, and always masked before they're written.

- One access-log line per request: Tomcat access log, the gateway/Ingress log, or a `OncePerRequestFilter` writing `method path status durationMs`.
- Bodies: wrap with `ContentCachingRequestWrapper`/`ContentCachingResponseWrapper` so they can be re-read, cap at a few KB, skip file uploads and the login and payment endpoints.
- Never log: passwords, access/refresh tokens, `Authorization` and `Cookie` headers, OTPs, full card numbers and CVV (PCI DSS forbids storing CVV), national id numbers. Emails and phone numbers: partially masked if you really need them.
- Mask in the application (a Logback encoder/converter, or a mask function when building the message), not in Logstash: once data leaves the process it's already in a file on the node and in a Kafka buffer.
- Logs are personal data under data-protection law: they have a retention period, access rules and deletion rights.

:::pitfall[An entity's `toString()` dumps everything into the log]{level=senior}
`log.info("Updated {}", user)` with Lombok's `@Data` prints every field: password hash, phone number, address. Worse with lazy JPA relations: `toString()` triggers queries, or recurses forever across a two-way relation. Log the id and a few chosen fields, exclude sensitive fields from `toString()` (`@ToString.Exclude`), and never log a whole request DTO that contains a password.
:::

## 6. A centralized log pipeline

**Key idea:** the application only writes to stdout; the platform collects, parses, stores and indexes. The app then doesn't depend on the logging system, and logs survive after the pod is deleted.

1. **Write**: the container writes stdout/stderr; the runtime stores it as files on the node (`/var/log/pods/...`), with rotation.
2. **Collect**: an agent running as a DaemonSet (Fluent Bit, Filebeat, Vector, OTel Collector) tails the files, adds Kubernetes metadata (namespace, pod, labels) and ships them. The agent should buffer on disk so nothing is lost when the destination is briefly down.
3. **Buffer (optional)**: Kafka between the agent and storage, for high volume or a storage tier that often falls behind.
4. **Process**: Logstash or an Elasticsearch ingest pipeline: parse non-JSON lines, rename fields, drop junk.
5. **Store and search**: Elasticsearch/OpenSearch with daily indices (data streams) and an ILM lifecycle: hot for a few days, warm, then delete; Kibana for search, dashboards and alerts.

:::tradeoff[Elasticsearch/OpenSearch or Loki]{level=senior}
- **Elasticsearch/OpenSearch**: full-text indexes every field, any-word search is fast, strong aggregations. Expensive: indexing typically makes storage about the size of the raw logs or bigger, needs RAM and cluster operations (shards, mappings, ILM). Uncontrolled dynamic fields cause "mapping explosion".
- **Loki**: indexes only **labels** (service, namespace, level); content is compressed into chunks on object storage (S3). Much cheaper, light to operate, pairs with Grafana. Searching content means scanning chunks, slow over wide time ranges; high-cardinality labels (userId, traceId) break it, so they must stay in the content.
- In practice: Loki for high-volume operational logs, Elasticsearch when you need complex search or security analytics; cloud services (CloudWatch, Cloud Logging) when you don't want to run it yourself.
:::

::::deep[What breaks when you run a log cluster]
- **Backpressure**: Elasticsearch slows down, the agent's buffer fills and it starts dropping logs; worse, an app logging synchronously over the network stalls with it. That's why the app only writes to stdout or a local file.
- **Logback `AsyncAppender`**: the queue holds 256 events by default; with less than 20% free it drops TRACE/DEBUG/INFO and keeps only WARN/ERROR; `neverBlock=false` (the default) means a full queue blocks business threads. Choose deliberately: lose logs or slow requests.
- **Multi-line entries**: a Java stack trace gets split into a dozen records by the agent if it isn't JSON. JSON logs fix this at the root (the stack trace lives in one field).
- **Dynamic fields**: `addKeyValue(userInput, value)` with keys sent by users makes the field count grow without bound; Elasticsearch caps an index at 1,000 fields by default and starts rejecting documents.
- **Clocks**: use the time the log was written (`@timestamp` from the app), not when the agent received it, or event order is wrong whenever the agent lags.
::::

## Exercises

### Exercise 1: A masking function for logs

Write `LogMasker.mask(String)` that masks: the token after `Bearer`, values of the JSON fields `password`, `secret`, `otp`, `cvv`, card numbers of 13–19 digits (keep the last 4, mask only when they pass the Luhn check so long order ids aren't masked), and emails (keep the first character and the domain).

::::deep[Solution to Exercise 1]
```java
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class LogMasker {
    private static final Pattern BEARER = Pattern.compile("(?i)(bearer\\s+)[A-Za-z0-9._~+/=-]+");
    private static final Pattern SECRET_FIELD =
            Pattern.compile("(?i)(\"(?:password|secret|otp|cvv)\"\\s*:\\s*\")[^\"]*(\")");
    private static final Pattern CARD = Pattern.compile("\\b(?:\\d[ -]?){12,18}\\d\\b");   // 13–19 digits
    private static final Pattern EMAIL =
            Pattern.compile("\\b([A-Za-z0-9._%+-])[A-Za-z0-9._%+-]*(@[A-Za-z0-9.-]+\\.[A-Za-z]{2,})\\b");

    static String mask(String line) {
        String s = BEARER.matcher(line).replaceAll("$1***");
        s = SECRET_FIELD.matcher(s).replaceAll("$1***$2");
        s = maskCards(s);
        return EMAIL.matcher(s).replaceAll("$1***$2");
    }

    /** Only mask digit runs that pass the Luhn check, so long order ids aren't masked by mistake. */
    private static String maskCards(String s) {
        Matcher m = CARD.matcher(s);
        StringBuilder out = new StringBuilder();
        while (m.find()) {
            String digits = m.group().replaceAll("[ -]", "");
            String repl = luhn(digits) ? "****" + digits.substring(digits.length() - 4) : m.group();
            m.appendReplacement(out, Matcher.quoteReplacement(repl));
        }
        m.appendTail(out);
        return out.toString();
    }

    static boolean luhn(String digits) {
        int sum = 0;
        boolean dbl = false;
        for (int i = digits.length() - 1; i >= 0; i--) {
            int d = digits.charAt(i) - '0';
            if (dbl) { d *= 2; if (d > 9) d -= 9; }
            sum += d;
            dbl = !dbl;
        }
        return sum % 10 == 0;
    }

    public static void main(String[] args) {
        String[] lines = {
            "Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiI0MiJ9.abc-DEF_123",
            "{\"email\":\"nguyen.an@example.com\",\"password\":\"hunter2\",\"amount\":150000}",
            "charge card 4111 1111 1111 1111 for order 98765",
            "order 2026111900012345 created",          // 16 digits but fails Luhn
        };
        for (String l : lines) System.out.println(mask(l));
    }
}
```

Run `java LogMasker.java` (JDK 21):

```
Authorization: Bearer ***
{"email":"n***@example.com","password":"***","amount":150000}
charge card ****1111 for order 98765
order 2026111900012345 created
```

A regex is the last safety net, not the main defence: the main defence is never passing sensitive data to a log call in the first place. In Logback, put this function in a `MessageConverter` or a `JsonGeneratorDecorator` so every line goes through it.
::::

### Exercise 2: Estimating log volume

40 pods, each serving 150 requests/s, each request writing 4 JSON log lines averaging 600 bytes. Elasticsearch has 1 replica and keeps 14 days. Work out the daily volume and the total; then redo it with just 1 INFO line per request.

::::deep[Solution to Exercise 2]
- Lines/s: 40 × 150 × 4 = 24,000 lines/s. Bytes/s: 24,000 × 600 = 14.4 MB/s.
- Per day: 14.4 MB × 86,400 ≈ **1.24 TB** of raw logs.
- Elasticsearch: compression shrinks it but indexing grows it; a rough estimate is "stored ≈ raw", times 2 for the replica ≈ 2.5 TB/day. 14 days ≈ **35 TB** of disk, before the 20–30% headroom for merges and not filling disks.
- One line per request: 6,000 lines/s → 3.6 MB/s → ~311 GB/day raw → ~8.7 TB for 14 days with the replica. Four times smaller from logging discipline alone.
- Also: DEBUG off by default, keep error logs longer than INFO (ILM by level or separate indices), sample access logs for health-check endpoints (or drop them).
::::

## Remember

- Can you tell ERROR, WARN and INFO apart by asking "who needs to read it, and when"?
- Can you explain why an exception is logged once, and at which layer?
- Do you know MDC is a ThreadLocal, and how to keep `traceId` across thread pools and Kafka?
- Can you list what must never be logged, and why masking belongs in the application?
- Can you draw stdout → agent → (Kafka) → Elasticsearch/Loki and state the Elasticsearch vs Loki trade-off?

## Interview questions

### Junior

:::interview[When do you use ERROR, WARN, INFO and DEBUG?]{level=junior}
**ERROR when the system can't do its job and a human should look; WARN when something is unusual but handled; INFO for business events and the app lifecycle; DEBUG for investigation detail, off by default in production.**

Client mistakes (validation, wrong password, `404`) aren't ERROR. If everything is ERROR, alerting on ERROR means nothing.
:::

:::interview[Why should containers log to stdout rather than files?]{level=junior}
**Because containers are temporary: files inside a container vanish with the pod, and the app shouldn't manage file rotation or shipping. Writing to stdout lets the runtime store it and the platform's agent collect it in one place.**

This is the "logs as event streams" principle of the [12-Factor App](/en/posts/twelve-factor-app).
:::

### Mid

:::interview[What is structured logging, and why is it better than plain text logs?]{level=mid}
**Writing each log line as a record with named fields (usually JSON) instead of free-form text. You can then filter, count and join with traces by field, not by regex.**

- Queries like `service:payment AND errorCode:24`, or counting errors by provider.
- A stack trace stays inside one field instead of being split into many records.
- Spring Boot 3.4+ has `logging.structured.format.console=ecs|logstash|gelf`; field names must be agreed company-wide.
:::

:::interview[How do you make every log line of a request carry the same traceId, even with `@Async`?]{level=mid}
**Put the traceId in MDC at the start of the request (Micrometer Tracing/OTel do this) and have the logger print it; since MDC is a ThreadLocal, executors must copy it to the new thread with a `TaskDecorator` or context-propagation.**

- Clear MDC after each request/task so pooled threads don't carry stale ids.
- Across Kafka: pass the trace id in a message header and have the consumer restore it into MDC.
- Return the traceId in error responses for lookup.
:::

:::interview[How do you log the request and response of every API safely?]{level=mid}
**One metadata line per request (method, path, status, duration, traceId) via a filter or access log; bodies only selectively, size-capped, and masked before writing.**

- `OncePerRequestFilter` + `ContentCachingRequestWrapper`/`ContentCachingResponseWrapper` to re-read bodies.
- Skip: uploads, login/payment endpoints, `Authorization` and `Cookie` headers.
- Cap at a few KB, bodies at DEBUG, metadata at INFO; sample at high volume.
:::

### Senior

:::interview[Design centralized logging for 200 microservices.]{level=senior}
**Apps write JSON to stdout using a shared schema; a DaemonSet agent (Fluent Bit/OTel Collector) with a disk buffer collects and adds Kubernetes metadata; Kafka buffers; Logstash or an ingest pipeline normalizes; storage in Elasticsearch/OpenSearch or Loki with daily lifecycles; Kibana/Grafana for search and alerts.**

- A shared schema (ECS or OTel conventions) and an internal logging library so every service has `traceId`, `service.name` and environment.
- Cost: estimate volume, different retention per level/log type, sample noisy logs, block dynamic fields.
- Durability: buffers in the agent and Kafka; the app is never blocked by a slow log system.
- Security: mask in the app, read access per team/namespace, audit logs kept separately and immutable.
- Linking: jump from a log to its trace via traceId, and from a metrics dashboard to logs for the same time window.
:::

:::interview[The Elasticsearch log cluster is out of disk and slow, growing 2 TB a day. What do you do?]{level=senior}
**Stabilise first (ILM delete or move old indices, add disk temporarily), then find what's producing the volume: usually a few services logging DEBUG or bodies on every request, health checks, or a retry loop logging the same error nonstop.**

- Measure by service, logger and level: aggregate on `service.name` and `log.logger` over 24 hours.
- Cut at the source: turn off DEBUG, drop health-check logs, collapse repeats, rate-limit repeated error logs.
- Storage layout: short retention for INFO, long for ERROR/audit; check shard counts (too many small shards slow things down); static mappings instead of dynamic.
- Consider moving high-volume logs to Loki or object storage and keeping Elasticsearch for what needs search.
:::

:::interview[Logs, metrics and traces: for "the payment API is sometimes 5 seconds slow", which do you use first?]{level=senior}
**Metrics first to find the scope and timing (p99 by endpoint, by pod, by provider), traces to see which hop takes 5 seconds, then the logs of exactly those traces to learn why.**

- Metrics: one pod or all, one provider or every provider, does it line up with GC or a deploy.
- Traces: pull a few slow traces (tail sampling keeps them), see whether the 5 seconds is waiting on the connection pool or on the payment gateway.
- Logs: filter by traceId, look at retries, timeouts, error codes.
- Going the other way (grepping logs first) is slowest because you don't know what to look for.
:::

## Useful phrases for interviews

- "We log JSON with a shared schema, so every line has a trace id and a service name."
- "An exception is logged once, where it's handled; lower layers just add context and rethrow."
- "Client errors like validation failures are INFO, not ERROR, so ERROR stays actionable."
- "MDC is thread-local, so our executors copy it with a task decorator."
- "Tokens and passwords are masked before the line leaves the process."
- "The app only writes to stdout; a DaemonSet agent ships logs with a disk buffer."
- "Loki indexes labels only, so it's much cheaper but slower for full-text search."
- "Most of our log cost came from DEBUG logging per request; cutting it saved four times the storage."

---

Self-compiled notes from official documentation and hands-on practice.
