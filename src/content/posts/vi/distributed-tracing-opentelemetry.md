---
title: "Distributed tracing với OpenTelemetry: trace, span, traceparent và sampling"
description: "Một request đi qua gateway, booking, payment và Kafka thì debug thế nào: trace và span, header W3C traceparent, chọn giữa spring-boot-starter-opentelemetry của Spring Boot 4, Java agent và starter của OTel, OTLP và Collector, head và tail sampling có cấu hình Collector đã chạy thử, nối log với trace, duyệt cấu hình tracing do AI viết."
date: 2026-11-18
area: devops-tooling
level: senior
kind: concept
series: backend-advanced
tags: [opentelemetry, distributed-tracing, traceparent, sampling, otel-collector]
---

:::summary
```mermaid
flowchart LR
  G["gateway"] -->|"traceparent"| B["booking"]
  B -->|"traceparent"| P["payment"]
  G & B & P -->|"OTLP"| C["Collector: sampling"]
  C --> S["Kho + giao diện"]
```

- Trace là hành trình một request (`trace_id` 16 byte); span là một đoạn việc (`span_id` 8 byte, có cha).
- `traceparent` đúng: `00-<trace 32 hex>-<span cha 16 hex>-<flags>`, hex chữ thường; bản rút gọn bị bỏ qua.
- Context nằm trong `ThreadLocal`: mất khi nhảy thread, qua broker hay outbox nếu không ai mang theo.
- Spring Boot 4 có `spring-boot-starter-opentelemetry`, mặc định giữ 10% trace; Java agent phủ nhiều thư viện hơn. Chỉ chọn một.
- Head sampling rẻ nhưng bỏ sót lỗi; tail sampling giữ lỗi nhưng Collector có trạng thái, định tuyến theo trace id.

**Đọc tiếp nếu:** bạn có từ ba service trở lên gọi nhau, hoặc sắp duyệt cấu hình tracing, sampling do AI viết.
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
| Nhược | Không biết trace nào lỗi | Có trạng thái, định tuyến theo trace id |

### Ghi nhớ
- Trace id nối metric, trace và log qua MDC.
- Dùng `parentbased_*` ở mọi service, chỉ đặt tỷ lệ ở điểm vào.
- Trả `traceId` trong response lỗi để tra thẳng trace.
- Chỉ chọn một: agent, starter hoặc Micrometer Tracing.
### Điểm phỏng vấn
- `traceparent` gồm gì? → Version, trace id, span id cha, flags.
- Head khác tail sampling? → Head rẻ nhưng bỏ sót lỗi, tail giữ lỗi nhưng có trạng thái.
- Vì sao trace đứt qua thread pool? → Context ở ThreadLocal, phải bọc executor.
### Lỗi thường gặp
- Span name `GET /bookings/123`: cardinality bùng nổ, dùng route template.
- Tự ghép `traceparent` dạng `<trace>-<span>`: bên nhận bỏ qua.
- Mỗi service một tỷ lệ sampling riêng: trace bị khuyết đoạn.
::::

## 1. Vấn đề thật

Khách báo đặt phòng mất 3 giây. Request đi qua gateway → booking-service → payment-service → Kafka → notification-service; năm service ghi năm luồng log riêng, không dòng nào cho biết thuộc request nào. Ví dụ trong bài lấy từ một dự án homestay (Spring Boot + OpenTelemetry Java agent + SigNoz).

## 2. Vì sao request khó lần theo

**Ý chính:** mỗi service chỉ thấy đoạn của mình; cần một id đi theo request qua mọi ranh giới, và mỗi bước ghi lại cha của nó.

**Hình dung:** trace như vận đơn của một kiện hàng. Mỗi kho trung chuyển đóng một dấu (span) có giờ vào, giờ ra, và ghi số vận đơn cũ lên dấu mới.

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

Chuẩn header là W3C Trace Context, nên Go, Node.js, .NET hay proxy ở giữa đều đọc cùng một `traceparent`. Trace đứt ở đúng những chỗ context không được mang qua:

| Ranh giới | Context đi bằng | Hay đứt vì |
| --- | --- | --- |
| HTTP, gRPC | header `traceparent` | tự ghép header sai định dạng, client tạo bằng `new` không có instrumentation |
| Thread khác trong process | `ThreadLocal` được bọc lại | `@Async`, executor tự tạo không bọc |
| Kafka, RabbitMQ | header của message | outbox relay tự viết, consumer xử lý theo lô |

::::deep[Ba tín hiệu: metric, log và trace]
Metric báo có vấn đề, trace chỉ ra request nào chậm ở đâu, log của đúng span đó cho chi tiết; trace id nối ba thứ.

| Tín hiệu | Ví dụ |
| --- | --- |
| Metric | p99 latency, số request lỗi/giây |
| Log | "payment declined, code=51" |
| Trace | cây span của một request |

