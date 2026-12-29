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
### Trace, span, metric và log
**Trace** ghi lại đường đi của một request. Mỗi đoạn việc là một **span**, biết span cha nên xếp được thành cây.

| Tín hiệu | Trả lời câu hỏi |
| --- | --- |
| Metric | Hệ thống có đang ổn không? |
| Log | Chuyện gì xảy ra ở đoạn code này? |
| Trace | Request đi qua đâu và chậm ở đâu? |

### Header traceparent của W3C
Service gọi gửi trace id qua header `traceparent` gồm bốn trường hex chữ thường. Nếu sai định dạng, bên nhận bỏ qua header và mở trace mới.

```text
00-0af7651916cd43dd8448eb211c80319c
  -b7ad6b7169203331-01
version-trace id (32 hex)
  -span cha (16 hex)-flags (01 = sampled)
```

### Trace context bị mất khi đổi thread hoặc qua queue
Trong một process, trace context nằm ở `ThreadLocal`. Khi việc chuyển sang thread hoặc process khác, code phải truyền context theo.

- Executor tự tạo cần bọc bằng `Context.current().wrap(...)`.
- Với Kafka, context nằm trong header của message.
- Với outbox, lưu `traceparent` vào bảng rồi đặt lại vào header khi gửi.
- Baggage có thể tới bên thứ ba, đừng để dữ liệu cá nhân.

### Kiến trúc OpenTelemetry: SDK, agent và Collector
SDK hoặc Java agent tạo span rồi gửi qua OTLP. **Collector** gom lô, lọc và sampling trước khi lưu.

```mermaid
flowchart TD
  A["App: API + SDK hoặc Java agent"] -->|"OTLP 4317 / 4318"| C["OTel Collector"]
  C --> S["Kho: ClickHouse, Tempo"]
  S --> U["Giao diện: SigNoz, Grafana"]
```

### Head sampling và tail sampling
Với 2.000 request/giây, ghi hết mất khoảng 3,5 TB/ngày nên cần **sampling**. Head quyết định khi trace bắt đầu, tail quyết định khi trace đã xong.

| | Head | Tail |
| --- | --- | --- |
| Nơi quyết định | Service đầu tiên | Collector |
| Ưu điểm | Rẻ, trace đã giữ thì đủ span | Giữ được trace lỗi và chậm |
| Nhược điểm | Chưa biết trace nào sẽ lỗi | Mọi span của trace phải về một Collector |

### Ghi nhớ
- Ghi trace id vào log để tra sang trace.
- Dùng `parentbased_*` ở mọi service, chỉ đặt tỷ lệ ở điểm vào.
- Trả `traceId` trong response lỗi để tìm đúng trace.
- Chỉ chọn starter hoặc Java agent, chạy cả hai sẽ ghi trùng span.
### Điểm phỏng vấn
- `traceparent` gồm những gì? → Version, trace id, span id cha và flags.
- Head khác tail sampling thế nào? → Head rẻ nhưng có thể bỏ sót lỗi, tail giữ được lỗi nhưng khó vận hành.
- Vì sao trace đứt qua thread pool? → Context nằm ở `ThreadLocal`, phải bọc executor.
### Lỗi thường gặp
- Đặt tên span `GET /bookings/123` tạo quá nhiều tên, hãy dùng `GET /bookings/{id}`.
- Tự ghép `traceparent` sai định dạng làm bên nhận bỏ qua header.
- Mỗi service tự đặt tỷ lệ sampling làm trace thiếu span.
::::

Khách nhắn là đặt phòng mất 3 giây. Request đó đi qua gateway, booking-service, payment-service, một topic Kafka rồi tới notification-service. Năm service ghi năm luồng log. Mở từng cái ra thì cái nào cũng có hàng nghìn dòng trong phút đó, và không có gì cho biết dòng nào là của người khách này.

## Trace id, span và header traceparent

Service đầu tiên nhận request sẽ sinh ra một mã, gọi là trace id. Từ đó mỗi đoạn việc, như một lần gọi HTTP hay một lần gửi message, được ghi thành một span: bắt đầu lúc nào, kéo dài bao lâu, do span nào gọi ra. Gom mọi span có chung trace id rồi xếp theo cha con thì được bức tranh của đúng request đó, và thấy ngay đoạn nào chiếm phần lớn 3 giây.

Mã này đi từ service này sang service kia trong header `traceparent`:

```text
traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01
```

Bốn phần là phiên bản, trace id, id của span đang gọi, và cờ cho biết trace này có được giữ lại không. Đây là chuẩn của W3C nên service viết bằng Go hay Node.js cũng đọc được. Sai định dạng thì bên nhận bỏ qua header mà không báo lỗi rồi mở trace mới, nên đừng tự ghép chuỗi này bằng tay.

