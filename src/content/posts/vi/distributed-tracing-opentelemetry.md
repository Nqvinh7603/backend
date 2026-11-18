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

Khi cả hệ thống là một ứng dụng Spring Boot, một request chậm thì mở log, tìm theo thread, xem stack. Khi request đi qua gateway → booking-service → payment-service → Kafka → notification-service, mỗi service ghi log riêng, giờ máy lệch nhau vài mili giây, và không có gì nói dòng log nào ở payment thuộc về request nào ở booking. Câu hỏi "vì sao request này mất 3 giây" không trả lời được bằng log rời rạc.

**Distributed tracing** gắn cho mỗi request một id đi theo nó qua mọi service, và ghi lại mỗi đoạn công việc (gọi HTTP, query DB, gửi message) thành một **span** có thời điểm bắt đầu, kết thúc và cha của nó. Ghép lại được một cây, vẽ ra thành biểu đồ thác nước, nhìn là biết thời gian nằm ở đâu.

Bài này dựa trên sơ đồ tracing của dự án homestay trong khoá học (Spring Boot + OpenTelemetry Java agent + SigNoz), viết lại và bổ sung từ tài liệu chính thức của OpenTelemetry và W3C: khái niệm, định dạng `traceparent` đúng, kiến trúc agent → Collector → backend, sampling, và cách nối log với trace.

Liên quan: [Reverse proxy với Nginx](/posts/reverse-proxy-nginx-routing) (chuyển id request qua proxy), [Xử lý lỗi trong Spring Boot](/posts/xu-ly-loi-spring-boot) (trả `traceId` trong response lỗi).

## 1. Ba tín hiệu và vị trí của trace

OpenTelemetry (OTel) gom ba loại tín hiệu:

| Tín hiệu | Trả lời câu hỏi | Ví dụ |
| --- | --- | --- |
| Metric | Hệ thống có ổn không, xu hướng ra sao? | p99 latency, số request lỗi/giây |
| Log | Chuyện gì đã xảy ra ở một chỗ cụ thể? | "payment declined, code=51" |
| Trace | Request này đi qua đâu, chậm ở đâu? | cây span của một request |

Thứ tự dùng thường là: metric báo có vấn đề (p99 tăng) → trace chỉ ra request nào, chậm ở service nào, span nào → log của đúng span đó cho biết chi tiết. Ba thứ chỉ hữu ích khi nối được với nhau, và trace id là sợi dây nối.

## 2. Trace và span

**Trace** là toàn bộ hành trình của một request, định danh bằng một `trace_id` 16 byte. **Span** là một đoạn công việc trong đó, có:

- `span_id` (8 byte) và `parent_span_id` (span gốc không có cha);
- tên, thời điểm bắt đầu và kết thúc;
- **attributes**: cặp key-value mô tả công việc (`http.request.method`, `http.route`, `db.system`);
- **events**: các mốc có thời gian bên trong span (ví dụ một exception);
- **links**: tham chiếu tới span ở trace khác có quan hệ nhân quả (hay gặp với batch consumer: một span xử lý message từ nhiều trace);
- **status**: `Unset`, `Ok` hoặc `Error`;
- **span kind**: `Server` (nhận request đồng bộ), `Client` (gọi ra đồng bộ), `Producer` (gửi việc đi để xử lý sau), `Consumer` (xử lý việc từ producer), `Internal` (việc trong process, mặc định).

Sơ đồ của khoá học, vẽ lại: request vào Service 1, agent tạo context (trace `t1`, span `s1`, không có cha), gọi Service 2 kèm header, Service 2 tạo span con `s2` với cha `s1`, cả hai agent gửi span về Collector, Collector ghi vào kho lưu trữ, giao diện truy vấn để hiển thị.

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

Đọc một dòng là biết: 610 trên 790 ms là ở payment, và gần hết trong đó là chờ cổng thanh toán bên ngoài.

:::pitfall[Span name phải ít giá trị khác nhau: dùng route template, không dùng URL thật]{level=mid}
Span name như `GET /bookings/123`, `GET /bookings/124` tạo ra hàng triệu tên khác nhau: backend không gom nhóm được để tính p99 theo endpoint, bộ nhớ chỉ mục phình to, và chi phí lưu trữ tăng. Tên span nên là template: `GET /bookings/{id}` (instrumentation của Spring MVC tự lấy `http.route` từ mapping). Giá trị cụ thể như id đơn hàng đưa vào attribute. Quy tắc tương tự cho metric label: không đưa user id, order id, URL đầy đủ vào label.
:::