Khi có sự cố production, thứ tự thường là: cái gì vừa thay đổi → metric → log → trace ([xử lý sự cố và postmortem](/posts/xu-ly-su-co-va-postmortem)).

OpenTelemetry (OTel) gom ba loại tín hiệu (telemetry, dữ liệu hệ thống tự báo về mình) dưới một chuẩn chung.
::::

::::deep[Trace và span: thành phần, waterfall, cardinality]
Các span cùng trace id, mỗi span biết cha của nó, ghép thành cây và vẽ ra thành biểu đồ waterfall.

| Thành phần của span | Ý nghĩa |
| --- | --- |
| `span_id` (8 byte), `parent_span_id` | Định danh và cha; span gốc không có cha |
| **attributes** | Key-value: `http.request.method`, `http.route`, `db.system` |
| **events**, **links** | Mốc trong span (exception); span ở trace khác |
| **status** | `Unset`, `Ok` hoặc `Error` |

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

Đọc một dòng là biết: 610 trên 790 ms là ở payment, gần hết là chờ cổng thanh toán bên ngoài.

:::pitfall[Span name phải ít giá trị khác nhau: dùng route template, không dùng URL thật]{level=mid}
`GET /bookings/123`, `GET /bookings/124` tạo hàng triệu tên (cardinality cao): không gom được p99 theo endpoint, chỉ mục phình. Dùng `GET /bookings/{id}`; id đưa vào attribute.
:::

- Span còn có tên, thời điểm bắt đầu và kết thúc. Events là các mốc có thời gian bên trong span; links là tham chiếu tới span ở trace khác có quan hệ nhân quả.
- **span kind**: `Server` (nhận request đồng bộ), `Client` (gọi ra đồng bộ), `Producer` (gửi việc đi để xử lý sau), `Consumer` (xử lý việc từ producer), `Internal` (việc trong process, mặc định).
- Links hay gặp với batch consumer: một span xử lý message từ nhiều trace.
- Sơ đồ: agent ở Service 1 tạo span gốc, gửi context sang Service 2 qua header; cả hai export span về Collector, Collector ghi vào kho, giao diện truy vấn.
- Latency nằm ở bên thứ ba: nên log gì cho mỗi lời gọi ra và webhook, gửi `traceparent` cho đối tác, cảnh báo khi p99 gần timeout của họ: [Tích hợp bên thứ ba](/posts/tich-hop-api-ben-thu-ba).
- Cardinality cao còn làm tăng chi phí lưu trữ. Instrumentation Spring MVC tự lấy `http.route` từ mapping. Metric label cũng vậy: không đưa user id, order id, URL đầy đủ vào label.
::::

::::deep[Header `traceparent` và chuẩn W3C]
Bên gọi gửi context qua header W3C `traceparent` gồm bốn trường `version-traceid-parentid-flags`; sai định dạng là bị bỏ qua lặng lẽ, trace đứt làm hai.

```text
traceparent: 00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01
             │  │                                │                └ trace-flags (01 = sampled)
             │  │                                └ parent-id: 16 hex (8 byte), span id của bên gọi
             │  └ trace-id: 32 hex (16 byte)
             └ version: 00
```

| Quy tắc | Hệ quả |
| --- | --- |
| `trace-id` hoặc `parent-id` toàn số 0 | Không hợp lệ: bên nhận bắt đầu trace mới |
| Bit thấp nhất của `trace-flags` = **sampled** | Sampler `parentbased` theo quyết định của bên gọi |

:::pitfall[`traceparent` chỉ gồm trace id và span id là sai định dạng và sẽ bị bỏ qua]{level=mid}
Tự gửi `traceparent: <trace>-<span>` hoặc hex viết hoa thì bên nhận tạo trace mới, không báo lỗi. Dùng propagator của OTel thay vì tự ghép chuỗi.
:::

- Context propagation là chuyển trace id và span id hiện tại sang bên kia ranh giới (service, thread, message). Chuẩn chung là **W3C Trace Context**: header `traceparent` và `tracestate`.
- Hay gặp cách ghi `traceparent: <trace_id>-<span_id>` trong sơ đồ đơn giản hoá; đó là bản rút gọn. Header đúng, ví dụ `00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01`, toàn chữ thường.
- `tracestate` mang dữ liệu riêng của vendor, dạng `key=value` cách nhau dấu phẩy, tối đa 32 cặp.
- OTel còn có header `baggage` mang cặp key-value của ứng dụng (ví dụ `tenant=acme`) qua mọi service.
- Chuyển id request qua proxy: [Reverse proxy với Nginx](/posts/reverse-proxy-nginx-routing).
::::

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

::::deep[Context bị mất ở đâu và baggage]
Trong process, context nằm trong `ThreadLocal` (OTel `Context.current()`); nó mất khi công việc nhảy thread hoặc ra khỏi process.