```mermaid
flowchart LR
  G["gateway"] -->|"traceparent"| B["booking"]
  B -->|"traceparent"| P["payment"]
  G & B & P -->|"OTLP"| C["Collector: sampling"]
  C --> S["Kho + giao diện"]
```

## Cấu hình OpenTelemetry trong Spring Boot 4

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

Có dependency và đoạn cấu hình này thì HTTP đi vào và đi ra đều có span, còn log tự có thêm `[traceId-spanId]`. Điều kiện là HTTP client phải tạo từ `RestClient.Builder` do Spring đưa cho. Client bạn tự `new` thì không được gắn header `traceparent`.

Cách khác là chạy app kèm Java agent của OpenTelemetry (`-javaagent`). Nó hỗ trợ nhiều thư viện hơn mà không phải sửa code, đổi lại không dùng được với native image. App Spring Boot 4 thì mình bắt đầu bằng starter, khi nào thiếu span ở một thư viện quan trọng mới tính tới agent. Chỉ chọn một, vì chạy cả hai là mỗi việc bị ghi hai lần.

Đặt tên span theo mẫu đường dẫn, `GET /bookings/{id}`, còn id thật để trong attribute. Tên mà chứa id thì mỗi đơn thành một tên riêng, không gộp lại để so sánh được nữa.

## Trace bị đứt ở @Async, Kafka và bảng outbox

Bên trong một process, mã trace nằm ở `ThreadLocal`, nghĩa là nó gắn với thread đang chạy. Khi việc chuyển sang thread khác, mã không tự đi theo. Dòng `propagate-context: true` lo cho `@Async` chạy trên executor của Spring Boot. Executor bạn tự tạo thì phải tự bọc.

Qua Kafka thì mã đi trong header của message. Spring Kafka làm được việc này nhưng mặc định đang tắt, phải bật cả hai đầu: `spring.kafka.template.observation-enabled` bên gửi và `spring.kafka.listener.observation-enabled` bên nhận.

Khó thấy nhất là bảng outbox. Request ghi message vào bảng rồi trả lời khách, một job khác lát sau mới đọc bảng và gửi đi. Lúc đó request gốc đã xong từ lâu, job chẳng biết gì về trace của nó. Muốn nối lại thì lưu luôn `traceparent` vào bảng cùng với message, lúc gửi thì đặt lại vào header.

## Head sampling và tail sampling

Ở 2.000 request mỗi giây, ghi lại mọi trace tốn khoảng 3,5 TB mỗi ngày. Vì vậy Spring Boot mặc định chỉ giữ 10%. Service đầu tiên quyết định, các service sau làm theo, cách này gọi là head sampling. Nó rẻ, và trace nào đã giữ thì giữ trọn. Nhược điểm là lúc quyết định chưa biết request sẽ chậm hay lỗi, nên request 3 giây ở đầu bài có 90% khả năng không được giữ trace.

Tail sampling thì đợi trace chạy xong mới quyết. Collector giữ mọi trace lỗi, mọi trace quá 2 giây, và chừng 5% phần còn lại. Muốn vậy app phải gửi hết về, tức là đặt `probability: 1.0`, và mọi span của một trace phải về cùng một Collector. Chạy nhiều Collector thì cần thêm một lớp phía trước chia theo trace id, tức là thêm một thành phần phải vận hành.

Hệ thống chỉ vài trăm request mỗi giây thì mình giữ 100% và để hạn lưu ngắn. Lớn hơn mà lỗi nào cũng cần tra thì mới dựng tail sampling. Cách nào cũng nên trả `traceId` trong response lỗi, để khi khách báo bạn có mã mà dán vào ô tìm kiếm.

## Bài tập

### Bài 1: Duyệt filter chuyển tiếp `traceparent`

Gateway không chạy agent. AI viết cho nó một filter "giữ nguyên trace qua mọi service": đọc `traceparent` tới, thiếu thì sinh mới, rồi gửi nguyên header đó xuống booking-service. Gateway nhận được `00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01`. Header gửi xuống phải trông thế nào, và filter sai ở đâu?

::::deep[Lời giải Bài 1]
Gateway phải tạo span của chính nó với một id mới, ví dụ `53995c3f42cd8ad8`, rồi gửi `00-4bf92f3577b34da6a3ce929d0e0e4736-53995c3f42cd8ad8-01`. Trace id và cờ giữ nguyên, phần thứ ba là span của gateway.

Filter chuyển nguyên header nên booking-service nhận nhầm cha. Trace vẫn liền nhưng tầng gateway biến mất, thời gian nằm ở gateway không ai thấy.

Sửa bằng `W3CTraceContextPropagator` hoặc cho gateway chạy agent. Nếu vẫn tự ghép thì nhớ span id toàn số 0 là không hợp lệ, bên nhận sẽ bỏ qua cả header.
::::

### Bài 2: Trace bị đứt giữa Kafka producer và consumer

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
