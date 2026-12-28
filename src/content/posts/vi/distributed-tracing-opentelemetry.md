---
title: "Distributed tracing với OpenTelemetry: trace, span, traceparent và sampling"
description: "Khách báo đặt phòng mất 3 giây, request đi qua năm service và không dòng log nào nối được với dòng nào. Cách một mã trace đi theo request qua HTTP, qua thread, qua Kafka, cấu hình trên Spring Boot 4, và nên giữ lại bao nhiêu trace."
date: 2026-11-18
area: devops-tooling
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [opentelemetry, distributed-tracing, traceparent, sampling, otel-collector]
---

:::summary
Tracing gắn cho mỗi request một mã, và mọi service trên đường đi đều ghi lại đoạn việc của mình dưới mã đó. Trace hay đứt ở những chỗ không ai mang mã theo: thread khác, Kafka, bảng outbox. Spring Boot 4 mặc định chỉ giữ 10% số trace, nên trước khi cần tới một request lỗi cụ thể, hãy quyết định xem bạn muốn giữ những trace nào.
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
| Nhược | Không biết trace nào lỗi | Có trạng thái, routing theo trace id |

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

Khách nhắn là đặt phòng mất 3 giây. Request đó đi qua gateway, booking-service, payment-service, một topic Kafka rồi tới notification-service. Năm service ghi năm luồng log. Mở từng cái ra thì cái nào cũng có hàng nghìn dòng trong phút đó, và không có gì cho biết dòng nào là của người khách này.

## Một mã đi theo request

Service đầu tiên nhận request sẽ sinh ra một mã, gọi là trace id. Từ đó mỗi đoạn việc, như một lần gọi HTTP hay một lần gửi message, được ghi thành một span: bắt đầu lúc nào, kéo dài bao lâu, do span nào gọi ra. Gom mọi span có chung trace id rồi xếp theo cha con thì được bức tranh của đúng request đó, và 3 giây nằm ở đâu là nhìn thấy ngay.

Mã này đi từ service này sang service kia trong header `traceparent`:

```text
traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01
```

Bốn phần là phiên bản, trace id, id của span đang gọi, và cờ cho biết trace này có được giữ lại không. Đây là chuẩn của W3C nên service viết bằng Go hay Node.js cũng đọc được. Sai định dạng thì bên nhận lặng lẽ bỏ qua rồi mở trace mới, nên đừng tự ghép chuỗi này bằng tay.

```mermaid
flowchart LR
  G["gateway"] -->|"traceparent"| B["booking"]
  B -->|"traceparent"| P["payment"]
  G & B & P -->|"OTLP"| C["Collector: sampling"]
  C --> S["Kho + giao diện"]
```

## Bật lên trong Spring Boot 4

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

Có dependency và đoạn cấu hình này thì HTTP đi vào và đi ra đều có span, còn log tự có thêm `[traceId-spanId]`. Điều kiện là HTTP client phải tạo từ `RestClient.Builder` do Spring đưa cho. Client bạn tự `new` thì không ai gắn header giúp.

Cách khác là chạy app kèm Java agent của OpenTelemetry (`-javaagent`). Nó phủ nhiều thư viện hơn mà không phải sửa code, đổi lại không dùng được với native image. App Spring Boot 4 thì mình bắt đầu bằng starter, khi nào thiếu span ở một thư viện quan trọng mới tính tới agent. Chỉ chọn một, vì chạy cả hai là mỗi việc bị ghi hai lần.

Đặt tên span theo mẫu đường dẫn, `GET /bookings/{id}`, còn id thật để trong attribute. Tên mà chứa id thì mỗi đơn thành một tên riêng, không gộp lại để so sánh được nữa.

## Những chỗ trace bị đứt

Bên trong một process, mã trace nằm ở `ThreadLocal`, nghĩa là nó dính vào thread đang chạy. Việc nhảy sang thread khác thì mã ở lại. Dòng `propagate-context: true` lo cho `@Async` chạy trên executor của Spring Boot. Executor bạn tự tạo thì phải tự bọc.

