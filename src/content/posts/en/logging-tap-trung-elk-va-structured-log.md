---
title: "Logging for backends: log levels, structured logs, MDC and a centralized log pipeline with ELK or Loki"
description: "What to log at which level, turning on the JSON logging built into Spring Boot 3.4+ (ECS, Logstash, GELF), carrying traceId through MDC and thread pools, never leaking passwords or tokens, shipping logs via stdout → Fluent Bit → Elasticsearch/Kibana or Loki, or OTLP, with how to estimate volume and how to review logging config written by AI."
date: 2026-11-19
area: devops-tooling
level: mid
kind: concept
series: backend-advanced
tags: [logging, elk, structured-logging, mdc, observability]
---

:::summary
```mermaid
flowchart LR
  A["App: JSON to stdout"] --> F["Agent on the node"]
  F --> ES[("Elasticsearch")]
  F -.->|cheaper| LO[("Loki")]
  A -.->|OTLP| C["OTel Collector"]
```

- Pick the level by asking "who needs to read this line, and when"; ERROR should be worth waking the on-call engineer.
- Log JSON with fixed fields (`traceId`, `orderId`); Spring Boot 3.4+ turns it on with `logging.structured.format.console=ecs`.
- Log each error once, where it's handled; MDC is a ThreadLocal, so carry it across thread pools yourself.
- Never log passwords, tokens, OTPs or full card numbers; mask inside the application.
- The app only writes to stdout; an agent ships to Elasticsearch/OpenSearch or Loki. DEBUG per request kills the log cluster first.

**Read on if:** you're about to turn on JSON logs in a Spring Boot service, choose between ELK and Loki, or review logging config written by AI.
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

## 1. The real problem

2 a.m., 5% of payments fail. Logs are free text spread over 30 pods, with no `orderId` or `traceId`; grepping pod by pod takes 40 minutes. Last week someone turned on DEBUG: 1.24 TB of logs a day, and the Elasticsearch cluster filled its disks before the app fell over.

## 2. Why logs fail you during an incident

**Key idea:** logs are usually written for a human reading line by line on one machine, while an incident needs a machine filtering by field across many machines, joined to traces.

Logs are like a flight recorder: record enough to reconstruct what happened, not every noise in the cabin. Metrics answer "is something wrong", traces "which hop is slow", logs "what happened to this request". For traces see the post on [distributed tracing with OpenTelemetry](/en/posts/distributed-tracing-opentelemetry).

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

Go, Node.js and Python hit exactly the same problems:

| Symptom | Root cause |
| --- | --- |
| `Payment failed`, no idea which order | missing context: ids, outcome, reason |
| Filtering needs a regex | free text instead of JSON with fixed fields |
| One error becomes three stack traces | logging and rethrowing at every layer |
| Logs vanish with the pod | writing a file inside the container instead of stdout |
| Log cluster overloaded and expensive | DEBUG in production, uncontrolled dynamic fields |

::::deep[What a good line looks like, metrics and audit logs]
A good line has **context**: `Payment failed` is useless; `payment failed orderId=98765 provider=vnpay code=24 reason=user_cancelled` is usable. Count errors and measure latency with metrics, not by counting log lines. Logs cost the most of the three signals, so only log what helps reconstruct events.

- Metrics are cheap and pre-aggregated; they also answer "how badly". Traces answer which hop is slow or failing.
- Context means entity ids, the outcome, the reason.
- Logs are also evidence: audit logs (who did what, when) have retention requirements and must not be altered, so keep them apart from application logs.
::::

::::deep[The five steps of a centralized log pipeline]
The application only writes to stdout; the platform collects, stores and searches. The app doesn't depend on the logging system, and logs survive the pod.

| Step | What happens |
| --- | --- |
| 1. **Write** | The container writes stdout/stderr; the runtime stores files on the node (`/var/log/pods/...`), with rotation |
| 2. **Collect** | A DaemonSet agent (Fluent Bit, Filebeat, Vector, OTel Collector) adds Kubernetes metadata, buffers on disk |
| 3. **Buffer** (optional) | Kafka, for high volume or storage that often falls behind |
| 4. **Process** | Logstash or an ingest pipeline: parse, rename fields, drop junk |
| 5. **Store and search** | Elasticsearch/OpenSearch, daily indices, ILM; Kibana |

