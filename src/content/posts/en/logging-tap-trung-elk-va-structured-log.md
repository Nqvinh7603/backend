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

During an incident, logs are the first thing people open, and usually when they find them lacking context, too noisy, or scattered across 30 pods. This post covers logs machines can read, linked to traces, without leaking sensitive data, collected in one place. Tracing and context propagation are in the post on [distributed tracing with OpenTelemetry](/en/posts/distributed-tracing-opentelemetry).

:::summary
- Levels mean something: ERROR needs a human, WARN is unusual but handled, INFO is a business event, DEBUG is for investigating.
- Write **structured JSON logs** with fixed fields (`traceId`, `orderId`, `userId`) to filter and count instead of grepping.
- Log each error **once**, where it's handled; don't "log and rethrow" at every layer.
- MDC puts `traceId` on every line of a request, but it's a ThreadLocal: across thread pools you carry it yourself.
- Never log passwords, tokens, full card numbers, OTPs; mask in the application.
- The app writes to stdout; an agent (Fluent Bit, Filebeat, OTel Collector) ships to Elasticsearch/OpenSearch or Loki.
- #1 trap: DEBUG on every request in production: a few dozen pods make terabytes a day, and the log cluster dies before the app.

**Picture it:** logs are an aircraft's black box: record enough to reconstruct what happened, not every noise in the cabin, and keep it somewhere you can find after the crash.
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

**Key idea:** metrics answer "is something wrong", traces "which hop is slow", logs "what happened to this request"; logs cost the most, so only log what helps reconstruct events.

A good line has **context**: `Payment failed` is useless; `payment failed orderId=98765 provider=vnpay code=24 reason=user_cancelled` is usable. Count errors and measure latency with metrics, not by counting log lines.

::::deep[Metrics and audit logs]
- Metrics are cheap and pre-aggregated; they also answer "how badly". Traces answer which hop is slow or failing.
- Context means entity ids, the outcome, the reason.
- Logs are also evidence: audit logs (who did what, when) have retention requirements and must not be altered, so keep them apart from application logs.
::::

## 2. Log levels and what to log

**Key idea:** choose the level by asking "who needs to read this line, and when"; ERROR should be able to wake the on-call engineer.

| Level | When | Example |
| --- | --- | --- |
| ERROR | can't do its job, a human should look | DB gone after retries, `500` |
| WARN | unusual, already handled | retry #2 succeeded, pool nearly exhausted |
| INFO | business and lifecycle events | payment succeeded |
| DEBUG | investigation, off by default | parameters of an outbound call |
| TRACE | extremely detailed, mostly in libraries | every byte sent |

Validation errors, `404`, wrong passwords are normal client behaviour: INFO or not logged, not ERROR. Use parameters, `log.info("Order {} paid", orderId)`, not concatenation.

:::pitfall[Logging and rethrowing at every layer]{level=mid}
Repository, service and controller advice all log: one error becomes three stack traces and error counts triple. Either handle it (and log), or rethrow (optionally wrapping with context), never both.
:::

::::deep[Where to log exceptions, and changing levels at runtime]
- Full examples per level. ERROR: DB unreachable after retries, outbox stuck, unexpected errors. WARN: or trouble coming; falling back to a default because config is missing. INFO: order created, app started with profile `prod`. DEBUG: branches in logic.
- Client errors already show up in metrics. Log each exception **once** with its stack trace, at the layer that decides how to handle it (usually a `@RestControllerAdvice` or the consumer loop). Lower layers add context and rethrow.
- Parameters avoid building the string when the level is off.
- Log-and-rethrow also leaves readers unable to tell where it started.
- Change levels at runtime without a deploy: `POST /actuator/loggers/com.shop.payment` with `{"configuredLevel":"DEBUG"}`, and remember to set it back; that endpoint and how to lock it down are covered in [Spring Boot Actuator and production monitoring](/en/posts/spring-boot-actuator-va-giam-sat-production).
::::

## 3. Structured logs: JSON instead of prose

**Key idea:** JSON with fixed field names lets you filter `orderId:98765`, count by `errorCode` and join traces via `traceId`, no regex needed.

| Task | How |
| --- | --- |
| Turn it on | Spring Boot 3.4+: `logging.structured.format.console=ecs` (or `logstash`, `gelf`); older: `logstash-logback-encoder` |
| Fields on every line | time (UTC, ISO-8601), level, logger, message, `service.name`, environment, `traceId`, `spanId` |
| Business fields | SLF4J 2: `log.atInfo().addKeyValue("orderId", id).addKeyValue("amount", amount).log("order paid")` |
| Consistent names | Follow ECS or OpenTelemetry semantic conventions |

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

Business fields are added per event. Without shared names each service has its own `user_id`, `userId`, `uid` and nothing can be queried together.
::::

## 4. MDC and correlation ids