| Chỗ mất | Cách mang theo |
| --- | --- |
| `ExecutorService`, `CompletableFuture.supplyAsync`, `@Async` | `Context.current().wrap(runnable)`, `Context.taskWrapping(executor)` |
| Message broker | Header message (agent làm sẵn cho Kafka, RabbitMQ, JMS) |
| Job đọc outbox | Lưu `traceparent` vào outbox, dùng **span link** |

:::pitfall[`baggage` được gửi tới mọi service phía sau, kể cả bên thứ ba]{level=senior}
Propagator thêm baggage vào mọi request đi ra, kể cả tới đối tác, cổng thanh toán. Không để email, số điện thoại, token; chỉ giá trị ngắn như tenant id.
:::

- Java agent tự bọc các executor phổ biến; chỉ code tự viết mới cần bọc tay.
- Bọc executor bằng `TaskDecorator` để mang cả MDC và `SecurityContext`: [bài CompletableFuture](/posts/completablefuture-va-lap-trinh-bat-dong-bo).
- Với Kafka, span consumer có cha là span producer, nên một trace kéo dài qua cả phần bất đồng bộ.
- Job định kỳ không có request đến nên mỗi lần chạy là trace mới.
- Baggage là header HTTP bình thường; dữ liệu cá nhân trong đó là lộ dữ liệu và làm mọi request nặng thêm. Giá trị hợp lệ: tenant id, tên thí nghiệm A/B. Cân nhắc lọc header `baggage` và `traceparent` ở chỗ gọi ra ngoài hệ thống.
::::

## 3. Mô hình tư duy

**Ý chính:** chỉ có hai quyết định: instrument bằng gì và giữ bao nhiêu trace. Sampling quyết định ở điểm vào, service khác làm theo.

| Lựa chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `spring-boot-starter-opentelemetry` (Spring Boot 4) | app Spring Boot 4, muốn cấu hình trong `application.yml` | cần span cho thư viện không hỗ trợ Micrometer Observation |
| Java agent của OTel | cần phủ nhiều thư viện, không muốn sửa code | native image, cần khởi động nhanh, đã có agent APM khác |
| Starter của OTel (`opentelemetry-spring-boot-starter`) | không dùng được agent nhưng muốn semantic conventions của OTel | đã chọn một trong hai cách trên |
| Head sampling `parentbased` | luôn bật, tỷ lệ chỉ đặt ở gateway | phải giữ chắc mọi trace lỗi |
| Tail sampling ở Collector | giữ mọi trace lỗi, chậm, luồng thanh toán | dưới vài trăm request/giây: giữ 100%, hạn lưu ngắn rẻ hơn |

Ba quy tắc:

- **Một** cách instrument mỗi service. Agent chạy chung với starter là span trùng, hai trace id cho một request.
- Span name là route template (`GET /bookings/{id}`), id để trong attribute.
- Ghi hết tốn khoảng 3,5 TB/ngày ở 2.000 request/giây: tính số trước khi chọn tỷ lệ.

::::deep[Sampling: số liệu, head và tail]
Ghi hết thì đắt hơn cả hệ thống chính; head sampling quyết định ở đầu trace, tail sampling quyết định ở Collector sau khi thấy cả trace.

2.000 request/giây × 20 span × 1 KB/span (sau nén) = 40.000 span/giây, 40 MB/giây, khoảng **3,5 TB mỗi ngày**.

| | Head sampling | Tail sampling |
| --- | --- | --- |
| Quyết định ở đâu, khi nào | service đầu tiên, khi trace bắt đầu, theo trace id | Collector, sau khi thấy (gần) đủ trace |
| Ví dụ | `traceidratio` 0.1 giữ 10% | giữ mọi trace lỗi, mọi trace > 2 giây, mọi trace payment, 5% còn lại |
| Ưu | rẻ, không trạng thái, trace đầy đủ | giữ đúng trace đáng xem |
| Nhược | 90% trace lỗi cũng bị bỏ | có trạng thái, **mọi span của một trace phải tới cùng một Collector** |

:::tradeoff[Head sampling hay tail sampling]{level=senior}
Thường kết hợp: head sampling mức cao (ví dụ 50%) để bảo vệ pipeline, rồi tail sampling để chọn lọc. Dưới vài trăm request/giây thì giữ 100% với thời hạn lưu ngắn còn rẻ hơn công vận hành tail sampling.
:::

:::pitfall[Mỗi service tự đặt tỷ lệ sampling riêng làm trace bị khuyết đoạn]{level=senior}
Mỗi service quyết định độc lập thì trace mất span con. Dùng `parentbased_*` ở mọi service, chỉ đặt tỷ lệ ở điểm vào (gateway).
:::

