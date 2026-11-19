---
title: "Distributed tracing với OpenTelemetry: trace, span, traceparent và sampling"
description: "Một request đi qua gateway, booking, payment và Kafka thì debug thế nào: trace và span, header W3C traceparent (viết lại cho đúng định dạng), Java agent, OTLP và Collector, lưu trữ kiểu SigNoz/ClickHouse, head và tail sampling có cấu hình Collector đã chạy thử, nối log với trace."
date: 2026-11-18
area: devops-tooling
level: senior
kind: concept
series: backend-advanced
tags: [opentelemetry, distributed-tracing, traceparent, sampling, otel-collector]
---

Khi request đi qua gateway → booking-service → payment-service → Kafka → notification-service, mỗi service ghi log riêng, đồng hồ lệch nhau vài mili giây, và không có gì nói dòng log nào thuộc request nào. Distributed tracing gắn cho mỗi request một id đi theo nó qua mọi service, để trả lời được "vì sao request này mất 3 giây". Đọc xong, bạn đọc được header `traceparent`, gắn Java agent, chọn được head hay tail sampling và nối log với trace.

Bài dựa trên sơ đồ tracing của dự án homestay trong khoá học (Spring Boot + OpenTelemetry Java agent + SigNoz), bổ sung từ tài liệu chính thức của OpenTelemetry và W3C. Liên quan: [Reverse proxy với Nginx](/posts/reverse-proxy-nginx-routing) (chuyển id request qua proxy), [Xử lý lỗi trong Spring Boot](/posts/xu-ly-loi-spring-boot) (trả `traceId` trong response lỗi).

:::summary
- Trace = hành trình của một request (`trace_id` 16 byte). Span = một đoạn công việc (`span_id` 8 byte, có cha, thời điểm bắt đầu/kết thúc).
- `traceparent` đúng có bốn trường hex chữ thường: `00-<trace 32 hex>-<span cha 16 hex>-<flags>`. Bản rút gọn `<trace>-<span>` của slide sẽ bị bỏ qua và trace đứt.
- Context nằm trong `ThreadLocal`: mất khi nhảy thread, qua broker hay outbox nếu không ai mang theo.
- Kiến trúc: API → SDK (hoặc Java agent) → OTLP (4317 gRPC / 4318 HTTP) → Collector → kho lưu trữ → giao diện.
- Head sampling rẻ nhưng mù với lỗi; tail sampling giữ được lỗi và request chậm nhưng Collector có trạng thái, mọi span của một trace phải tới cùng một instance.
- Bẫy số 1: span name chứa id thật (`GET /bookings/123`) làm bùng nổ cardinality; dùng route template.

**Hình dung:** trace như vận đơn của một kiện hàng. Mỗi kho trung chuyển đóng một dấu (span) có giờ vào, giờ ra, và ghi số vận đơn cũ lên dấu mới.
:::

::::sheet
### Trace và span
**Trace** là hành trình của một request (`trace_id` 16 byte). **Span** là một đoạn công việc trong đó (`span_id` 8 byte), biết cha của nó, ghép thành cây.

| Tín hiệu | Trả lời câu hỏi |
| --- | --- |
| Metric | Hệ thống có ổn không? |
| Log | Chuyện gì xảy ra ở một chỗ? |
| Trace | Request đi qua đâu, chậm ở đâu? |

### Header traceparent
Bên gọi gửi context qua header W3C **`traceparent`** gồm bốn trường hex chữ thường. Sai định dạng là bị bỏ qua lặng lẽ, **trace đứt làm hai**.

```text
00-0af7651916cd43dd8448eb211c80319c
  -b7ad6b7169203331-01
version-trace id (32 hex)
  -span cha (16 hex)-flags (01 = sampled)
```

### Context bị mất ở đâu
Trong process, context nằm trong **`ThreadLocal`**. Nó mất khi công việc nhảy thread hay ra khỏi process mà không ai mang theo.

- `ExecutorService`, `@Async`: dùng `Context.current().wrap(...)`
- Message broker: context nằm trong header message
- Job đọc outbox: lưu `traceparent`, dùng span link
- Baggage đi tới cả bên thứ ba: không để dữ liệu cá nhân

### Kiến trúc OpenTelemetry
Code chỉ phụ thuộc OTel API; SDK hoặc **Java agent** tạo span, gửi qua **OTLP** tới Collector để batch, lọc, sampling.

```mermaid
flowchart TD
  A["App: API + SDK hoặc Java agent"] -->|"OTLP 4317 / 4318"| C["OTel Collector"]
  C --> S["Kho: ClickHouse, Tempo"]
  S --> U["Giao diện: SigNoz, Grafana"]
```

### Head hay tail sampling
Ghi hết khoảng 3,5 TB/ngày ở 2.000 request/giây, nên phải **sampling**. Head quyết định lúc bắt đầu, tail quyết định sau khi thấy cả trace.

| | Head | Tail |
| --- | --- | --- |
| Quyết định ở | Service đầu tiên | Collector |
| Ưu | Rẻ, trace đầy đủ | Giữ được lỗi, request chậm |
| Nhược | Mù với lỗi | Có trạng thái, định tuyến theo trace id |

### Ghi nhớ
- Trace id nối metric, trace và log qua MDC.
- Dùng `parentbased_*` ở mọi service, chỉ đặt tỷ lệ ở điểm vào.
- Trả `traceId` trong response lỗi để tra thẳng trace.
- Chỉ chọn một: agent, starter hoặc Micrometer Tracing.
### Điểm phỏng vấn
- `traceparent` gồm gì? → Version, trace id, span id cha, flags.
- Head khác tail sampling? → Head rẻ nhưng mù lỗi, tail giữ lỗi nhưng có trạng thái.
- Vì sao trace đứt qua thread pool? → Context ở ThreadLocal, phải bọc executor.
### Lỗi thường gặp
- Span name `GET /bookings/123`: cardinality bùng nổ, dùng route template.
- Tự ghép `traceparent` dạng `<trace>-<span>`: bên nhận bỏ qua.
- Mỗi service một tỷ lệ sampling riêng: trace bị khuyết đoạn.
::::