- Kubernetes metadata means namespace, pod, labels. The disk buffer keeps logs when the destination is briefly down. Processing also parses non-JSON lines. Daily indices are data streams; the ILM lifecycle is hot for a few days, warm, then delete; Kibana for search, dashboards and alerts.
::::

## 3. Mental model

**Key idea:** for each line: who needs to read it, and when; for the whole system: what kind of search you need and what you'll pay for it.

| Level | When | Example |
| --- | --- | --- |
| ERROR | can't do its job, a human should look | DB gone after retries, `500` |
| WARN | unusual, already handled | retry #2 succeeded, pool nearly exhausted |
| INFO | business and lifecycle events | payment succeeded |
| DEBUG | investigation, off by default | parameters of an outbound call |
| TRACE | extremely detailed, mostly in libraries | every byte sent |

Validation errors, `404`, wrong passwords are normal client behaviour: INFO or not logged, not ERROR. Use parameters, `log.info("Order {} paid", orderId)`, not concatenation.

| Store | Use when | Don't use when |
| --- | --- | --- |
| Elasticsearch/OpenSearch | full-text search, aggregations, security analytics | small disk/RAM budget, nobody to run the cluster |
| Loki + Grafana | high-volume operational logs, filtering by service and level | you often search content over wide time ranges |
| Cloud (CloudWatch, Cloud Logging) | you don't want to run it yourself | high volume, ingest fees too high |
| OTLP straight to a Collector | you already run OpenTelemetry for traces and metrics | no Collector yet; stdout is still the safe path |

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

::::deep[Elasticsearch/OpenSearch or Loki: details]
:::tradeoff[Elasticsearch/OpenSearch or Loki]{level=senior}
- **Elasticsearch/OpenSearch**: full-text indexes every field, fast search, strong aggregations; expensive in disk, RAM and operations.
- **Loki**: indexes only **labels** (service, namespace, level), content compressed on object storage (S3); cheap, light, pairs with Grafana, but content search scans chunks.
- In practice: Loki for high-volume operational logs, Elasticsearch for complex search or security analytics; cloud (CloudWatch, Cloud Logging) if you don't want to run it.
:::

- Elasticsearch: indexing typically makes storage about the size of the raw logs or bigger, and needs cluster operations (shards, mappings, ILM). Uncontrolled dynamic fields cause "mapping explosion".
- Loki: content search is slow over wide time ranges; high-cardinality labels (userId, traceId) break it, so they must stay in the content.
::::

## 4. In Spring Boot

**Key idea:** since Spring Boot 3.4, JSON logging is built in with no extra library; Micrometer Tracing puts `traceId` and `spanId` into MDC and they land on every JSON line.

```properties
# application-prod.properties (Spring Boot 3.4+ and 4.x)
logging.structured.format.console=ecs        # or logstash, gelf
logging.structured.ecs.service.name=order-service
logging.structured.ecs.service.environment=prod
logging.structured.json.exclude=process.pid  # drop a field you don't need
```

- Business fields: SLF4J 2 `log.atInfo().addKeyValue("orderId", id).log("order paid")` becomes its own JSON field.
- Built-in formats: `ecs` (Elastic Common Schema), `logstash`, `gelf` (Graylog); all three put MDC and `addKeyValue` pairs into the JSON.
- `logstash-logback-encoder` is now the alternative, for Boot < 3.4 or when you need its own features.
- Shipping logs over OTLP needs the OpenTelemetry appender; Spring Boot doesn't install one.

Other stacks: Go has `log/slog` with `JSONHandler`; Node.js uses pino; .NET has the JSON console formatter and Serilog; Python uses structlog.

::::deep[Full configuration, a sample line and JSON customization]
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

| Task | How |
| --- | --- |
| Business fields | SLF4J 2: `log.atInfo().addKeyValue("orderId", id).addKeyValue("amount", amount).log("order paid")` |
| Fields on every line | time (UTC, ISO-8601), level, logger, message, `service.name`, environment, `traceId`, `spanId` |
| Write to a file instead of the console | `logging.structured.format.file=ecs` |
| ECS service | `logging.structured.ecs.service.name` (defaults to `spring.application.name`), `.version` (defaults to `spring.application.version`), `.environment`, `.node-name` |
| GELF | `logging.structured.gelf.host`, `logging.structured.gelf.service.version` |
| Filter, rename, add fields | `logging.structured.json.include`, `logging.structured.json.exclude`, `logging.structured.json.rename.process.id=procid`, `logging.structured.json.add.corpname=mycorp` |
| Customize in code | a `StructuredLoggingJsonMembersCustomizer` class, registered via `logging.structured.json.customizer` |
| Stack traces (Boot 3.5+) | `logging.structured.json.stacktrace.root=first`, `.max-length`, `.max-throwable-depth`, `.include-common-frames`, `.include-hashes` |
| Your own format | a `StructuredLogFormatter<ILoggingEvent>` class, with its fully qualified name in `logging.structured.format.console` |
| Consistent names | Follow ECS or OpenTelemetry semantic conventions |