- Phần lớn trace giống nhau (nhanh, thành công).
- Head: cờ sampled đi theo `traceparent` nên các service dùng `parentbased_*` theo quyết định gốc, trace không khuyết. Tail: Collector giữ span trong bộ nhớ chờ (`decision_wait`), mọi span của một trace phải tới cùng một instance Collector.
- **Head** (`parentbased_traceidratio` trong SDK): gần như không tốn gì. Quyết định trước khi biết kết quả: tỷ lệ 10% là mất 90% trace lỗi, lỗi hiếm có thể không bao giờ được ghi.
- **Tail** (processor `tail_sampling` ở Collector): mọi span vẫn phải gửi tới Collector (mạng và CPU ở service), Collector cần bộ nhớ cho `num_traces` × số span mỗi trace trong `decision_wait`, và cần hai tầng Collector với `loadbalancing` exporter định tuyến theo trace id.
- Ví dụ khuyết đoạn: service A dùng `traceidratio` 10%, service B dùng `traceidratio` 50%, không có `parentbased`; trace A giữ có thể bị B bỏ và ngược lại. Quyết định của gốc nằm trong cờ sampled của `traceparent`.
::::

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

## 4. Trong Spring Boot

**Ý chính:** Spring Boot 4 thêm một dependency là có trace và metric qua OTLP; việc của bạn là đặt endpoint, tỷ lệ sampling và mang context qua thread.

```yaml
# build: org.springframework.boot:spring-boot-starter-opentelemetry
spring:
  application:
    name: booking-service            # thành service.name
management:
  tracing:
    sampling:
      probability: 0.1               # mặc định 10%, chỉ áp cho span gốc
  opentelemetry:
    resource-attributes:
      deployment.environment: prod
    tracing:
      export:
        otlp:
          endpoint: http://otel-collector:4318/v1/traces
  otlp:
    metrics:
      export:
        url: http://otel-collector:4318/v1/metrics
```

- Log trên Logback có sẵn `[traceId-spanId]`; muốn gửi log qua OTLP thì thêm appender của OTel.
- `@Async`: bật `spring.task.execution.propagate-context=true`. HTTP client tạo từ `RestClient.Builder` được inject, không `new`.
- Dùng Java agent thì bỏ starter, cấu hình bằng biến `OTEL_*` (trong fold dưới).

Ngôn ngữ khác: Go dùng SDK `go.opentelemetry.io/otel` và `otelhttp`; Node.js có `@opentelemetry/auto-instrumentations-node`; .NET có `OpenTelemetry.Extensions.Hosting`. Cùng OTLP, cùng Collector.

::::deep[Spring Boot 4: starter cấu hình những gì]
- Artifact `org.springframework.boot:spring-boot-starter-opentelemetry` có từ Spring Boot 4.0 (mục "OpenTelemetry" trên start.spring.io). Nó kéo `micrometer-tracing-bridge-otel` (Observation của Micrometer thành span OTel) và `micrometer-registry-otlp` (metric gửi qua OTLP).
- Trace: Spring Boot tạo `OtlpHttpSpanExporter`, hoặc `OtlpGrpcSpanExporter` khi `management.opentelemetry.tracing.export.otlp.transport=grpc`; mặc định `http`.
- Sampling: `management.tracing.sampling.probability` mặc định 10%. Sampler `management.opentelemetry.tracing.sampler` mặc định `parent-based-trace-id-ratio`: tỷ lệ chỉ áp cho span gốc, span con theo cờ sampled. Java agent thì ngược lại, mặc định ghi 100%.
- Batch: `management.opentelemetry.tracing.export.max-queue-size` 2048, `max-batch-size` 512, `schedule-delay` 5s, đúng các mặc định của `BatchSpanProcessor`.
- Metric: `management.otlp.metrics.export.url`, mặc định `http://localhost:4318/v1/metrics`. Spring Boot không cấu hình metric API của OTel; metric đi qua Micrometer.
- Log: SDK được cấu hình gửi log qua `management.opentelemetry.logging.export.otlp.endpoint`, nhưng Spring Boot không gắn appender vào Logback hay Log4j2. Thêm `io.opentelemetry.instrumentation:opentelemetry-logback-appender-1.0` (bản `-alpha`) và gọi `OpenTelemetryAppender.install(openTelemetry)`.
- Spring Boot 4.2: `management.opentelemetry.otlp.endpoint` đặt chung một endpoint cho trace, metric và log.
- Biến `OTEL_*`: chỉ một phần được ánh xạ sang property (tắt bằng `management.opentelemetry.map-environment-variables=false`). `OTEL_SERVICE_NAME`, `OTEL_RESOURCE_ATTRIBUTES` được gộp vào resource; `management.opentelemetry.resource-attributes` thắng khi trùng. Muốn đủ mọi biến thì tự khai báo bean `OpenTelemetry` bằng `AutoConfiguredOpenTelemetrySdk`, đổi lại mất auto-configuration của Spring.
- Log correlation: Spring Boot in correlation id từ MDC `traceId`, `spanId`; đổi định dạng bằng `logging.pattern.correlation`. Java agent dùng key khác: `trace_id`, `span_id`.
- Context qua thread: `@Async` với executor do Spring Boot tạo thì bật `spring.task.execution.propagate-context`; executor tự tạo thì đăng ký bean `ContextPropagatingTaskDecorator`. Reactor: `spring.reactor.context-propagation=auto`.
- Spring Boot 3.x không có starter này: thêm Actuator, `micrometer-tracing-bridge-otel` và `opentelemetry-exporter-otlp`, endpoint là `management.otlp.tracing.endpoint`. Spring Boot 4 đổi thành `management.opentelemetry.tracing.export.otlp.endpoint`.
- Agent và starter của OTel dùng semantic conventions của OTel; đường của Spring dùng tên của Micrometer. Đổi đường là phải sửa dashboard, cảnh báo.
- OTel đã bỏ hỗ trợ Zipkin exporter; auto-configuration OTel + Zipkin bị gỡ ở Spring Boot 4.2. Brave + Zipkin dùng `spring-boot-starter-zipkin`.
::::