## 1. Ba tín hiệu và vị trí của trace

**Ý chính:** metric báo có vấn đề, trace chỉ ra request nào chậm ở đâu, log của đúng span đó cho chi tiết. Trace id là sợi dây nối ba thứ.

OpenTelemetry (OTel) gom ba loại tín hiệu (telemetry, dữ liệu hệ thống tự báo về mình):

| Tín hiệu | Trả lời câu hỏi | Ví dụ |
| --- | --- | --- |
| Metric | Hệ thống có ổn không, xu hướng ra sao? | p99 latency, số request lỗi/giây |
| Log | Chuyện gì đã xảy ra ở một chỗ cụ thể? | "payment declined, code=51" |
| Trace | Request này đi qua đâu, chậm ở đâu? | cây span của một request |

Khi đang có sự cố production, ba tín hiệu này được dùng theo thứ tự cái gì vừa thay đổi → metric → log → trace; quy trình đầy đủ ở [bài xử lý sự cố và postmortem](/posts/xu-ly-su-co-va-postmortem).

## 2. Trace và span

**Ý chính:** trace là cả hành trình của một request; span là một đoạn công việc trong đó, biết cha của nó. Các span cùng trace id ghép thành cây, vẽ ra thành biểu đồ thác nước.

**Trace** định danh bằng `trace_id` 16 byte. Một **span** có:

- `span_id` (8 byte) và `parent_span_id` (span gốc không có cha);
- tên, thời điểm bắt đầu và kết thúc;
- **attributes**: cặp key-value mô tả công việc (`http.request.method`, `http.route`, `db.system`);
- **events**: các mốc có thời gian bên trong span (ví dụ một exception);
- **links**: tham chiếu tới span ở trace khác có quan hệ nhân quả (hay gặp với batch consumer: một span xử lý message từ nhiều trace);
- **status**: `Unset`, `Ok` hoặc `Error`;
- **span kind**: `Server` (nhận request đồng bộ), `Client` (gọi ra đồng bộ), `Producer` (gửi việc đi để xử lý sau), `Consumer` (xử lý việc từ producer), `Internal` (việc trong process, mặc định).

Sơ đồ của khoá học, vẽ lại: agent ở Service 1 tạo span gốc, gửi context sang Service 2 qua header, Service 2 tạo span con; cả hai export span về Collector, Collector ghi vào kho, giao diện truy vấn.

```mermaid
sequenceDiagram
  participant C as Client
  participant S1 as Service 1 (agent)
  participant S2 as Service 2 (agent)
  participant OC as OTel Collector
  participant DB as ClickHouse
  participant UI as SigNoz UI
  C->>S1: 0. HTTP request
  Note over S1: 1. tạo span: trace t1, span s1, parent null
  S1->>S2: 2. HTTP + traceparent (t1, s1)
  Note over S2: 3. tạo span con: trace t1, span s2, parent s1
  S2-->>S1: 4. response
  S1-->>C: 5. response
  S1-)OC: 6. export span qua OTLP
  S2-)OC: 6. export span qua OTLP
  OC->>DB: ghi span
  UI->>DB: truy vấn trace t1
```

Trên giao diện, trace hiện thành biểu đồ thác nước:

```text
trace 0af7651916cd43dd8448eb211c80319c                     0ms ......... 820ms
└─ GET /bookings (gateway)                 SERVER   [=============================] 820ms
   └─ POST /bookings (booking-service)     SERVER    [===========================]  790ms
      ├─ SELECT homestay_availability ...  CLIENT     [==]                           45ms
      ├─ POST /payments (payment-service)  CLIENT        [====================]     610ms
      │  └─ POST /payments                 SERVER         [===================]    600ms
      │     └─ POST vnpay.example/init     CLIENT          [=================]     570ms
      └─ send booking-created              PRODUCER                         [=]      8ms
```

Đọc một dòng là biết: 610 trên 790 ms là ở payment, gần hết là chờ cổng thanh toán bên ngoài. Khi latency nằm ở bên thứ ba như thế, nên log gì cho mỗi lời gọi ra và mỗi webhook, gửi `traceparent` cho đối tác ra sao, cảnh báo khi p99 gần timeout của họ: xem [Tích hợp bên thứ ba](/posts/tich-hop-api-ben-thu-ba).

:::pitfall[Span name phải ít giá trị khác nhau: dùng route template, không dùng URL thật]{level=mid}
Span name như `GET /bookings/123`, `GET /bookings/124` tạo ra hàng triệu tên khác nhau (cardinality cao): backend không gom nhóm được để tính p99 theo endpoint, bộ nhớ chỉ mục phình, chi phí lưu trữ tăng. Dùng template: `GET /bookings/{id}` (instrumentation Spring MVC tự lấy `http.route` từ mapping). Id đơn hàng đưa vào attribute. Metric label cũng vậy: không đưa user id, order id, URL đầy đủ vào label.
:::

## 3. Context propagation và header `traceparent`

**Ý chính:** bên gọi gửi context qua header W3C `traceparent` gồm bốn trường `version-traceid-parentid-flags`. Header sai định dạng bị bỏ qua lặng lẽ, trace đứt làm hai.

Context propagation là việc chuyển trace id và span id hiện tại sang bên kia ranh giới (service, thread, message). Chuẩn chung là **W3C Trace Context**: header `traceparent` và `tracestate`. Slide ghi `traceparent: <trace_id>-<span_id>`; đó là bản rút gọn, định dạng thật là:

```text
traceparent: 00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01
             │  │                                │                └ trace-flags (01 = sampled)
             │  │                                └ parent-id: 16 hex (8 byte), span id của bên gọi
             │  └ trace-id: 32 hex (16 byte)
             └ version: 00
```

- `trace-id` hoặc `parent-id` toàn số 0 là không hợp lệ; bên nhận bỏ qua header và bắt đầu trace mới.
- Bit thấp nhất của `trace-flags` là cờ **sampled**: bên gọi có ghi trace này. Bên nhận dùng nó để quyết định có ghi tiếp không (sampler `parentbased`).
- `tracestate` mang dữ liệu riêng của vendor, dạng `key=value` cách nhau dấu phẩy, tối đa 32 cặp.
- OTel còn có header `baggage` mang cặp key-value của ứng dụng (ví dụ `tenant=acme`) qua mọi service.

:::pitfall[`traceparent` chỉ gồm trace id và span id là sai định dạng và sẽ bị bỏ qua]{level=mid}
Header đúng có bốn phần, ví dụ `00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01`, toàn chữ thường. Tự viết code gửi `traceparent: <trace>-<span>` (như sơ đồ đơn giản hoá) hoặc hex viết hoa thì bên nhận đúng chuẩn coi header không hợp lệ và tạo trace mới: trace đứt làm hai mà không có lỗi nào. Dùng propagator của OTel thay vì tự ghép chuỗi.
:::

::::deep[Tự viết parse và tạo traceparent bằng Java 21 thuần]
Chỉ để học; code thật dùng `W3CTraceContextPropagator` của OTel. Mình đã chạy với JDK 21:

```java
import java.security.SecureRandom;
import java.util.HexFormat;
import java.util.Optional;
import java.util.regex.Pattern;

public record TraceParent(String traceId, String spanId, boolean sampled) {

    private static final Pattern FORMAT =
            Pattern.compile("^([0-9a-f]{2})-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$");
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final HexFormat HEX = HexFormat.of();

    /** Đọc header đến; rỗng nghĩa là "bắt đầu trace mới". */
    public static Optional<TraceParent> parse(String header) {
        if (header == null) return Optional.empty();
        var m = FORMAT.matcher(header.trim());
        if (!m.matches() || m.group(1).equals("ff")) return Optional.empty();
        String traceId = m.group(2), spanId = m.group(3);
        if (traceId.chars().allMatch(c -> c == '0') || spanId.chars().allMatch(c -> c == '0')) {
            return Optional.empty();
        }
        boolean sampled = (Integer.parseInt(m.group(4), 16) & 0x01) == 1;
        return Optional.of(new TraceParent(traceId, spanId, sampled));
    }

    public static TraceParent newRoot(boolean sampled) {
        return new TraceParent(randomHex(16), randomHex(8), sampled);
    }

    /** Span con: giữ trace id, span id mới; span id của bên gọi trở thành cha. */
    public TraceParent child() {
        return new TraceParent(traceId, randomHex(8), sampled);
    }

    public String header() {
        return "00-" + traceId + "-" + spanId + "-" + (sampled ? "01" : "00");
    }

    private static String randomHex(int bytes) {
        byte[] b = new byte[bytes];
        do { RANDOM.nextBytes(b); } while (allZero(b));
        return HEX.formatHex(b);
    }

    private static boolean allZero(byte[] b) {
        for (byte x : b) if (x != 0) return false;
        return true;
    }

    public static void main(String[] args) {
        String incoming = "00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01";
        var parent = parse(incoming).orElseGet(() -> newRoot(true));
        var child = parent.child();
        System.out.println("parent  " + parent.header());
        System.out.println("child   " + child.header() + " (parent span " + parent.spanId() + ")");
        System.out.println("bad1    " + parse("00-00000000000000000000000000000000-b7ad6b7169203331-01"));
        System.out.println("bad2    " + parse("00-0AF7651916CD43DD8448EB211C80319C-b7ad6b7169203331-01"));
        System.out.println("simple  " + parse("0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331"));
    }
}
```

Kết quả:

```text
parent  00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01
child   00-0af7651916cd43dd8448eb211c80319c-6b6d3322f8c71382-01 (parent span b7ad6b7169203331)
bad1    Optional.empty
bad2    Optional.empty
simple  Optional.empty
```

Bản này chặt hơn chuẩn ở một điểm: chuẩn yêu cầu bên nhận cố đọc header có version cao hơn `00` theo bốn trường đầu, còn ở đây chỉ chấp nhận đúng định dạng version `00`.
::::

### Context bị mất ở đâu

Trong một process, context nằm trong `ThreadLocal` (OTel `Context.current()`). Nó mất ở mọi chỗ công việc nhảy sang thread khác hoặc ra khỏi process mà không ai mang theo:

- **`ExecutorService`, `CompletableFuture.supplyAsync`, `@Async`**: Java agent tự bọc các executor phổ biến; tự viết thì dùng `Context.current().wrap(runnable)` hoặc `Context.taskWrapping(executor)`. Bọc executor bằng `TaskDecorator` để mang cả MDC và `SecurityContext` theo có ở [bài CompletableFuture](/posts/completablefuture-va-lap-trinh-bat-dong-bo).
- **Message broker**: context phải nằm trong header của message. Agent làm sẵn cho Kafka client, RabbitMQ, JMS. Với Kafka, span consumer có cha là span producer, nên một trace kéo dài qua cả phần bất đồng bộ.
- **Job định kỳ, batch đọc bảng outbox**: không có request đến nên mỗi lần chạy là trace mới. Muốn nối với request gốc thì lưu `traceparent` vào bản ghi outbox và dùng **span link** khi xử lý.