With your own `logback-spring.xml`, use `StructuredLogEncoder` with `<format>${CONSOLE_LOG_STRUCTURED_FORMAT}</format>`, or the properties above have no effect.

Locally, keep the text format for human eyes: enable the structured format only in the `prod` profile or via an environment variable.

JSON with fixed field names lets you filter `orderId:98765`, count by `errorCode` and join traces via `traceId`, no regex needed. Business fields are added per event. Without shared names each service has its own `user_id`, `userId`, `uid` and nothing can be queried together.
::::

::::deep[The alternative: `logstash-logback-encoder`]
Before Boot 3.4 this was the most common way to get JSON logs. Add the `net.logstash.logback:logstash-logback-encoder` dependency and declare the encoder in `logback-spring.xml`:

```xml
<appender name="JSON" class="ch.qos.logback.core.ConsoleAppender">
  <encoder class="net.logstash.logback.encoder.LogstashEncoder">
    <customFields>{"service":"order-service"}</customFields>
  </encoder>
</appender>
<root level="INFO"><appender-ref ref="JSON"/></root>
```

It's still worth it on Boot 2.x or 3.0–3.3. It's also worth it when you need composite providers to lay out fields yourself, a `JsonGeneratorDecorator` to mask data at the encoder, or many dashboards already depend on its exact field names. For a new project on Boot 3.4+, try the built-in `logstash` format first and add the library only when a feature is missing.
::::

::::deep[MDC, correlation ids and trace ids]
MDC (Mapped Diagnostic Context) is a map tied to the current thread that the logger adds to every line. With Micrometer Tracing, Spring Boot includes correlation ids in logs by default, built from `traceId` and `spanId` in MDC; rename the keys with `management.tracing.mdc.trace-id-key` and `management.tracing.mdc.span-id-key`; text logs use `logging.pattern.correlation`. OpenTelemetry also sets `traceId` and `spanId`.

| Situation | What to do |
| --- | --- |
| Request comes in | A filter reads or creates the trace id (`traceparent` header) into MDC; `MDC.clear()` when done |
| `@Async`, `CompletableFuture`, your own executor | MDC is a **ThreadLocal**, so it's lost: use a `TaskDecorator` or context-propagation |
| Across Kafka | Trace id in a message header; the consumer puts it back into MDC |
| Error responses | Return the `traceId` in `ProblemDetail` so users can report a reference |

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

::::deep[Shipping logs over OTLP to an OpenTelemetry Collector]
By default Spring Boot doesn't send logs through OpenTelemetry. It takes two steps:

1. Set the endpoint: Boot 4.x `management.opentelemetry.logging.export.otlp.endpoint=https://otlp.example.com:4318/v1/logs`; on Boot 3.4 and 3.5 it's `management.otlp.logging.endpoint`.
2. Add the OpenTelemetry Logback appender (from the opentelemetry-java-instrumentation project, not part of Spring Boot), declare it in `logback-spring.xml`, and call `OpenTelemetryAppender.install(openTelemetry)` at startup, for example in an `InitializingBean` bean.

Upside: logs travel with traces and metrics, with the trace id already on each record. Downside: the app sends logs over the network itself, so when the Collector slows down you rely on the batch processor and queue limits. On Kubernetes, keeping stdout as the main path and letting the Collector read node files is the safer choice.
::::

::::deep[Logging requests/responses and sensitive data]
Metadata per request (method, path, status, duration, traceId) covers most needs; log bodies only when needed, size-capped, and always masked first.

- One access-log line per request: Tomcat, the gateway/Ingress, or a `OncePerRequestFilter` writing `method path status durationMs`.
- Never log: passwords, access/refresh tokens, `Authorization`, `Cookie`, OTPs, full card numbers, CVV, national id numbers.
- Mask in the application, not in Logstash: once data leaves the process it's already in a file on the node and in a Kafka buffer.