**Key idea:** MDC (Mapped Diagnostic Context) is a map tied to the current thread that the logger adds to every line; Micrometer Tracing or OpenTelemetry already set `traceId` and `spanId`.

| Situation | What to do |
| --- | --- |
| Request comes in | A filter reads or creates the trace id (`traceparent` header) into MDC; `MDC.clear()` when done |
| `@Async`, `CompletableFuture`, your own executor | MDC is a **ThreadLocal**, so it's lost: use a `TaskDecorator` or context-propagation |
| Across Kafka | Trace id in a message header; the consumer puts it back into MDC |
| Error responses | Return the `traceId` in `ProblemDetail` so users can report a reference |

::::deep[A TaskDecorator that copies MDC to another thread]
Add `userId` or `tenantId` yourself if needed. Forget `MDC.clear()` and the next request on that pooled thread carries the old id. Spring Boot does context-propagation for executors it manages when tracing is on.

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

**Key idea:** metadata per request (method, path, status, duration, traceId) covers most needs; log bodies only when needed, size-capped, and always masked first.

- One access-log line per request: Tomcat, the gateway/Ingress, or a `OncePerRequestFilter` writing `method path status durationMs`.
- Never log: passwords, access/refresh tokens, `Authorization`, `Cookie`, OTPs, full card numbers, CVV, national id numbers.
- Mask in the application, not in Logstash: once data leaves the process it's already in a file on the node and in a Kafka buffer.

:::pitfall[An entity's `toString()` dumps everything into the log]{level=senior}
`log.info("Updated {}", user)` with Lombok's `@Data` prints every field: password hash, phone number, address; with lazy JPA relations it also triggers queries or recurses forever. Log the id and a few chosen fields, and use `@ToString.Exclude`.
:::

::::deep[Logging bodies, PII and retention]
- Bodies: wrap with `ContentCachingRequestWrapper`/`ContentCachingResponseWrapper` so they can be re-read, cap at a few KB, skip file uploads and the login and payment endpoints.
- PCI DSS forbids storing CVV. Emails and phone numbers: partially masked if you really need them.
- Mask with a Logback encoder/converter, or a mask function when building the message.
- Logs are personal data under data-protection law: they have a retention period, access rules and deletion rights.
- `toString()` recurses forever across a two-way relation. Never log a whole request DTO that contains a password.
::::

## 6. A centralized log pipeline

**Key idea:** the application only writes to stdout; the platform collects, stores and searches. The app doesn't depend on the logging system, and logs survive the pod.

| Step | What happens |
| --- | --- |
| 1. **Write** | The container writes stdout/stderr; the runtime stores files on the node (`/var/log/pods/...`), with rotation |
| 2. **Collect** | A DaemonSet agent (Fluent Bit, Filebeat, Vector, OTel Collector) adds Kubernetes metadata, buffers on disk |
| 3. **Buffer** (optional) | Kafka, for high volume or storage that often falls behind |
| 4. **Process** | Logstash or an ingest pipeline: parse, rename fields, drop junk |
| 5. **Store and search** | Elasticsearch/OpenSearch, daily indices, ILM; Kibana |

:::tradeoff[Elasticsearch/OpenSearch or Loki]{level=senior}
- **Elasticsearch/OpenSearch**: full-text indexes every field, fast search, strong aggregations; expensive in disk, RAM and operations.
- **Loki**: indexes only **labels** (service, namespace, level), content compressed on object storage (S3); cheap, light, pairs with Grafana, but content search scans chunks.
- In practice: Loki for high-volume operational logs, Elasticsearch for complex search or security analytics; cloud (CloudWatch, Cloud Logging) if you don't want to run it.
:::

::::deep[What breaks when you run a log cluster]
- Kubernetes metadata means namespace, pod, labels. The disk buffer keeps logs when the destination is briefly down. Processing also parses non-JSON lines. Daily indices are data streams; the ILM lifecycle is hot for a few days, warm, then delete; Kibana for search, dashboards and alerts.
- Elasticsearch: indexing typically makes storage about the size of the raw logs or bigger, and needs cluster operations (shards, mappings, ILM). Uncontrolled dynamic fields cause "mapping explosion".
- Loki: content search is slow over wide time ranges; high-cardinality labels (userId, traceId) break it, so they must stay in the content.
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

- [ ] Tell ERROR, WARN and INFO apart by asking "who needs to read it, and when".
- [ ] Log an exception once, at the layer that handles it.
- [ ] Log JSON with consistent field names, including `traceId`.
- [ ] MDC is a ThreadLocal; keep `traceId` across thread pools and Kafka.
- [ ] What must never be logged, and why masking belongs in the application.
- [ ] Draw stdout → agent → (Kafka) → Elasticsearch/Loki; the Elasticsearch vs Loki trade-off.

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