::::deep[Kiến trúc OpenTelemetry: API, SDK, agent, Collector]
Code chỉ phụ thuộc OTel API; SDK hoặc Java agent tạo span, gửi qua OTLP tới Collector để batch, lọc, sampling rồi chuyển tới kho.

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

| Thành phần | Vai trò |
| --- | --- |
| API | Tạo span, đọc context; thư viện chỉ phụ thuộc API |
| SDK | Sampler, `BatchSpanProcessor`, exporter |
| Java agent | Chèn bytecode lúc load class (zero-code) |
| Collector | receivers → processors → exporters |

- OTLP: gRPC (cổng 4317) hoặc HTTP/protobuf (cổng 4318). Backend: SigNoz (ClickHouse), Jaeger, Grafana Tempo, hoặc dịch vụ trả phí.
- Agent instrument hàng trăm thư viện: Spring MVC/WebFlux, JDBC, Hibernate, Kafka, RestTemplate/WebClient, gRPC, Redis client.
- Collector là process riêng. Receivers: OTLP, Jaeger, Prometheus. Processors: memory limiter, batch, sampling, xoá attribute nhạy cảm. Exporters gửi tới một hay nhiều backend.
- ClickHouse là column store, hợp với span nhiều cột, ghi nhiều, đọc theo khoảng thời gian.
::::

::::deep[Gắn Java agent và mặc định của agent]
Tải `opentelemetry-javaagent.jar`, cấu hình qua biến môi trường. Protocol và cổng phải khớp; sampler mặc định ghi 100% trace, quá đắt cho production tải lớn.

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

- Từ bản 2.0, agent mặc định gửi OTLP qua **`http/protobuf`** (4318); trước đó là `grpc` (4317). Cấu hình đặt `grpc` và `:4317`: vẫn đúng, miễn protocol và cổng khớp nhau.
- Exporter mặc định của traces, metrics, logs đều là `otlp`; propagator mặc định là `tracecontext,baggage`.
- Sampler mặc định `parentbased_always_on` ghi 100% trace: hợp khi dev, quá đắt cho production tải lớn (mục 5).
- Collector không bắt buộc, SDK gửi thẳng tới backend được. Nhưng tài liệu OTel khuyên chạy Collector cạnh service: service đẩy dữ liệu đi nhanh, retry, batch, lọc dữ liệu nhạy cảm do Collector lo.
::::

::::deep[Ba cách instrument: agent, starter của OTel, Spring Boot]
:::tradeoff[Java agent, starter của OTel hay starter của Spring Boot]{level=senior}
Agent phủ nhiều thư viện nhất mà không sửa code; starter của OTel hợp GraalVM native image. Spring Boot 4 có `spring-boot-starter-opentelemetry` (Micrometer Tracing + OTLP) do đội Spring hỗ trợ; Spring Boot 3 là Micrometer Tracing qua Actuator. Chọn một. Bật cùng lúc agent và starter (hoặc agent và Micrometer bridge) dễ tạo span trùng, hai trace id cho một request.
:::

| Cách | Ưu | Nhược |
| --- | --- | --- |
| Java agent | Không sửa code, phủ nhiều thư viện nhất | Khởi động chậm vài giây, khó debug, không chạy GraalVM native image |
| OTel Spring Boot starter | Cấu hình bằng `application.yml`, hợp native image | Phủ ít thư viện, version gắn với app, kéo theo dependency `-alpha` |
| `spring-boot-starter-opentelemetry` (Spring Boot 4) | Đội Spring hỗ trợ, có exemplar sẵn, không cần agent | Chỉ có span ở thư viện hỗ trợ Observation; log cần thêm appender |
| Micrometer Tracing (Spring Boot 3) | Mặc định Spring Boot 3, có exemplar sẵn | Phụ thuộc thư viện hỗ trợ Observation |