## 3. Context propagation và header `traceparent`

Để Service 2 biết span của nó là con của span nào, Service 1 phải gửi kèm context. Chuẩn chung là **W3C Trace Context**, gồm hai header `traceparent` và `tracestate`.

Sơ đồ của khoá học ghi `traceparent: <trace_id>-<span_id>`. Đó là bản rút gọn; định dạng thật có bốn trường hex chữ thường:

```text
traceparent: 00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01
             │  │                                │                └ trace-flags (01 = sampled)
             │  │                                └ parent-id: 16 hex (8 byte), span id của bên gọi
             │  └ trace-id: 32 hex (16 byte)
             └ version: 00
```

- `trace-id` toàn số 0 hoặc `parent-id` toàn số 0 là không hợp lệ; bên nhận phải bỏ qua header và bắt đầu trace mới.
- Bit thấp nhất của `trace-flags` là cờ **sampled**: bên gọi có ghi lại trace này. Bên nhận dùng nó để quyết định có ghi tiếp không (sampler `parentbased`).
- `tracestate` mang dữ liệu riêng của từng vendor dạng `key=value` cách nhau dấu phẩy, tối đa 32 cặp.
- Ngoài ra OTel có header `baggage` để mang cặp key-value của ứng dụng (ví dụ `tenant=acme`) qua mọi service.

:::pitfall[`traceparent` chỉ gồm trace id và span id là sai định dạng và sẽ bị bỏ qua]{level=mid}
Header đúng có bốn phần `version-traceid-parentid-flags`, ví dụ `00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01`, toàn chữ thường. Nếu tự viết code gửi `traceparent: <trace>-<span>` (như sơ đồ đơn giản hoá) hoặc viết hoa hex, bên nhận làm đúng chuẩn sẽ coi header không hợp lệ và tạo trace mới, nên trace bị đứt làm hai mà không có lỗi nào. Dùng propagator của OTel thay vì tự ghép chuỗi.
:::

Để thấy rõ cấu trúc, đây là một bản tự viết bằng Java 21 thuần (chỉ để học; code thật dùng `W3CTraceContextPropagator` của OTel). Mình đã chạy với JDK 21:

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

Bản này chặt hơn chuẩn ở một điểm: chuẩn yêu cầu bên nhận cố đọc header có version cao hơn `00` theo bốn trường đầu, còn ở đây chỉ chấp nhận đúng định dạng của version `00`.

### Context bị mất ở đâu

Trong một process, context nằm trong `ThreadLocal` (OTel `Context.current()`). Nó mất ở mọi chỗ công việc nhảy sang thread khác hoặc ra khỏi process mà không có ai mang theo:

- `ExecutorService`, `CompletableFuture.supplyAsync`, `@Async`: Java agent tự bọc các executor phổ biến; tự viết thì dùng `Context.current().wrap(runnable)` hoặc `Context.taskWrapping(executor)`.
- Message broker: context phải nằm trong header của message. Agent làm sẵn cho Kafka client, RabbitMQ, JMS. Với Kafka, span consumer có cha là span producer, nên một trace kéo dài qua cả phần bất đồng bộ.
- Job định kỳ, batch đọc từ bảng outbox: không có request đến nên mỗi lần chạy là một trace mới; muốn nối với request gốc phải lưu `traceparent` vào bản ghi outbox và dùng **span link** khi xử lý.

:::pitfall[`baggage` được gửi tới mọi service phía sau, kể cả bên thứ ba]{level=senior}
Baggage là header HTTP bình thường, được propagator thêm vào mọi request đi ra, kể cả request gọi API của đối tác hay cổng thanh toán. Đưa email, số điện thoại hay token vào baggage là làm lộ dữ liệu cá nhân ra ngoài, và nó còn làm mọi request nặng thêm. Chỉ để những giá trị ngắn, không nhạy cảm (tenant id, tên thí nghiệm A/B), và cân nhắc lọc header `baggage` và `traceparent` ở chỗ gọi ra ngoài hệ thống.
:::