Qua Kafka thì mã đi trong header của message. Spring Kafka làm được việc này nhưng mặc định đang tắt, phải bật cả hai đầu: `spring.kafka.template.observation-enabled` bên gửi và `spring.kafka.listener.observation-enabled` bên nhận.

Khó thấy nhất là bảng outbox. Request ghi message vào bảng rồi trả lời khách, một job khác lát sau mới đọc bảng và gửi đi. Lúc đó request gốc đã xong từ lâu, job chẳng biết gì về trace của nó. Muốn nối lại thì lưu luôn `traceparent` vào bảng cùng với message, lúc gửi thì đặt lại vào header.

## Giữ lại bao nhiêu

Ở 2.000 request mỗi giây, ghi hết là khoảng 3,5 TB mỗi ngày. Vì vậy Spring Boot mặc định chỉ giữ 10%. Service đầu tiên quyết định, các service sau làm theo, cách này gọi là head sampling. Nó rẻ, và trace nào đã giữ thì giữ trọn. Dở ở chỗ lúc quyết định chưa ai biết request sẽ chậm hay lỗi, nên người khách 3 giây ở đầu bài có chín phần mười khả năng không để lại trace nào.

Tail sampling thì đợi trace chạy xong mới quyết. Collector giữ mọi trace lỗi, mọi trace quá 2 giây, và chừng 5% phần còn lại. Muốn vậy app phải gửi hết về, tức là đặt `probability: 1.0`, và mọi span của một trace phải về cùng một Collector. Chạy nhiều Collector thì cần thêm một lớp phía trước chia theo trace id, lại thêm thứ phải trông.

Hệ thống chỉ vài trăm request mỗi giây thì mình giữ 100% và để hạn lưu ngắn. Lớn hơn mà lỗi nào cũng cần tra thì mới dựng tail sampling. Cách nào cũng nên trả `traceId` trong response lỗi, để khi khách báo bạn có mã mà dán vào ô tìm kiếm.

## Bài tập

### Bài 1: Duyệt filter chuyển tiếp `traceparent`

Gateway không chạy agent. AI viết cho nó một filter "giữ nguyên trace qua mọi service": đọc `traceparent` tới, thiếu thì sinh mới, rồi gửi nguyên header đó xuống booking-service. Gateway nhận được `00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01`. Header gửi xuống phải trông thế nào, và filter sai ở đâu?

::::deep[Lời giải Bài 1]
Gateway phải tạo span của chính nó với một id mới, ví dụ `53995c3f42cd8ad8`, rồi gửi `00-4bf92f3577b34da6a3ce929d0e0e4736-53995c3f42cd8ad8-01`. Trace id và cờ giữ nguyên, phần thứ ba là span của gateway.

Filter chuyển nguyên header nên booking-service nhận nhầm cha. Trace vẫn liền nhưng tầng gateway biến mất, thời gian nằm ở gateway không ai thấy.

Sửa bằng `W3CTraceContextPropagator` hoặc cho gateway chạy agent. Nếu vẫn tự ghép thì nhớ span id toàn số 0 là không hợp lệ, bên nhận sẽ bỏ qua cả header.
::::

### Bài 2: Trace dừng lại ở Kafka

Trace của `POST /bookings` dừng ở span `send booking-created`, phần notification-service hiện thành một trace riêng. Chuyện bắt đầu sau khi AI "dọn" code gửi message sang một outbox relay. Có những nguyên nhân nào, và bạn kiểm ra sao?

::::deep[Lời giải Bài 2]
Xem message có header không trước đã: `kafka-console-consumer --property print.headers=true`. Không thấy `traceparent` thì lỗi ở relay, nó đọc bảng rồi gửi mà không mang theo gì. Lưu `traceparent` vào bảng outbox lúc ghi, đặt lại vào header lúc gửi.

Có header mà trace vẫn tách thì xem bên nhận: notification-service đã bật observation cho listener chưa.

Nếu consumer đọc theo lô thì tách ra là bình thường. Một span xử lý message của nhiều request nên không thể có một cha, instrumentation dùng span link để nối. Mở link đó là tới trace gốc.
::::

Trace của một lần gọi LLM có thêm vài thứ riêng, xem [Observability cho LLM call](https://steelreed.com/posts/observability-cho-llm-call/).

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