:::pitfall[An entity's `toString()` dumps everything into the log]{level=senior}
`log.info("Updated {}", user)` with Lombok's `@Data` prints every field: password hash, phone number, address; with lazy JPA relations it also triggers queries or recurses forever. Log the id and a few chosen fields, and use `@ToString.Exclude`.
:::

- Bodies: wrap with `ContentCachingRequestWrapper`/`ContentCachingResponseWrapper` so they can be re-read, cap at a few KB, skip file uploads and the login and payment endpoints.
- PCI DSS forbids storing CVV. Emails and phone numbers: partially masked if you really need them.
- Mask with a Logback encoder/converter, or a mask function when building the message.
- Logs are personal data under data-protection law: they have a retention period, access rules and deletion rights.
- `toString()` recurses forever across a two-way relation. Never log a whole request DTO that contains a password.
::::

::::deep[What breaks when you run a log cluster]
- **Backpressure**: Elasticsearch slows down, the agent's buffer fills and it starts dropping logs; worse, an app logging synchronously over the network stalls with it. That's why the app only writes to stdout or a local file.
- **Logback `AsyncAppender`**: the queue holds 256 events by default; with less than 20% free it drops TRACE/DEBUG/INFO and keeps only WARN/ERROR; `neverBlock=false` (the default) means a full queue blocks business threads. Choose deliberately: lose logs or slow requests.
- **Multi-line entries**: a Java stack trace gets split into a dozen records by the agent if it isn't JSON. JSON logs fix this at the root (the stack trace lives in one field).
- **Dynamic fields**: `addKeyValue(userInput, value)` with keys sent by users makes the field count grow without bound; Elasticsearch caps an index at 1,000 fields by default and starts rejecting documents.
- **Clocks**: use the time the log was written (`@timestamp` from the app), not when the agent received it, or event order is wrong whenever the agent lags.
::::

::::deep[References]
- Spring Boot reference, Structured Logging: https://docs.spring.io/spring-boot/reference/features/logging.html (3.4: https://docs.spring.io/spring-boot/3.4/reference/features/logging.html; stack traces since 3.5: https://docs.spring.io/spring-boot/3.5/reference/features/logging.html)
- Spring Boot reference, Logging correlation IDs: https://docs.spring.io/spring-boot/reference/actuator/tracing.html
- Spring Boot reference, OpenTelemetry logs: https://docs.spring.io/spring-boot/reference/actuator/loggers.html (Boot 3.5: https://docs.spring.io/spring-boot/3.5/reference/actuator/loggers.html)
- logstash-logback-encoder: https://github.com/logfellow/logstash-logback-encoder
::::

## 5. Working with AI

**Key idea:** AI tends to copy old config templates, log too much and forget to clean up MDC; you check what leaves the process.

**Give to AI:** a per-profile `logback-spring.xml`, an access-log filter, a masking function with tests, Kibana/LogQL queries, a summary of the logs around one `traceId`.

**Check in AI-written code:**

- [ ] On Boot 3.4+ it uses the built-in `logging.structured.format.*`; adding `logstash-logback-encoder` needs a reason.
- [ ] A custom `logback-spring.xml` uses `StructuredLogEncoder`, otherwise the properties do nothing.
- [ ] No logging of `Authorization`, `Cookie`, login or payment bodies; search with `grep -rn "getHeader\|getBody" src`.
- [ ] Every `MDC.put` has an `MDC.clear()` or a restore in `finally`.
- [ ] Exceptions are logged once; no `log.error(...)` followed by `throw e` in lower layers.
- [ ] `addKeyValue` keys are constants, never taken from user data.
- [ ] The `prod` profile doesn't enable DEBUG for `root` or the app's packages.

**Sample prompt:**

```text
Spring Boot 4 service on Kubernetes, logging to stdout for Fluent Bit.
1. Enable ECS JSON logs only in the prod profile; keep text logs locally.
2. Set service.name and service.environment; drop the process.pid field.
3. Write a OncePerRequestFilter logging one INFO line per request: method, path,
   status, durationMs. Don't log the Authorization or Cookie headers or any body.
4. List every place the current code logs passwords, tokens or whole entities.
Don't add external libraries where Spring Boot already has the feature.
```

## 6. Exercises for the AI era

**Key idea:** practise judgement: review an AI-written filter, read a log-cluster incident, choose among three configs AI proposes.

### Exercise 1: Review a logging filter written by AI

AI describes this filter as "safe logging, masked with `LogMasker`". Find at least three bugs.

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
- `MDC.put` without `MDC.clear()` in `finally`: the next request on that pool thread carries the wrong `userId`; if an exception is thrown, MDC stays dirty too.
- The `Authorization` header is printed raw; `LogMasker` never touches it. Drop it entirely, don't mask it.
- The body is logged for every endpoint with no size cap: login, payment and file uploads go straight into the log. Log metadata only; if you really need bodies, cap them at a few KB and keep an exclusion list of endpoints.
- `status` and `durationMs` are missing; use `log.atInfo().addKeyValue(...)` so they become JSON fields instead of being stuffed into the message.

A correct `LogMasker.mask(String)` masks four things. The token after `Bearer`. Values of the JSON fields `password`, `secret`, `otp`, `cvv`. Card numbers of 13–19 digits: keep the last 4, mask only when they pass the Luhn check so long order ids aren't masked. Emails: keep the first character and the domain.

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

### Exercise 2: Read a log-cluster incident

Elasticsearch disks at 92%, Kibana slow. 40 pods, each serving 150 requests/s, each request writing 4 JSON log lines averaging 600 bytes. Elasticsearch has 1 replica and keeps 14 days. Estimate the daily volume and the total, what to do in 15 minutes, and the root fix.

::::deep[Solution to Exercise 2]
- Lines/s: 40 × 150 × 4 = 24,000 lines/s. Bytes/s: 24,000 × 600 = 14.4 MB/s.
- Per day: 14.4 MB × 86,400 ≈ **1.24 TB** of raw logs.
- Elasticsearch: compression shrinks it but indexing grows it; a rough estimate is "stored ≈ raw", times 2 for the replica ≈ 2.5 TB/day. 14 days ≈ **35 TB** of disk, before the 20–30% headroom for merges and not filling disks.
- 15 minutes: find the noisiest service (aggregate by `service.name`, `log.level`), lower its level via `/actuator/loggers`, delete the oldest indices early to free space.
- Root fix, just 1 INFO line per request: 6,000 lines/s → 3.6 MB/s → ~311 GB/day raw → ~8.7 TB for 14 days with the replica. Four times smaller from logging discipline alone.
- Also: DEBUG off by default, keep error logs longer than INFO (ILM by level or separate indices), sample access logs for health-check endpoints (or drop them).
::::

### Exercise 3: Choose among three configs AI proposes

A new Spring Boot 4 service on Kubernetes, with Fluent Bit and Elasticsearch already in place. AI proposes: (A) `logging.structured.format.console=ecs`; (B) add `logstash-logback-encoder` with `LogstashEncoder`; (C) drop stdout and send logs through the OTLP appender straight to a Collector. Pick one; say when you'd pick the other two.

::::deep[Solution to Exercise 3]
- Pick **A**: no extra library, ECS already matches Elasticsearch field names, MDC and `traceId` land in the JSON, and it still writes to stdout so Fluent Bit changes nothing.
- **B** when you're still on Boot < 3.4, or need providers or a `JsonGeneratorDecorator` the built-in formats lack, or old dashboards depend on the library's field names.
- **C** when the organisation has standardised on the OpenTelemetry Collector for traces, metrics and logs. Even then, keep stdout as a fallback: if the Collector dies, logs are still on the node.
::::

## Remember

- [ ] Tell ERROR, WARN and INFO apart by asking "who needs to read it, and when".
- [ ] Log an exception once, at the layer that handles it.
- [ ] Log JSON with consistent field names, including `traceId`; on Boot 3.4+ turn it on with `logging.structured.format.console`.
- [ ] MDC is a ThreadLocal; keep `traceId` across thread pools and Kafka.
- [ ] What must never be logged, and why masking belongs in the application.
- [ ] Draw stdout → agent → (Kafka) → Elasticsearch/Loki; the Elasticsearch vs Loki trade-off.
- [ ] Review AI-written logging config and filters with the checklist in section 5: no leaked tokens, MDC cleaned up, no needless libraries.

Further reading for the AI era: [Observability for LLM calls](/en/posts/observability-cho-llm-call), what to log and what not to log around LLM calls (prompts, tokens, cost).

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