:::pitfall[`baggage` được gửi tới mọi service phía sau, kể cả bên thứ ba]{level=senior}
Baggage là header HTTP bình thường, propagator thêm vào mọi request đi ra, kể cả request tới API đối tác hay cổng thanh toán. Đưa email, số điện thoại hay token vào baggage là làm lộ dữ liệu cá nhân, và làm mọi request nặng thêm. Chỉ để giá trị ngắn, không nhạy cảm (tenant id, tên thí nghiệm A/B), và cân nhắc lọc header `baggage` và `traceparent` ở chỗ gọi ra ngoài hệ thống.
:::

## 4. Kiến trúc OpenTelemetry

**Ý chính:** code chỉ phụ thuộc OTel API; SDK hoặc Java agent tạo span và gửi qua OTLP tới Collector; Collector batch, lọc, sampling rồi chuyển tới kho lưu trữ.

```mermaid
flowchart LR
  subgraph App["Ứng dụng Java"]
    API["OTel API<br/>(code gọi)"] --> SDK["OTel SDK<br/>sampler, processor, exporter"]
    AG["Java agent<br/>tự instrument Spring, JDBC, Kafka..."] --> SDK
  end
  SDK -- "OTLP gRPC :4317<br/>hoặc HTTP :4318" --> COL["OTel Collector<br/>receivers → processors → exporters"]
  COL --> ST[("Kho lưu trữ<br/>ClickHouse / Tempo / Jaeger")]
  ST --> UI["Giao diện<br/>SigNoz / Grafana"]
```

- **API**: interface để tạo span, đọc context. Thư viện chỉ phụ thuộc API, không phụ thuộc SDK.
- **SDK**: phần cài đặt: sampler, span processor (thường là `BatchSpanProcessor`), exporter.
- **Instrumentation**: code tạo span cho thư viện có sẵn. Java agent (zero-code) chèn bytecode lúc load class cho hàng trăm thư viện: Spring MVC/WebFlux, JDBC, Hibernate, Kafka, RestTemplate/WebClient, gRPC, Redis client.
- **OTLP**: giao thức gửi dữ liệu, trên gRPC (cổng 4317) hoặc HTTP/protobuf (cổng 4318).
- **Collector**: process riêng nhận, xử lý, chuyển tiếp dữ liệu. Pipeline gồm receivers (OTLP, Jaeger, Prometheus), processors (memory limiter, batch, sampling, xoá attribute nhạy cảm), exporters (gửi tới một hay nhiều backend).
- **Backend**: SigNoz (lưu vào ClickHouse, column store hợp với span nhiều cột, ghi nhiều, đọc theo khoảng thời gian), Jaeger, Grafana Tempo, hoặc dịch vụ trả phí.

### Gắn Java agent

Cách của khoá học: tải `opentelemetry-javaagent.jar`, cấu hình qua biến môi trường để không sửa lệnh chạy:

```bash
export JAVA_TOOL_OPTIONS="-javaagent:/otel/opentelemetry-javaagent.jar"
export OTEL_SERVICE_NAME=booking-service
export OTEL_RESOURCE_ATTRIBUTES=deployment.environment=prod,service.version=1.4.2
export OTEL_EXPORTER_OTLP_ENDPOINT=http://otel-collector:4318
export OTEL_EXPORTER_OTLP_PROTOCOL=http/protobuf
export OTEL_TRACES_SAMPLER=parentbased_traceidratio
export OTEL_TRACES_SAMPLER_ARG=0.1
java -jar booking-service.jar
```

Cần nhớ: protocol và cổng phải khớp nhau, và sampler mặc định ghi 100% trace, quá đắt cho production tải lớn (mục 5).

::::deep[Mặc định của Java agent theo tài liệu OTel]
- Từ bản 2.0, agent mặc định gửi OTLP qua **`http/protobuf`** (4318); trước đó là `grpc` (4317). README khoá học đặt `grpc` và `:4317`: vẫn đúng, miễn protocol và cổng khớp nhau.
- Exporter mặc định của traces, metrics, logs đều là `otlp`; propagator mặc định là `tracecontext,baggage`.
- Sampler mặc định `parentbased_always_on` ghi 100% trace: hợp khi dev, quá đắt cho production tải lớn.
- Collector không bắt buộc, SDK gửi thẳng tới backend được. Nhưng tài liệu OTel khuyên chạy Collector cạnh service: service đẩy dữ liệu đi nhanh, retry, batch, lọc dữ liệu nhạy cảm do Collector lo.
::::

:::tradeoff[Java agent, Spring Boot starter của OTel hay Micrometer Tracing]{level=senior}
- **Java agent** (zero-code): không sửa code, phủ nhiều thư viện nhất, đổi version độc lập với app. Nhược: khởi động chậm thêm vài giây (đáng kể với serverless), bytecode instrumentation khó debug, không chạy với GraalVM native image.
- **OpenTelemetry Spring Boot starter**: dependency trong build, cấu hình bằng `application.yml`, hợp native image. Nhược: phủ ít thư viện hơn, version gắn với app.
- **Micrometer Tracing** (mặc định của Spring Boot 3 qua Actuator, bridge sang OTel hoặc Brave): đồng bộ với Micrometer metrics và Observation API của Spring, có exemplar sẵn. Nhược: phụ thuộc thư viện có hỗ trợ Observation không.
- Chọn một. Bật cùng lúc agent và starter (hoặc agent và Micrometer bridge) dễ tạo span trùng, hai trace id cho một request.
:::

### Span tự tạo

Agent đã tạo span cho HTTP và DB; bước nghiệp vụ quan trọng bên trong thì tự thêm, bằng `@WithSpan` hoặc OTel API. Nhớ `span.end()` trong `finally`: quên là span không bao giờ được export.