## 4. Kiến trúc OpenTelemetry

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
- **OTLP**: giao thức gửi dữ liệu, chạy trên gRPC (cổng 4317) hoặc HTTP/protobuf (cổng 4318).
- **Collector**: một process riêng nhận, xử lý, chuyển tiếp dữ liệu. Pipeline gồm receivers (nhận OTLP, Jaeger, Prometheus), processors (memory limiter, batch, sampling, xoá attribute nhạy cảm), exporters (gửi tới một hay nhiều backend).
- **Backend**: SigNoz (lưu vào ClickHouse, một cột store hợp với dữ liệu span nhiều cột, ghi nhiều, đọc theo khoảng thời gian), Jaeger, Grafana Tempo, hoặc dịch vụ trả phí.

### Gắn Java agent

Cách của khoá học: tải `opentelemetry-javaagent.jar`, khai báo qua biến môi trường để không phải sửa lệnh chạy:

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

Vài điểm từ tài liệu:

- Java agent từ bản 2.0 mặc định gửi OTLP qua **`http/protobuf`** (cổng 4318); trước đó là `grpc` (4317). README của khoá học đặt `grpc` và endpoint `:4317`: vẫn đúng, miễn là protocol và cổng khớp nhau.
- Mặc định exporter của traces, metrics, logs đều là `otlp`; propagator mặc định là `tracecontext,baggage`.
- Sampler mặc định là `parentbased_always_on`: ghi 100% trace, phù hợp khi dev, quá đắt cho production có tải lớn (mục 5).
- Không bắt buộc có Collector: SDK gửi thẳng tới backend được. Nhưng tài liệu OTel khuyên chạy Collector cạnh service để service đẩy dữ liệu đi nhanh, còn retry, batch, lọc dữ liệu nhạy cảm do Collector lo.

:::tradeoff[Java agent, Spring Boot starter của OTel hay Micrometer Tracing]{level=senior}
- **Java agent** (zero-code): không sửa code, phủ nhiều thư viện nhất, đổi version độc lập với app. Nhược: thêm thời gian khởi động (vài giây, đáng kể với serverless), bytecode instrumentation khó debug, không chạy với GraalVM native image.
- **OpenTelemetry Spring Boot starter**: dependency trong build, cấu hình bằng `application.yml`, hợp native image. Nhược: phủ ít thư viện hơn agent, version gắn với app.
- **Micrometer Tracing** (mặc định của Spring Boot 3 qua Actuator, bridge sang OTel hoặc Brave): đồng bộ với Micrometer metrics và observation API của Spring, exemplar sẵn. Nhược: instrumentation phụ thuộc thư viện có hỗ trợ Observation hay không.
- Chọn một cái. Bật cùng lúc agent và starter (hoặc agent và Micrometer bridge) dễ tạo span trùng, hai trace id cho một request.
:::

### Span tự tạo

Agent đã tạo span cho HTTP và DB. Việc nghiệp vụ quan trọng bên trong thì tự thêm. Code dưới dùng OTel API (cần dependency `opentelemetry-api` và `opentelemetry-instrumentation-annotations`; mình không chạy đoạn này vì cần cả ứng dụng và agent):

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

## 5. Sampling: ghi bao nhiêu

Một phép tính nhanh: 2.000 request/giây, mỗi request trung bình 20 span, mỗi span khoảng 1 KB sau nén. Đó là 40.000 span/giây, 40 MB/giây, khoảng **3,5 TB mỗi ngày**. Ghi hết thì chi phí lưu trữ và mạng lớn hơn cả hệ thống chính. Phần lớn trace lại giống nhau (request thành công, nhanh), nên cần sampling.

**Head sampling**: quyết định ngay khi trace bắt đầu, ở service đầu tiên, dựa trên trace id. `traceidratio` với 0.1 giữ 10% trace. Cờ sampled đi theo `traceparent`, nên các service sau dùng `parentbased_*` sẽ theo quyết định của gốc và trace không bị khuyết đoạn. Ưu: rẻ, đơn giản, không cần trạng thái. Nhược: quyết định khi chưa biết request có lỗi hay chậm không, nên 90% trace lỗi cũng bị bỏ.