- **Java agent** (zero-code): đổi version độc lập với app; khởi động chậm thêm đáng kể với serverless; bytecode instrumentation khó debug. Tài liệu OTel coi agent là lựa chọn mặc định cho Spring Boot.
- **OpenTelemetry Spring Boot starter**: dependency trong build, `io.opentelemetry.instrumentation:opentelemetry-spring-boot-starter` quản lý version bằng BOM `opentelemetry-instrumentation-bom`. OTel khuyên dùng khi agent không chạy được: native image, agent khởi động quá chậm, xung đột với agent APM khác, muốn cấu hình trong `application.yml`. Trang hướng dẫn của OTel liệt kê Spring Boot 2.6+ và 3.1+, chưa nhắc Spring Boot 4; app Spring Boot 4 thì starter của Spring là lựa chọn mặc định.
- **Micrometer Tracing**: qua Actuator (Spring Boot 3) hoặc `spring-boot-starter-opentelemetry` (Spring Boot 4), bridge sang OTel hoặc Brave; đồng bộ với Micrometer metrics và Observation API của Spring.
::::

::::deep[Span tự tạo: @WithSpan, OTel API và Micrometer]
Bước nghiệp vụ quan trọng thì tự thêm span bằng `@WithSpan` hoặc OTel API. Nhớ `span.end()` trong `finally`, quên là span không bao giờ được export.

Agent đã tạo span cho HTTP và DB.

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

Với `spring-boot-starter-opentelemetry` không có agent, `@WithSpan` không tự chạy; dùng `@Observed` của Micrometer (cần bean `ObservedAspect`) hoặc inject `Tracer` của OTel như cách 2.
::::

::::deep[Nối log với trace: MDC, log JSON, flush khi tắt]
Java agent tự đưa `trace_id`, `span_id`, `trace_flags` vào MDC của Logback/Log4j; in chúng ra là từ span tìm được đúng dòng log.

```xml
<!-- logback-spring.xml -->
<pattern>%d{ISO8601} %-5level [%X{trace_id},%X{span_id}] %logger{36} - %msg%n</pattern>
```

| Chỗ dùng trace id | Cách |
| --- | --- |
| Log JSON | Spring Boot 3.4: `logging.structured.format.console=ecs` hoặc `logstash` |
| Response lỗi | Trả `traceId` trong ProblemDetail ([Xử lý lỗi trong Spring Boot](/posts/xu-ly-loi-spring-boot)) |
| Exemplar | Histogram latency đính kèm trace id; bấm điểm cao p99 là mở trace |

:::til[Span được export theo lô, và có thể bị bỏ khi hàng đợi đầy]{level=senior}
`BatchSpanProcessor`: hàng đợi mặc định 2.048 span, gửi lô 512 span hoặc mỗi 5 giây. Collector chậm thì span mới bị **bỏ âm thầm**; khi tắt app phải flush.
:::

- MDC (Mapped Diagnostic Context) là túi key-value gắn với thread, logger in kèm vào mỗi dòng.
- Log JSON gửi qua OTLP hay agent thu log để từ span trên giao diện bấm ra đúng log. Người dùng hay đội hỗ trợ gửi lại `traceId`, kỹ sư tra thẳng trace.
- Chọn field log JSON, truyền MDC qua thread pool, pipeline về Elasticsearch hay Loki: [logging tập trung với ELK và structured log](/posts/logging-tap-trung-elk-va-structured-log).
- Span bị bỏ để không làm chậm ứng dụng; theo dõi metric span bị drop của SDK. Agent flush qua shutdown hook; tự cấu hình SDK thì gọi `close()`, nếu không các span cuối, thường chính là span của request đang lỗi lúc tắt, sẽ mất.
- Đường của Spring Boot đặt key MDC là `traceId`, `spanId`; pattern trên đổi thành `%X{traceId}`, `%X{spanId}`.
::::

::::deep[Vận hành: đồng hồ lệch, dữ liệu nhạy cảm, chi phí, thời gian lưu]
| Vấn đề | Cách xử lý |
| --- | --- |
| Đồng hồ lệch (clock skew) | NTP/chrony; tin thời lượng span |
| Dữ liệu nhạy cảm | Processor `attributes`/`redaction` ở Collector |
| Chi phí ở service | Đo; `OTEL_INSTRUMENTATION_<NAME>_ENABLED=false` |
| Thời gian lưu | TTL cho bảng ClickHouse |

- Khi đọc waterfall, tin thời lượng từng span hơn vị trí tương đối giữa các máy.
- Lệch vài mili giây làm span con trông như bắt đầu trước span cha.
- Instrumentation có thể ghi câu SQL (tham số được làm sạch mặc định), URL có token trong query string, header; lọc trước khi dữ liệu rời hạ tầng.
- Agent thêm vài phần trăm CPU và vài chục MB heap. Tắt instrumentation khi một thư viện tạo quá nhiều span vụn. Đo đúng (cùng mức tải, so p99, không so trung bình): [Performance test](/posts/performance-test-load-stress-soak).
- Trace có giá trị vài ngày tới vài tuần, không giữ mãi.
::::

## 5. Làm việc với AI