::::deep[Code tạo span bằng @WithSpan và bằng OTel API]
Cần dependency `opentelemetry-api` và `opentelemetry-instrumentation-annotations`. Mình không chạy đoạn này vì cần cả ứng dụng và agent.

```java
@Service
@RequiredArgsConstructor
class PricingService {

    private final Tracer tracer;   // GlobalOpenTelemetry.getTracer("booking") hoặc bean

    // Cách 1: annotation, agent tạo span tên "PricingService.quote"
    @WithSpan
    Money quote(@SpanAttribute("homestay.id") long homestayId, DateRange nights) {
        return compute(homestayId, nights);
    }

    // Cách 2: API, kiểm soát tên, attribute, event và status
    Money quoteManual(long homestayId, DateRange nights) {
        Span span = tracer.spanBuilder("pricing.quote")
                .setAttribute("homestay.id", homestayId)
                .setAttribute("pricing.nights", nights.count())
                .startSpan();
        try (Scope ignored = span.makeCurrent()) {      // span con của request hiện tại
            Money total = compute(homestayId, nights);
            span.setAttribute("pricing.total_vnd", total.amount().longValue());
            return total;
        } catch (RuntimeException e) {
            span.recordException(e);
            span.setStatus(StatusCode.ERROR, e.getMessage());
            throw e;
        } finally {
            span.end();                                  // quên end() là span không bao giờ được export
        }
    }
}
```
::::

## 5. Sampling: ghi bao nhiêu

**Ý chính:** ghi hết thì đắt hơn cả hệ thống chính, nên phải sampling (chỉ giữ một phần trace). Head sampling quyết định ở đầu trace, rẻ nhưng mù với lỗi; tail sampling quyết định ở Collector sau khi thấy cả trace.

Tính nhanh: 2.000 request/giây × 20 span × 1 KB/span (sau nén) = 40.000 span/giây, 40 MB/giây, khoảng **3,5 TB mỗi ngày**. Phần lớn trace lại giống nhau (nhanh, thành công).

| | Head sampling | Tail sampling |
| --- | --- | --- |
| Quyết định ở đâu, khi nào | service đầu tiên, khi trace bắt đầu, theo trace id | Collector, sau khi thấy (gần) đủ trace |
| Ví dụ | `traceidratio` 0.1 giữ 10% | giữ mọi trace lỗi, mọi trace > 2 giây, mọi trace payment, 5% còn lại |
| Ưu | rẻ, đơn giản, không trạng thái; cờ sampled đi theo `traceparent` nên các service dùng `parentbased_*` theo quyết định gốc, trace không khuyết | giữ đúng trace đáng xem |
| Nhược | chưa biết request lỗi hay chậm: 90% trace lỗi cũng bị bỏ | Collector giữ span trong bộ nhớ chờ (`decision_wait`), có trạng thái, **mọi span của một trace phải tới cùng một instance Collector** |

::::deep[Cấu hình Collector tail sampling đã chạy thử]
Mình đã kiểm cấu hình dưới bằng `otelcol-contrib validate` (bản 0.114.0) và chạy thử: gửi bốn trace (một lỗi, một chậm 3 giây, một của payment-service, một nhanh và thành công), Collector chỉ xuất ba trace đầu.

```yaml
receivers:
  otlp:
    protocols:
      grpc:
        endpoint: 0.0.0.0:4317
      http:
        endpoint: 0.0.0.0:4318

processors:
  memory_limiter:            # đặt đầu pipeline: từ chối dữ liệu thay vì bị OOM kill
    check_interval: 1s
    limit_percentage: 80
    spike_limit_percentage: 20
  tail_sampling:
    decision_wait: 10s       # chờ span của trace về đủ
    num_traces: 50000        # số trace giữ trong bộ nhớ
    policies:                # giữ trace nếu khớp BẤT KỲ policy nào
      - name: keep-errors
        type: status_code
        status_code: { status_codes: [ERROR] }
      - name: keep-slow
        type: latency
        latency: { threshold_ms: 2000 }
      - name: keep-payments
        type: string_attribute
        string_attribute: { key: service.name, values: [payment-service] }
      - name: sample-the-rest
        type: probabilistic
        probabilistic: { sampling_percentage: 5 }
  batch:
    send_batch_size: 8192
    timeout: 2s

exporters:
  otlp/backend:
    endpoint: signoz-otel-collector:4317
    tls:
      insecure: true

service:
  pipelines:
    traces:
      receivers: [otlp]
      processors: [memory_limiter, tail_sampling, batch]
      exporters: [otlp/backend]
```

:::pitfall[Image `otelcol-contrib` đọc cấu hình ở `/etc/otelcol-contrib/config.yaml`]{level=mid}
Khi chạy thử, mình mount file vào `/etc/otelcol/config.yaml`. Collector vẫn chạy, nhận dữ liệu, nhưng tail sampling "không có tác dụng": mọi trace đều được xuất. Thật ra nó chạy cấu hình mặc định của image (receiver Jaeger, Zipkin, không sampling), vì image contrib đọc `/etc/otelcol-contrib/config.yaml`. Luôn xem log khởi động để chắc pipeline có đúng processor đã khai báo, hoặc truyền `--config` tường minh.
:::
::::

:::tradeoff[Head sampling hay tail sampling]{level=senior}
- **Head** (`parentbased_traceidratio` trong SDK): gần như không tốn gì, trace luôn đầy đủ. Nhưng mù với kết quả: tỷ lệ 10% là mất 90% trace lỗi, lỗi hiếm có thể không bao giờ được ghi.
- **Tail** (processor `tail_sampling` ở Collector): giữ được lỗi, request chậm, endpoint quan trọng. Chi phí: mọi span vẫn phải gửi tới Collector (mạng và CPU ở service), Collector cần bộ nhớ cho `num_traces` × số span mỗi trace trong `decision_wait`, và cần hai tầng Collector với `loadbalancing` exporter định tuyến theo trace id.
- Thường kết hợp: head sampling mức cao (ví dụ 50%) để bảo vệ pipeline, rồi tail sampling để chọn lọc. Hệ thống dưới vài trăm request/giây thì giữ 100% với thời hạn lưu ngắn còn rẻ hơn công vận hành tail sampling.
:::