**Tail sampling**: quyết định sau khi đã thấy (gần) toàn bộ trace, ở Collector. Giữ mọi trace có lỗi, mọi trace chậm hơn 2 giây, mọi trace của payment, và 5% còn lại. Ưu: giữ đúng những trace đáng xem. Nhược: Collector phải giữ span trong bộ nhớ chờ trace kết thúc (`decision_wait`), có trạng thái, và **mọi span của một trace phải tới cùng một instance Collector**.

Cấu hình Collector dưới đây mình đã kiểm bằng `otelcol-contrib validate` (bản 0.114.0) và chạy thử: gửi bốn trace (một lỗi, một chậm 3 giây, một của payment-service, một nhanh và thành công), Collector chỉ xuất ba trace đầu.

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
Khi chạy thử, mình mount file vào `/etc/otelcol/config.yaml` và Collector vẫn chạy, nhận dữ liệu, nhưng tail sampling "không có tác dụng": mọi trace đều được xuất. Thật ra nó đang chạy cấu hình mặc định đi kèm image (có receiver Jaeger, Zipkin và không có sampling), vì image contrib đọc `/etc/otelcol-contrib/config.yaml`. Luôn kiểm tra log khởi động xem pipeline có đúng processor mình khai báo không, hoặc truyền `--config` tường minh.
:::

:::tradeoff[Head sampling hay tail sampling]{level=senior}
- **Head** (`parentbased_traceidratio` trong SDK): gần như không tốn gì, quyết định đi theo cờ sampled nên trace luôn đầy đủ. Nhưng mù với kết quả: tỷ lệ 10% nghĩa là 90% trace lỗi cũng mất, và lỗi hiếm có thể không bao giờ được ghi.
- **Tail** (processor `tail_sampling` ở Collector): giữ được lỗi, request chậm, endpoint quan trọng. Chi phí: mọi span vẫn phải gửi tới Collector (tốn mạng và CPU ở service), Collector cần bộ nhớ cho `num_traces` × số span mỗi trace trong `decision_wait`, và phải chạy hai tầng Collector với `loadbalancing` exporter định tuyến theo trace id để mọi span của một trace tới cùng một instance.
- Thường kết hợp: head sampling ở mức cao (ví dụ giữ 50%) để bảo vệ pipeline, rồi tail sampling ở Collector để chọn lọc. Hệ thống nhỏ dưới vài trăm request/giây thì giữ 100% và chỉ đặt thời hạn lưu trữ ngắn còn rẻ hơn công vận hành tail sampling.
:::

:::pitfall[Mỗi service tự đặt tỷ lệ sampling riêng làm trace bị khuyết đoạn]{level=senior}
Nếu service A dùng `traceidratio` 10% còn service B dùng `traceidratio` 50% mà không có `parentbased`, mỗi service tự quyết định độc lập: trace được A giữ có thể bị B bỏ và ngược lại, nên trên giao diện thấy span cha mà mất span con, hoặc span mồ côi. Dùng `parentbased_*` ở mọi service để quyết định của service gốc (ghi trong cờ sampled của `traceparent`) được tôn trọng suốt đường đi, và chỉ đặt tỷ lệ ở điểm vào (gateway hoặc service đầu tiên).
:::

## 6. Nối log với trace

Trace cho biết chậm ở span nào; chi tiết thì nằm trong log. Java agent tự đưa `trace_id`, `span_id`, `trace_flags` vào MDC của Logback và Log4j, nên chỉ cần in chúng ra:

```xml
<!-- logback-spring.xml -->
<pattern>%d{ISO8601} %-5level [%X{trace_id},%X{span_id}] %logger{36} - %msg%n</pattern>
```

Tốt hơn nữa là log dạng JSON (Spring Boot 3.4 có structured logging sẵn: `logging.structured.format.console=ecs` hoặc `logstash`), gửi qua OTLP hay qua agent thu log, để từ một span trên giao diện bấm ra đúng các dòng log của nó.

Thêm hai chỗ dùng trace id ngoài log:

- **Response lỗi**: trả `traceId` trong body lỗi (ProblemDetail) để người dùng hay đội hỗ trợ gửi lại, kỹ sư tra thẳng trace. Xem [Xử lý lỗi trong Spring Boot](/posts/xu-ly-loi-spring-boot).
- **Exemplar**: metric histogram (ví dụ latency) đính kèm trace id của vài mẫu; trên biểu đồ p99 bấm vào điểm cao là mở ra trace cụ thể.

