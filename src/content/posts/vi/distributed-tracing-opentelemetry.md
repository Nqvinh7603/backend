---
title: "Distributed tracing với OpenTelemetry: trace, span, traceparent và sampling"
description: "Một request đi qua gateway, booking, payment và Kafka thì debug thế nào: trace và span, header W3C traceparent, chọn giữa spring-boot-starter-opentelemetry của Spring Boot 4, Java agent và starter của OTel, OTLP và Collector, head và tail sampling có cấu hình Collector đã chạy thử, nối log với trace, duyệt cấu hình tracing do AI viết."
date: 2026-11-18
area: devops-tooling
level: senior
access: pro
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

- **Trace** là hành trình một request (`trace_id` 16 byte); **span** là một đoạn việc (`span_id` 8 byte, có cha).
- `traceparent` đúng: `00-<trace 32 hex>-<span cha 16 hex>-<flags>`, hex chữ thường; bản sai định dạng bị bỏ qua.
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

## 1. Vấn đề

Khách báo đặt phòng mất 3 giây. Request đi qua gateway → booking-service → payment-service → Kafka → notification-service; năm service ghi năm luồng log riêng, không dòng nào cho biết thuộc request nào.

## 2. Ý chính

Mỗi service chỉ thấy đoạn của mình. Cần một id đi theo request qua mọi ranh giới, và mỗi bước ghi lại cha của nó: như vận đơn của một kiện hàng, mỗi kho đóng một dấu có giờ vào, giờ ra, kèm số vận đơn. Chuẩn header là **W3C Trace Context**, nên Go, Node.js, .NET hay proxy đều đọc cùng `traceparent`.

| Ranh giới | Context đi bằng | Hay đứt vì |
| --- | --- | --- |
| HTTP, gRPC | header `traceparent` | tự ghép header, client tạo bằng `new` không có instrumentation |
| Thread khác trong process | `ThreadLocal` được bọc lại | `@Async`, executor tự tạo không bọc |
| Kafka, RabbitMQ | header của message | outbox relay tự viết, consumer xử lý theo lô |

### 2.1 Instrument bằng gì, giữ bao nhiêu?

| Lựa chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `spring-boot-starter-opentelemetry` | app Spring Boot 4, cấu hình trong `application.yml` | cần span cho thư viện không hỗ trợ Micrometer Observation |
| Java agent của OTel | phủ nhiều thư viện, không sửa code | native image, đã có agent APM khác |
| Head sampling `parentbased` | luôn bật, tỷ lệ chỉ đặt ở gateway | phải giữ chắc mọi trace lỗi |
| Tail sampling ở Collector | giữ mọi trace lỗi, chậm, luồng thanh toán | vài trăm request/giây: giữ 100% với hạn lưu ngắn rẻ hơn |

Mỗi service **một** cách instrument: agent chạy chung với starter là span trùng, hai trace id cho một request. Span name là route template (`GET /bookings/{id}`), id để trong attribute.

## 3. Trong Spring Boot

```yaml
# build: org.springframework.boot:spring-boot-starter-opentelemetry
spring:
  application:
    name: booking-service            # thành service.name
  task:
    execution:
      propagate-context: true        # @Async mang theo trace
management:
  tracing:
    sampling:
      probability: 0.1               # mặc định 10%, chỉ áp cho span gốc
  opentelemetry:
    tracing:
      export:
        otlp:
          endpoint: http://otel-collector:4318/v1/traces
```

Log Logback có sẵn `[traceId-spanId]`. HTTP client tạo từ `RestClient.Builder` được inject, không `new`. Ngôn ngữ khác: Go dùng `go.opentelemetry.io/otel` và `otelhttp`; Node.js có `@opentelemetry/auto-instrumentations-node`.