:::pitfall[Mỗi service tự đặt tỷ lệ sampling riêng làm trace bị khuyết đoạn]{level=senior}
Service A dùng `traceidratio` 10%, service B dùng `traceidratio` 50%, không có `parentbased`: mỗi bên quyết định độc lập. Trace A giữ có thể bị B bỏ và ngược lại, nên giao diện thấy span cha mất span con, hoặc span mồ côi. Dùng `parentbased_*` ở mọi service để quyết định của gốc (trong cờ sampled của `traceparent`) được tôn trọng suốt đường đi, và chỉ đặt tỷ lệ ở điểm vào (gateway hoặc service đầu tiên).
:::

## 6. Nối log với trace

**Ý chính:** Java agent tự đưa `trace_id`, `span_id`, `trace_flags` vào MDC của Logback/Log4j; chỉ cần in chúng ra là từ một span tìm được đúng dòng log của nó.

MDC (Mapped Diagnostic Context) là túi key-value gắn với thread, logger in kèm vào mỗi dòng.

```xml
<!-- logback-spring.xml -->
<pattern>%d{ISO8601} %-5level [%X{trace_id},%X{span_id}] %logger{36} - %msg%n</pattern>
```

Tốt hơn là log JSON (Spring Boot 3.4 có structured logging sẵn: `logging.structured.format.console=ecs` hoặc `logstash`), gửi qua OTLP hay agent thu log, để từ span trên giao diện bấm ra đúng log. Hai chỗ khác dùng trace id:

- **Response lỗi**: trả `traceId` trong body lỗi (ProblemDetail) để người dùng hay đội hỗ trợ gửi lại, kỹ sư tra thẳng trace. Xem [Xử lý lỗi trong Spring Boot](/posts/xu-ly-loi-spring-boot).
- **Exemplar**: metric histogram (ví dụ latency) đính kèm trace id của vài mẫu; bấm vào điểm cao trên biểu đồ p99 là mở ra trace cụ thể.

Cách chọn field cho log JSON, truyền MDC qua thread pool và pipeline đưa log về Elasticsearch hay Loki có ở [logging tập trung với ELK và structured log](/posts/logging-tap-trung-elk-va-structured-log).

:::til[Span được export theo lô, và có thể bị bỏ khi hàng đợi đầy]{level=senior}
SDK không gửi từng span ngay mà đưa vào `BatchSpanProcessor`: hàng đợi mặc định 2.048 span, gửi theo lô 512 span hoặc mỗi 5 giây. Collector chậm hay chết thì hàng đợi đầy và span mới bị **bỏ âm thầm** để không làm chậm ứng dụng. Theo dõi metric span bị drop của SDK. Khi tắt ứng dụng phải để SDK flush (agent làm sẵn qua shutdown hook; tự cấu hình SDK thì gọi `close()`), nếu không các span cuối, thường chính là span của request đang lỗi lúc tắt, sẽ mất.
:::

## 7. Những vấn đề khi vận hành

**Ý chính:** bốn việc phải lo khi chạy thật: đồng hồ lệch, dữ liệu nhạy cảm, chi phí CPU/heap ở service, và thời hạn lưu.

- **Đồng hồ lệch** (clock skew): span của hai máy dùng hai đồng hồ, lệch vài mili giây làm span con trông như bắt đầu trước span cha. Chạy NTP/chrony; khi đọc waterfall, tin thời lượng từng span hơn vị trí tương đối giữa các máy.
- **Dữ liệu nhạy cảm**: instrumentation có thể ghi câu SQL (tham số được làm sạch mặc định), URL có token trong query string, header. Lọc ở Collector bằng processor `attributes`/`redaction` trước khi dữ liệu rời hạ tầng.
- **Chi phí ở service**: agent thêm vài phần trăm CPU và vài chục MB heap; đo trước và sau khi bật. Tắt instrumentation không cần (`OTEL_INSTRUMENTATION_<NAME>_ENABLED=false`) nếu một thư viện tạo quá nhiều span vụn. Đo trước và sau thế nào cho đúng (cùng mức tải, so p99, không so trung bình) có ở [Performance test](/posts/performance-test-load-stress-soak).
- **Thời gian lưu**: trace có giá trị vài ngày tới vài tuần; đặt TTL cho bảng ClickHouse thay vì giữ mãi.

## Bài tập

### Bài 1: Đọc và tạo traceparent

Đề: gateway nhận `traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01` và gọi booking-service. (a) Trace id, span id của bên gọi, có được sample không? (b) Header gateway gửi xuống booking-service trông thế nào? (c) Nếu header nhận được là `00-4bf92f3577b34da6a3ce929d0e0e4736-0000000000000000-01` thì sao?

::::deep[Lời giải Bài 1]
(a) Trace id `4bf92f3577b34da6a3ce929d0e0e4736`, parent span id `00f067aa0ba902b7`, flags `01` nên đã được sample.

(b) Gateway tạo span của nó với span id mới, ví dụ `53995c3f42cd8ad8`, và gửi `00-4bf92f3577b34da6a3ce929d0e0e4736-53995c3f42cd8ad8-01`: trace id giữ nguyên, parent-id là span id **của gateway**, không phải `00f067aa0ba902b7`.

(c) parent-id toàn số 0 là không hợp lệ: gateway bỏ qua header, bắt đầu trace mới với trace id mới. Gặp nhiều thì đó là dấu hiệu một client hay proxy phía trước đang tạo header sai.
::::