:::til[Span được export theo lô, và có thể bị bỏ khi hàng đợi đầy]{level=senior}
SDK không gửi từng span ngay khi kết thúc mà đưa vào `BatchSpanProcessor`: hàng đợi mặc định 2.048 span, gửi theo lô 512 span hoặc mỗi 5 giây. Khi Collector chậm hay chết, hàng đợi đầy và span mới bị **bỏ âm thầm** để không làm chậm ứng dụng. Theo dõi metric span bị drop của SDK, và khi tắt ứng dụng phải để SDK flush (agent làm sẵn qua shutdown hook; tự cấu hình SDK thì gọi `close()`), nếu không các span cuối cùng, thường chính là span của request đang lỗi lúc tắt, sẽ mất.
:::

## 7. Những vấn đề khi vận hành

- **Đồng hồ lệch**: span của hai máy dùng hai đồng hồ. Lệch vài mili giây làm span con trông như bắt đầu trước span cha. Chạy NTP/chrony; khi đọc waterfall, tin vào thời lượng của từng span hơn là vị trí tương đối giữa các máy.
- **Dữ liệu nhạy cảm**: instrumentation có thể ghi câu SQL (đã được làm sạch tham số mặc định), URL có query string chứa token, header. Lọc ở Collector bằng processor `attributes`/`redaction` trước khi rời khỏi hạ tầng của mình.
- **Chi phí ở service**: agent thêm vài phần trăm CPU và vài chục MB heap; đo trước và sau khi bật. Tắt instrumentation không cần (`OTEL_INSTRUMENTATION_<NAME>_ENABLED=false`) nếu một thư viện tạo quá nhiều span vụn.
- **Thời gian lưu**: trace có giá trị trong vài ngày tới vài tuần; đặt TTL cho bảng ClickHouse thay vì giữ mãi.

## Bài tập

### Bài 1: Đọc và tạo traceparent

Đề: gateway nhận `traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01` và gọi booking-service. (a) Trace id, span id của bên gọi, có được sample không? (b) Header gateway gửi xuống booking-service trông thế nào? (c) Nếu header nhận được là `00-4bf92f3577b34da6a3ce929d0e0e4736-0000000000000000-01` thì sao?

Giải: (a) trace id `4bf92f3577b34da6a3ce929d0e0e4736`, parent span id `00f067aa0ba902b7`, flags `01` nên đã được sample. (b) Gateway tạo span của nó với span id mới, ví dụ `53995c3f42cd8ad8`, và gửi `00-4bf92f3577b34da6a3ce929d0e0e4736-53995c3f42cd8ad8-01`: trace id giữ nguyên, parent-id là span id **của gateway**, không phải `00f067aa0ba902b7`. (c) parent-id toàn số 0 là không hợp lệ, gateway bỏ qua header và bắt đầu trace mới với trace id mới; nếu gặp nhiều, đó là dấu hiệu một client hay proxy phía trước đang tạo header sai.

### Bài 2: Chính sách sampling cho hệ thống đặt phòng

Đề: hệ thống 3.000 request/giây lúc cao điểm, ngân sách lưu khoảng 300 GB trace mỗi ngày, mỗi trace trung bình 15 span, 1 KB/span. Yêu cầu: không mất trace lỗi, xem được request chậm, luồng thanh toán phải đủ. Thiết kế sampling.

Giải: giữ hết cần 3.000 × 15 × 1 KB = 45 MB/s, khoảng 3,9 TB/ngày lúc cao điểm, gấp hơn 10 lần ngân sách. Dùng tail sampling ở Collector như cấu hình mục 5: giữ 100% trace có lỗi, 100% trace trên 2 giây, 100% trace có `payment-service`, 5% phần còn lại. Nếu lỗi và chậm chiếm khoảng 2% và thanh toán khoảng 3%, tổng giữ khoảng 5% + 0,95 × 5% ≈ 10%, tức khoảng 380 GB/ngày nếu cả ngày đều ở mức cao điểm, trung bình cả ngày thấp hơn nên vừa ngân sách. Triển khai: tầng 1 là Collector agent (sidecar hay DaemonSet) với `loadbalancing` exporter theo `traceID`, tầng 2 là nhóm Collector chạy `tail_sampling`. SDK để `parentbased_always_on` để mọi span tới Collector. Theo dõi metric `otelcol_processor_tail_sampling_*` và bộ nhớ Collector; nếu quá tải, thêm head sampling 50% ở gateway.