**Ý chính:** AI viết cấu hình tracing chạy được ngay trên máy dev; lỗi chỉ lộ ra ở production: trace đứt, span trùng, hoá đơn lưu trữ.

**Giao cho AI:** viết cấu hình Collector, sinh traffic thử (một request lỗi, một chậm, một thành công), tóm tắt một waterfall dài thành "chậm ở đâu, chờ ai".

**Tự kiểm trong code AI viết:**

- [ ] Mỗi service chỉ một cách instrument: không vừa `-javaagent` vừa `spring-boot-starter-opentelemetry` hay starter của OTel.
- [ ] Không tự ghép `traceparent`; HTTP client tạo từ builder có instrumentation.
- [ ] Span name là route template, không chứa id.
- [ ] Sampler `parentbased` ở mọi service, tỷ lệ chỉ đặt ở điểm vào; biết mặc định đang là 10% (Spring) hay 100% (agent).
- [ ] Executor tự tạo, `@Async`, outbox relay đều mang context.
- [ ] Baggage, attribute không chứa email, token; Collector có processor `redaction`.
- [ ] Protocol khớp cổng (4317 gRPC, 4318 HTTP); cấu hình Collector qua `otelcol-contrib validate` và log khởi động có đúng processor.

**Prompt mẫu:**

```text
booking-service chạy Spring Boot 4, 3.000 request/giây lúc cao điểm, gửi trace qua Collector.
1. Liệt kê mọi chỗ tạo span: dependency nào, có -javaagent không. Báo nếu có hai cách cùng chạy.
2. Liệt kê chỗ context có thể mất: @Async, executor tự tạo, Kafka, outbox.
3. Tính dung lượng trace mỗi ngày với cấu hình sampling hiện tại (nêu rõ giả định span/trace, KB/span).
4. Đề xuất cấu hình tail sampling giữ mọi trace lỗi và trace > 2 giây.
Chưa sửa file nào cho tới khi tôi đồng ý với danh sách trên.
```

## 6. Bài tập thời AI

**Ý chính:** luyện phán đoán: duyệt code AI viết, chọn chính sách, đọc một trace bị đứt.

### Bài 1: Duyệt filter chuyển tiếp `traceparent` do AI viết

Gateway không chạy agent. AI viết filter "giữ nguyên trace qua mọi service": đọc `traceparent` đến, nếu thiếu thì sinh mới, rồi gửi **nguyên header đó** xuống booking-service. Gateway nhận `traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01`.

- (a) Trace id, span id của bên gọi, có được sample không?
- (b) Header đúng phải gửi xuống trông thế nào, filter sai ở đâu?
- (c) Nếu header nhận được là `00-4bf92f3577b34da6a3ce929d0e0e4736-0000000000000000-01` thì sao?

::::deep[Lời giải Bài 1]
(a) Trace id `4bf92f3577b34da6a3ce929d0e0e4736`, parent span id `00f067aa0ba902b7`, flags `01` nên đã được sample.

(b) Gateway tạo span của nó với span id mới, ví dụ `53995c3f42cd8ad8`, và gửi `00-4bf92f3577b34da6a3ce929d0e0e4736-53995c3f42cd8ad8-01`: trace id giữ nguyên, parent-id là span id **của gateway**, không phải `00f067aa0ba902b7`. Filter của AI chuyển nguyên header nên span của booking-service nhận nhầm cha, cây span thiếu tầng gateway. Sửa: dùng propagator của OTel (`W3CTraceContextPropagator`) hoặc chạy agent ở gateway, không tự ghép chuỗi.

(c) parent-id toàn số 0 là không hợp lệ: gateway bỏ qua header, bắt đầu trace mới với trace id mới. Gặp nhiều thì đó là dấu hiệu một client hay proxy phía trước đang tạo header sai.
::::

### Bài 2: Chọn chính sách sampling AI đề xuất

Hệ thống 3.000 request/giây lúc cao điểm, ngân sách lưu khoảng 300 GB trace mỗi ngày, mỗi trace trung bình 15 span, 1 KB/span. Yêu cầu: không mất trace lỗi, xem được request chậm, luồng thanh toán phải đủ. AI đưa hai phương án: (A) giữ mặc định `management.tracing.sampling.probability: 0.1` ở mọi service; (B) tail sampling ở Collector. Chọn, tính số, nêu cách triển khai.

::::deep[Lời giải Bài 2]
Phương án A giữ khoảng 10% nhưng chọn ngẫu nhiên: mất 90% trace lỗi. Chọn B.

Giữ hết cần 3.000 × 15 × 1 KB = 45 MB/s, khoảng 3,9 TB/ngày lúc cao điểm, gấp hơn 10 lần ngân sách.