### Bài 2: Chính sách sampling cho hệ thống đặt phòng

Đề: hệ thống 3.000 request/giây lúc cao điểm, ngân sách lưu khoảng 300 GB trace mỗi ngày, mỗi trace trung bình 15 span, 1 KB/span. Yêu cầu: không mất trace lỗi, xem được request chậm, luồng thanh toán phải đủ. Thiết kế sampling.

::::deep[Lời giải Bài 2]
Giữ hết cần 3.000 × 15 × 1 KB = 45 MB/s, khoảng 3,9 TB/ngày lúc cao điểm, gấp hơn 10 lần ngân sách.

Dùng tail sampling ở Collector như cấu hình mục 5: giữ 100% trace có lỗi, 100% trace trên 2 giây, 100% trace có `payment-service`, 5% phần còn lại. Nếu lỗi và chậm chiếm khoảng 2%, thanh toán khoảng 3%, tổng giữ khoảng 5% + 0,95 × 5% ≈ 10%, tức khoảng 380 GB/ngày nếu cả ngày đều ở mức cao điểm. Trung bình cả ngày thấp hơn nên vừa ngân sách.

Triển khai:

- Tầng 1: Collector agent (sidecar hay DaemonSet) với `loadbalancing` exporter theo `traceID`. Tầng 2: nhóm Collector chạy `tail_sampling`.
- SDK để `parentbased_always_on` để mọi span tới Collector.
- Theo dõi metric `otelcol_processor_tail_sampling_*` và bộ nhớ Collector; quá tải thì thêm head sampling 50% ở gateway.
::::

### Bài 3: Trace bị đứt ở Kafka

Đề: trên SigNoz, trace của `POST /bookings` dừng ở span `send booking-created`; phần notification-service xử lý message xuất hiện thành trace riêng. Liệt kê nguyên nhân có thể và cách kiểm tra.

::::deep[Lời giải Bài 3]
1. notification-service không chạy agent hoặc tắt instrumentation Kafka: xem log khởi động của agent.
2. Message không mang header `traceparent`: xem bằng `kafka-console-consumer --property print.headers=true`. Nguyên nhân hay gặp: producer đi qua lớp tự viết (ví dụ outbox relay đọc DB rồi gửi) nên context của request gốc không còn. Sửa bằng cách lưu `traceparent` vào bảng outbox và đặt lại vào header khi gửi.
3. Consumer xử lý theo lô: một span xử lý message từ nhiều trace, instrumentation dùng span link thay vì quan hệ cha con. Trên giao diện cần mở link để tới trace gốc.
::::

## Ghi nhớ

- Viết ra được bốn trường của `traceparent`, và biết vì sao bản rút gọn `<trace>-<span>` làm trace đứt.
- Kể được ba chỗ context hay bị mất (thread pool, broker, outbox/job) và cách mang nó theo.
- So sánh được head và tail sampling: quyết định ở đâu, tốn gì, vì sao cần định tuyến theo trace id.
- Giải thích được vì sao span name phải là route template và baggage không được chứa dữ liệu cá nhân.
- Biết đi từ một báo cáo lỗi tới nguyên nhân: `traceId` trong response → trace → log qua MDC.

## Câu hỏi phỏng vấn

### Junior

:::interview[Trace và span khác nhau thế nào?]{level=junior}
**Trace là toàn bộ hành trình của một request (một trace id); span là một đoạn công việc trong trace.**

Span (một lần gọi HTTP, một query, một lần gửi message) có thời điểm bắt đầu, kết thúc, attribute và span cha. Các span cùng trace id ghép thành cây, cho biết thời gian nằm ở đâu.
:::

:::interview[Log, metric và trace dùng vào việc gì?]{level=junior}
**Metric báo hệ thống có ổn không, trace chỉ ra một request chậm ở đâu, log cho chi tiết ở một điểm.**

Metric (p99, tỷ lệ lỗi) rẻ để giữ lâu. Thường đi từ metric báo động sang trace để khoanh vùng, rồi xem log của đúng span đó; trace id là thứ nối ba loại lại.
:::

### Mid

:::interview[Context được truyền giữa các service thế nào?]{level=mid}
**Qua header W3C Trace Context: `traceparent` dạng `version-traceid-parentid-flags`, cộng `tracestate` cho dữ liệu riêng của vendor.**

Ví dụ `00-<32 hex>-<16 hex>-01`. Bên gọi đặt span id của mình vào parent-id, bên nhận tạo span con với cùng trace id. Với message broker, context nằm trong header của message. Trong process, context nằm trong ThreadLocal nên phải được mang theo khi chuyển sang thread khác.
:::

:::interview[Java agent của OpenTelemetry làm gì?]{level=mid}
**Nó chèn bytecode lúc load class để tự tạo span cho thư viện phổ biến, không cần sửa code.**

Agent phủ Spring MVC, JDBC, Kafka, HTTP client; tự propagate context qua header và executor, đưa trace id vào MDC của log, export traces, metrics, logs qua OTLP. Cấu hình bằng biến môi trường `OTEL_*`. Đổi lại khởi động lâu hơn và không chạy với native image.
:::

:::interview[Vì sao nên có OTel Collector thay vì gửi thẳng tới backend?]{level=mid}
**Để service chỉ việc đẩy dữ liệu nhanh, còn batch, retry, lọc, sampling và định tuyến do Collector lo.**

Collector còn giới hạn bộ nhớ, lọc dữ liệu nhạy cảm, chạy tail sampling, gửi tới một hay nhiều backend. Đổi backend không cần deploy lại service. Hệ thống nhỏ hoặc khi dev thì gửi thẳng cũng được.
:::

:::interview[Bạn thấy span con bắt đầu trước span cha trên waterfall. Vì sao?]{level=mid}
**Đồng hồ của hai máy lệch nhau (clock skew).**