::::deep[Tail sampling và vận hành Collector]
- Tail sampling quyết định **sau** khi đủ mọi span của trace, nên mọi span của một trace phải tới **cùng** một Collector. Hai tầng: Collector agent (sidecar, DaemonSet) với exporter `loadbalancing` theo `traceID`, rồi nhóm Collector chạy `tail_sampling`.
- SDK phải gửi 100% span tới Collector: với Spring Boot 4 đặt `probability: 1.0`, vì mặc định chỉ 10%.
- Chính sách hay dùng: giữ 100% trace lỗi, 100% trace trên 2 giây, 100% trace có `payment-service`, 5% phần còn lại.
- Theo dõi metric `otelcol_processor_tail_sampling_*` và bộ nhớ Collector; quá tải thì thêm head sampling ở gateway.
- Processor `redaction` xoá email, token khỏi attribute trước khi lưu.
::::

## 4. Làm việc với AI

**Giao cho AI:** cấu hình Collector, sinh traffic thử (một request lỗi, một chậm, một thành công), tóm tắt waterfall dài thành "chậm ở đâu, chờ ai".

**Tự kiểm trong code AI viết:**

- [ ] Mỗi service một cách instrument; không vừa `-javaagent` vừa starter.
- [ ] Không tự ghép `traceparent`; HTTP client tạo từ builder có instrumentation.
- [ ] Span name là route template, không chứa id.
- [ ] Sampler `parentbased` ở mọi service; biết mặc định là 10% (Spring) hay 100% (agent).
- [ ] `@Async`, executor tự tạo, outbox relay đều mang context.

## 5. Bài tập

### Bài 1: Duyệt filter chuyển tiếp `traceparent`

Gateway không chạy agent. AI viết filter "giữ nguyên trace qua mọi service": đọc `traceparent` đến, thiếu thì sinh mới, rồi gửi **nguyên header đó** xuống booking-service. Gateway nhận `00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01`. Header gửi xuống phải trông thế nào, filter sai ở đâu?

::::deep[Lời giải Bài 1]
- Trace id `4bf92f3577b34da6a3ce929d0e0e4736`, parent span `00f067aa0ba902b7`, flags `01`: đã được sample.
- Gateway phải tạo span của nó với span id mới, ví dụ `53995c3f42cd8ad8`, và gửi `00-4bf92f3577b34da6a3ce929d0e0e4736-53995c3f42cd8ad8-01`: trace id giữ nguyên, parent-id là span **của gateway**.
- Filter chuyển nguyên header nên booking-service nhận nhầm cha, cây span thiếu tầng gateway. Sửa: dùng `W3CTraceContextPropagator` hoặc chạy agent, không tự ghép chuỗi.
- Parent-id toàn số 0 là không hợp lệ: header bị bỏ qua, trace mới bắt đầu.
::::

### Bài 2: Đọc trace bị đứt ở Kafka

Trên giao diện, trace của `POST /bookings` dừng ở span `send booking-created`; phần notification-service xuất hiện thành trace riêng. Sự việc bắt đầu sau khi AI "dọn" code gửi message sang một outbox relay. Liệt kê nguyên nhân và cách kiểm.

::::deep[Lời giải Bài 2]
- Message không mang `traceparent`: xem bằng `kafka-console-consumer --property print.headers=true`. Outbox relay đọc DB rồi gửi nên context của request gốc không còn. Sửa: lưu `traceparent` vào bảng outbox lúc ghi, đặt lại vào header khi gửi.
- notification-service tắt instrumentation Kafka: xem log khởi động.
- Consumer xử lý theo lô: một span xử lý message từ nhiều trace, instrumentation dùng **span link** thay vì quan hệ cha con; mở link để tới trace gốc.
::::

## Tóm tắt

- Trace là hành trình, span là một đoạn có cha; `traceparent` mang context qua HTTP và message.
- Context mất ở thread khác, broker, outbox nếu không ai mang theo.
- Mỗi service một cách instrument; span name là route template.
- Head sampling rẻ nhưng bỏ sót lỗi; tail sampling cần định tuyến theo trace id.
- Spring Boot 4 mặc định giữ 10%; tail sampling cần SDK gửi 100%.

Đọc thêm: [Observability cho LLM call](/posts/observability-cho-llm-call).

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