### Bài 3: Trace bị đứt ở Kafka

Đề: trên SigNoz, trace của `POST /bookings` dừng ở span `send booking-created`; phần notification-service xử lý message xuất hiện thành trace riêng. Liệt kê nguyên nhân có thể và cách kiểm tra.

Giải: (1) notification-service không chạy agent hoặc tắt instrumentation Kafka: xem log khởi động của agent. (2) Message không mang header `traceparent`: dùng `kafka-console-consumer --property print.headers=true` để xem. Nguyên nhân hay gặp là producer đi qua một lớp tự viết (ví dụ outbox relay đọc từ DB rồi gửi) nên context của request gốc không còn; sửa bằng cách lưu `traceparent` vào bảng outbox và đặt lại vào header khi gửi. (3) Consumer xử lý theo lô: một span xử lý nhiều message từ nhiều trace, instrumentation dùng span link thay vì quan hệ cha con; trên giao diện cần mở link để đi tới trace gốc.

## Câu hỏi phỏng vấn

### Junior

:::interview[Trace và span khác nhau thế nào?]{level=junior}
Trace là toàn bộ hành trình của một request qua hệ thống, có một trace id. Span là một đoạn công việc trong trace (một lần gọi HTTP, một query, một lần gửi message) với thời điểm bắt đầu, kết thúc, attribute và span cha. Các span cùng trace id ghép thành cây, cho biết thời gian nằm ở đâu.
:::

:::interview[Log, metric và trace dùng vào việc gì?]{level=junior}
Metric cho biết hệ thống có ổn không và xu hướng (p99, tỷ lệ lỗi), rẻ để giữ lâu. Trace cho biết một request cụ thể đi qua đâu và chậm ở đâu. Log cho chi tiết ở một điểm. Thường đi từ metric báo động sang trace để khoanh vùng, rồi xem log của đúng span đó; trace id là thứ nối ba loại lại.
:::

### Mid

:::interview[Context được truyền giữa các service thế nào?]{level=mid}
Qua header theo chuẩn W3C Trace Context: `traceparent` có dạng `version-traceid-parentid-flags`, ví dụ `00-<32 hex>-<16 hex>-01`, cộng `tracestate` cho dữ liệu riêng của vendor. Bên gọi đặt span id của mình vào parent-id, bên nhận tạo span con với cùng trace id. Với message broker, context nằm trong header của message. Trong process, context nằm trong ThreadLocal nên phải được mang theo khi chuyển sang thread khác.
:::

:::interview[Java agent của OpenTelemetry làm gì?]{level=mid}
Nó là javaagent chèn bytecode lúc load class để tự tạo span cho các thư viện phổ biến (Spring MVC, JDBC, Kafka, HTTP client), tự propagate context qua header và qua executor, đưa trace id vào MDC của log, và export traces, metrics, logs qua OTLP. Không cần sửa code, cấu hình bằng biến môi trường `OTEL_*`. Đổi lại thời gian khởi động lâu hơn và không chạy với native image.
:::

:::interview[Vì sao nên có OTel Collector thay vì gửi thẳng tới backend?]{level=mid}
Service chỉ cần đẩy dữ liệu nhanh tới một Collector gần nó; Collector lo batch, retry, giới hạn bộ nhớ, lọc dữ liệu nhạy cảm, tail sampling và gửi tới một hay nhiều backend. Đổi backend không cần deploy lại service. Với hệ thống nhỏ hoặc khi dev, gửi thẳng cũng được.
:::

:::interview[Bạn thấy span con bắt đầu trước span cha trên waterfall. Vì sao?]{level=mid}
Hai span được ghi trên hai máy với hai đồng hồ, và đồng hồ lệch nhau. Thời lượng của từng span vẫn đúng vì đo trên cùng một máy, nhưng vị trí tương đối giữa các máy thì sai theo độ lệch. Chạy NTP/chrony trên mọi máy và đừng kết luận dựa trên vài mili giây lệch giữa service.
:::