Thời lượng từng span vẫn đúng vì đo trên cùng một máy, nhưng vị trí tương đối giữa các máy sai theo độ lệch. Chạy NTP/chrony trên mọi máy và đừng kết luận dựa trên vài mili giây lệch giữa service.
:::

### Senior

:::interview[Head sampling và tail sampling khác nhau thế nào, bạn chọn cái nào?]{level=senior}
**Head quyết định ở đầu trace theo trace id, rẻ nhưng mù với lỗi; tail quyết định ở Collector sau khi thấy trace, giữ được lỗi nhưng tốn và có trạng thái.**

- Head: quyết định đi theo cờ sampled nên trace luôn đủ, nhưng không biết request có lỗi hay chậm.
- Tail: phải gửi mọi span tới Collector, Collector cần bộ nhớ và cần định tuyến theo trace id để mọi span của một trace tới cùng instance.
- Tải nhỏ: giữ 100% với thời hạn lưu ngắn. Tải lớn: tail sampling giữ lỗi, chậm, luồng quan trọng và một tỷ lệ nhỏ phần còn lại, thêm head sampling bảo vệ phía trước nếu cần.
:::

:::interview[Làm sao giữ trace liền mạch qua Kafka và qua outbox?]{level=senior}
**Mang `traceparent` trong header message; với outbox thì lưu nó vào bản ghi outbox để relay đặt lại.**

Producer đặt `traceparent` vào header (agent làm sẵn với Kafka client), consumer đọc ra và tạo span con hoặc span link. Với outbox, request gốc chỉ ghi DB, relay gửi message sau trong thread khác không có context, nên relay phải lấy `traceparent` từ bản ghi. Consumer xử lý theo lô thì dùng span link vì một span không thể có nhiều cha.
:::

:::interview[Tracing làm hệ thống chậm hay tốn kém ở đâu, bạn kiểm soát thế nào?]{level=senior}
**Tốn CPU/heap/khởi động ở service và tốn mạng/lưu trữ theo số span; kiểm soát bằng đo, sampling, cardinality thấp và TTL.**

- Ở service: CPU và heap của instrumentation, thời gian khởi động của agent, hàng đợi export. Ở mạng và lưu trữ: số span nhân số request.
- Kiểm soát: đo trước và sau khi bật, tắt instrumentation tạo span vụn, sampling, span name theo template, TTL ở kho lưu trữ, theo dõi số span bị drop.
- Export bất đồng bộ theo lô nên Collector chết không làm chậm request; đổi lại là mất span.
:::

:::interview[Một request lỗi được người dùng báo cáo. Bạn đi từ báo cáo tới nguyên nhân thế nào?]{level=senior}
**Lấy `traceId` từ response lỗi, mở trace tìm span Error, rồi xem log của đúng span qua `trace_id` trong MDC.**

Response lỗi trả `traceId` (ProblemDetail), người dùng hay đội hỗ trợ gửi lại. Trên trace, xem span nào có status Error và span nào chiếm thời gian. Vì vậy chính sách tail sampling phải luôn giữ trace có lỗi. Nếu trace không được giữ, vẫn dùng trace id để lọc log ở mọi service, vì log có trace id kể cả khi span không được sample.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| distributed tracing | /dɪˈstrɪbjuːtɪd ˈtreɪsɪŋ/ | truy vết request qua nhiều service | "Distributed tracing showed that 80% of the latency was in the payment call." |
| span | /spæn/ | một đoạn công việc trong trace | "Each outgoing HTTP call becomes a client span." |
| context propagation | /ˈkɒntekst ˌprɒpəˈɡeɪʃn/ | truyền context qua ranh giới | "Context propagation breaks whenever work jumps to another thread." |
| instrumentation | /ˌɪnstrəmenˈteɪʃn/ | code sinh ra telemetry | "The Java agent provides instrumentation for JDBC and Kafka out of the box." |
| sampling | /ˈsɑːmplɪŋ/ | chỉ giữ một phần dữ liệu | "We use tail sampling to keep every trace with an error." |
| exporter | /ɪkˈspɔːtə/ | thành phần gửi dữ liệu đi | "The OTLP exporter batches spans every five seconds." |
| collector | /kəˈlektə/ | process nhận và xử lý telemetry | "The collector redacts sensitive attributes before export." |
| cardinality | /ˌkɑːdɪˈnæləti/ | số giá trị khác nhau | "Putting the order ID in the span name blew up cardinality." |
| clock skew | /klɒk skjuː/ | độ lệch đồng hồ | "Clock skew made a child span appear before its parent." |
| span link | /spæn lɪŋk/ | liên kết tới span ở trace khác | "Batch consumers use span links instead of a single parent." |
| exemplar | /ɪɡˈzemplə/ | mẫu trace gắn vào metric | "Exemplars let us jump from a p99 spike to an actual trace." |
| baggage | /ˈbæɡɪdʒ/ | key-value đi theo request | "We never put personal data in baggage because it leaves our system." |

## Tham khảo

- [W3C Trace Context](https://www.w3.org/TR/trace-context/)
- [OpenTelemetry: Traces](https://opentelemetry.io/docs/concepts/signals/traces/)
- [OpenTelemetry: Sampling](https://opentelemetry.io/docs/concepts/sampling/)
- [OpenTelemetry: Java agent, getting started](https://opentelemetry.io/docs/zero-code/java/agent/getting-started/) và [cấu hình](https://opentelemetry.io/docs/zero-code/java/agent/configuration/)
- [OpenTelemetry: SDK environment variables](https://opentelemetry.io/docs/languages/sdk-configuration/general/)
- [OpenTelemetry Collector](https://opentelemetry.io/docs/collector/)

---

*Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