Dùng tail sampling ở Collector như cấu hình mục 3: giữ 100% trace có lỗi, 100% trace trên 2 giây, 100% trace có `payment-service`, 5% phần còn lại. Nếu lỗi và chậm chiếm khoảng 2%, thanh toán khoảng 3%, tổng giữ khoảng 5% + 0,95 × 5% ≈ 10%, tức khoảng 380 GB/ngày nếu cả ngày đều ở mức cao điểm. Trung bình cả ngày thấp hơn nên vừa ngân sách.

Triển khai:

- Tầng 1: Collector agent (sidecar hay DaemonSet) với `loadbalancing` exporter theo `traceID`. Tầng 2: nhóm Collector chạy `tail_sampling`.
- SDK để `parentbased_always_on` để mọi span tới Collector. Với Spring Boot 4 nghĩa là đặt `management.tracing.sampling.probability: 1.0`, vì mặc định chỉ 10%.
- Theo dõi metric `otelcol_processor_tail_sampling_*` và bộ nhớ Collector; quá tải thì thêm head sampling 50% ở gateway.
::::

### Bài 3: Đọc một trace bị đứt ở Kafka

Trên SigNoz, trace của `POST /bookings` dừng ở span `send booking-created`; phần notification-service xử lý message xuất hiện thành trace riêng. Sự việc bắt đầu sau khi AI "dọn" code gửi message sang một outbox relay. Liệt kê nguyên nhân có thể và cách kiểm tra.

::::deep[Lời giải Bài 3]
1. notification-service không chạy agent hoặc tắt instrumentation Kafka: xem log khởi động của agent.
2. Message không mang header `traceparent`: xem bằng `kafka-console-consumer --property print.headers=true`. Nguyên nhân hay gặp: producer đi qua lớp tự viết (ví dụ outbox relay đọc DB rồi gửi) nên context của request gốc không còn. Sửa bằng cách lưu `traceparent` vào bảng outbox và đặt lại vào header khi gửi.
3. Consumer xử lý theo lô: một span xử lý message từ nhiều trace, instrumentation dùng span link thay vì quan hệ cha con. Trên giao diện cần mở link để tới trace gốc.
::::

::::deep[Tham khảo]
- [W3C Trace Context](https://www.w3.org/TR/trace-context/)
- [OpenTelemetry: Traces](https://opentelemetry.io/docs/concepts/signals/traces/)
- [OpenTelemetry: Sampling](https://opentelemetry.io/docs/concepts/sampling/)
- [OpenTelemetry: Java agent, getting started](https://opentelemetry.io/docs/zero-code/java/agent/getting-started/) và [cấu hình](https://opentelemetry.io/docs/zero-code/java/agent/configuration/)
- [OpenTelemetry: SDK environment variables](https://opentelemetry.io/docs/languages/sdk-configuration/general/)
- [OpenTelemetry Collector](https://opentelemetry.io/docs/collector/)
- [Spring Boot: Tracing](https://docs.spring.io/spring-boot/reference/actuator/tracing.html) và [Observability, OpenTelemetry](https://docs.spring.io/spring-boot/reference/actuator/observability.html)
- [Spring blog: OpenTelemetry with Spring Boot (11/2025)](https://spring.io/blog/2025/11/18/opentelemetry-with-spring-boot/)
- [OpenTelemetry: Spring Boot starter](https://opentelemetry.io/docs/zero-code/java/spring-boot-starter/)
- Đổi tên endpoint: [bảng property Spring Boot 3.5](https://docs.spring.io/spring-boot/3.5/appendix/application-properties/index.html) (`management.otlp.tracing.endpoint`) và [Spring Boot 4](https://docs.spring.io/spring-boot/appendix/application-properties/index.html) (`management.opentelemetry.tracing.export.otlp.endpoint`)
- `service.name` lấy từ `spring.application.name`: [`OpenTelemetryResourceAttributes`](https://docs.spring.io/spring-boot/api/java/org/springframework/boot/opentelemetry/autoconfigure/OpenTelemetryResourceAttributes.html)
::::

## Ghi nhớ

- [ ] `traceparent` có bốn trường; bản rút gọn `<trace>-<span>` làm trace đứt.
- [ ] Context hay mất ở thread pool, broker, outbox/job: phải mang theo.
- [ ] Head sampling rẻ nhưng bỏ sót lỗi; tail cần định tuyến theo trace id.
- [ ] Dùng `parentbased_*` ở mọi service, chỉ đặt tỷ lệ ở điểm vào.
- [ ] Span name là route template; baggage không chứa dữ liệu cá nhân.
- [ ] Từ báo lỗi tới nguyên nhân: `traceId` trong response → trace → log qua MDC.
- [ ] Biết Spring Boot 4 mặc định giữ 10% trace, Java agent giữ 100%; mỗi service chỉ một cách instrument.
- [ ] Duyệt cấu hình tracing AI viết theo checklist ở mục 5: trace đứt, span trùng, dung lượng.

Đọc thêm cho thời AI: [Observability cho LLM call](/posts/observability-cho-llm-call), trace, token và chi phí của từng lần gọi LLM theo chuẩn OpenTelemetry GenAI.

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