### Senior

:::interview[Head sampling và tail sampling khác nhau thế nào, bạn chọn cái nào?]{level=senior}
Head quyết định ở đầu trace theo trace id, rẻ, quyết định đi theo cờ sampled nên trace luôn đủ, nhưng không biết request có lỗi hay chậm. Tail quyết định ở Collector sau khi đã thấy trace, giữ được lỗi và request chậm, nhưng phải gửi mọi span tới Collector, Collector có trạng thái, cần bộ nhớ và cần định tuyến theo trace id để mọi span của một trace tới cùng instance. Tải nhỏ thì giữ 100% với thời hạn lưu ngắn; tải lớn thì tail sampling giữ lỗi, chậm, luồng quan trọng và một tỷ lệ nhỏ phần còn lại, có head sampling bảo vệ phía trước nếu cần.
:::

:::interview[Làm sao giữ trace liền mạch qua Kafka và qua outbox?]{level=senior}
Producer đặt `traceparent` vào header của message (agent làm sẵn với Kafka client), consumer đọc ra và tạo span con hoặc span link. Với outbox, request gốc chỉ ghi DB, relay gửi message sau trong một thread khác không có context, nên phải lưu `traceparent` vào bản ghi outbox và relay đặt lại vào header. Consumer xử lý theo lô thì dùng span link vì một span không thể có nhiều cha.
:::

:::interview[Tracing làm hệ thống chậm hay tốn kém ở đâu, bạn kiểm soát thế nào?]{level=senior}
Ở service: CPU và heap của instrumentation, thời gian khởi động của agent, hàng đợi export. Ở mạng và lưu trữ: số span nhân số request. Kiểm soát: đo trước và sau khi bật, tắt instrumentation tạo span vụn, sampling, span name theo template để không bùng nổ cardinality, TTL ở kho lưu trữ, và theo dõi số span bị drop. Export bất đồng bộ theo lô nên Collector chết không làm chậm request, đổi lại là mất span.
:::

:::interview[Một request lỗi được người dùng báo cáo. Bạn đi từ báo cáo tới nguyên nhân thế nào?]{level=senior}
Response lỗi trả `traceId` (ProblemDetail), người dùng hay đội hỗ trợ gửi lại id đó. Tra trace: xem span nào có status Error và span nào chiếm thời gian; mở log của đúng span qua `trace_id` trong MDC. Nếu trace không được giữ do sampling, chính sách tail sampling phải luôn giữ trace có lỗi; nếu không có trace, dùng trace id để lọc log ở mọi service vì log vẫn có trace id kể cả khi span không được sample.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| distributed tracing | /dɪˈstrɪbjuːtɪd ˈtreɪsɪŋ/ | truy vết request qua nhiều service | "Distributed tracing showed that 80% of the latency was in the payment call." |
| span | /spæn/ | một đoạn công việc trong trace | "Each outgoing HTTP call becomes a client span." |
| context propagation | /ˈkɒntekst ˌprɒpəˈɡeɪʃn/ | truyền context qua ranh giới | "Context propagation breaks whenever work jumps to another thread." |
| instrumentation | /ˌɪnstrəmenˈteɪʃn/ | code sinh ra telemetry | "The Java agent provides instrumentation for JDBC and Kafka out of the box." |
| sampling | /ˈsɑːmplɪŋ/ | chỉ giữ một phần dữ liệu | "We use tail sampling to keep every trace with an error." |
| head-based / tail-based | /hed beɪst/ /teɪl beɪst/ | quyết định ở đầu / sau khi xong trace | "Head-based sampling is cheap but blind to errors." |
| exporter | /ɪkˈspɔːtə/ | thành phần gửi dữ liệu đi | "The OTLP exporter batches spans every five seconds." |
| collector | /kəˈlektə/ | process nhận và xử lý telemetry | "The collector redacts sensitive attributes before export." |
| cardinality | /ˌkɑːdɪˈnæləti/ | số giá trị khác nhau | "Putting the order ID in the span name blew up cardinality." |
| waterfall view | /ˈwɔːtəfɔːl vjuː/ | biểu đồ thác nước của trace | "The waterfall view made the sequential calls obvious." |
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
