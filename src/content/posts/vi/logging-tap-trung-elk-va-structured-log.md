---
title: "Logging cho backend: log level, structured log, MDC và pipeline log tập trung với ELK hoặc Loki"
description: "Log cái gì ở level nào, bật log JSON có sẵn trong Spring Boot 3.4+ (ECS, Logstash, GELF), gắn traceId qua MDC và thread pool, không lộ mật khẩu và token, gửi log qua stdout → Fluent Bit → Elasticsearch/Kibana hay Loki hoặc OTLP, kèm cách ước lượng dung lượng và cách duyệt cấu hình log do AI viết."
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
  A["App: JSON ra stdout"] --> F["Agent trên node"]
  F --> ES[("Elasticsearch")]
  F -.->|rẻ hơn| LO[("Loki")]
  A -.->|OTLP| C["OTel Collector"]
```

- Chọn level bằng câu hỏi "ai cần đọc dòng này và khi nào"; ERROR phải đáng đánh thức người trực.
- Log JSON với field cố định (`traceId`, `orderId`); Spring Boot 3.4+ bật bằng `logging.structured.format.console=ecs`.
- Mỗi lỗi log một lần, ở tầng xử lý nó; MDC là ThreadLocal nên qua thread pool phải tự truyền.
- Không log mật khẩu, token, OTP, số thẻ đầy đủ; che ngay trong ứng dụng.
- App chỉ ghi stdout; agent gom về Elasticsearch/OpenSearch hoặc Loki. DEBUG mỗi request làm cụm log chết trước app.

**Đọc tiếp nếu:** bạn sắp bật log JSON cho service Spring Boot, chọn giữa ELK và Loki, hoặc duyệt cấu hình log do AI viết.
:::

::::sheet
### Log để làm gì
**Metric** trả lời "có vấn đề không", **trace** trả lời "chậm ở chặng nào", **log** trả lời "chuyện gì đã xảy ra với request này". Log đắt nhất, nên chỉ ghi thứ giúp dựng lại sự việc.

- Đếm lỗi, đo latency bằng metric, không đếm dòng log
- Log tốt có ngữ cảnh: id, kết quả, lý do
- `payment failed orderId=98765 code=24` dùng được
- Audit log tách riêng, không được sửa

### Chọn log level
Hỏi "**ai cần đọc dòng này và khi nào**". ERROR phải đánh thức được người trực, nên không dùng cho lỗi người dùng nhập sai.

| Level | Khi nào |
| --- | --- |
| ERROR | hệ thống không làm được việc, cần người |
| WARN | bất thường nhưng đã tự xử lý |
| INFO | sự kiện nghiệp vụ, vòng đời app |
| DEBUG | điều tra, tắt mặc định |

### Structured log và MDC
Log **JSON** với field cố định cho phép lọc `orderId:98765` mà không cần regex. **MDC** gắn `traceId` vào mọi dòng của một request, nhưng là ThreadLocal.

```java
log.atInfo()
   .addKeyValue("orderId", order.id())
   .addKeyValue("provider", r.provider())
   .log("payment succeeded");
// Boot 3.4+: logging.structured.format.console=ecs
```

### Dữ liệu nhạy cảm
Metadata mỗi request (method, path, status, thời gian, traceId) là đủ cho phần lớn nhu cầu. Che dữ liệu nhạy cảm **ngay ở ứng dụng**, không chờ pipeline.

- Không log mật khẩu, token, `Authorization`, `Cookie`
- Không log OTP, số thẻ đầy đủ, CVV
- Không `log.info("{}", user)` với Lombok `@Data`
- Log là dữ liệu cá nhân: có thời hạn lưu

### Pipeline log tập trung
Ứng dụng chỉ ghi **stdout**; agent trên node gom về nơi lưu. Log còn khi pod đã bị xoá.

```mermaid
flowchart TD
  A["Spring Boot: JSON ra stdout"] --> N["File log trên node"]
  N --> F["Agent: Fluent Bit, Filebeat"]
  F --> Q[("Kafka, tuỳ chọn")]
  Q --> ES[("Elasticsearch / OpenSearch")]
  ES --> K["Kibana"]
  F -.->|rẻ hơn| LO[("Loki + Grafana")]
```

### Ghi nhớ
- Mỗi lỗi log một lần, ở tầng xử lý nó.
- Dùng tham số `{}`, không nối chuỗi.
- `MDC.clear()` khi request xong; qua pool dùng `TaskDecorator`.
- Loki chỉ index label nên rẻ; Elasticsearch index toàn văn.
### Điểm phỏng vấn
- Vì sao log ra stdout trong container? → File mất khi pod bị xoá, agent gom stdout.
- Structured log lợi gì? → Lọc, đếm theo field, nối với trace.
- `traceId` mất khi qua `@Async`? → MDC là ThreadLocal, phải tự sao chép.
### Lỗi thường gặp
- Log rồi ném lại ở mọi tầng: một lỗi thành ba stack trace.
- Log DEBUG mỗi request trên production, cụm log chết trước app.
- Dùng key do người dùng gửi làm tên field, vượt giới hạn 1.000 field.
::::

## 1. Vấn đề thật

2 giờ sáng, thanh toán lỗi 5%. Log là chữ tự do rải trên 30 pod, không có `orderId` hay `traceId`; grep từng pod mất 40 phút. Tuần trước có người bật DEBUG: 1,24 TB log mỗi ngày, cụm Elasticsearch đầy đĩa trước cả app.

## 2. Vì sao log khó dùng lúc có sự cố

**Ý chính:** log thường viết cho người đọc từng dòng trên một máy, còn sự cố cần máy lọc theo field trên nhiều máy, và nối được với trace.

Log như hộp đen máy bay: ghi đủ để dựng lại chuyện đã xảy ra, không ghi mọi tiếng động trong cabin. Metric trả lời "có vấn đề không", trace trả lời "chậm ở chặng nào", log trả lời "request này đã gặp chuyện gì". Trace xem bài [distributed tracing với OpenTelemetry](/posts/distributed-tracing-opentelemetry).

```mermaid
flowchart LR
  A[Spring Boot ghi JSON ra stdout] --> N[File log của container trên node]
  N --> F[Agent: Fluent Bit / Filebeat]
  F --> Q[(Kafka, tuỳ chọn)]
  Q --> L[Logstash: parse, làm giàu]
  F --> L
  L --> ES[(Elasticsearch / OpenSearch)]
  ES --> K[Kibana: tìm, dashboard, cảnh báo]
  F -.->|thay thế rẻ hơn| LO[(Loki + Grafana)]
```

Go, Node.js, Python cũng gặp đúng các lỗi này:

| Triệu chứng | Gốc rễ |
| --- | --- |
| `Payment failed`, không biết đơn nào | thiếu ngữ cảnh: id, kết quả, lý do |
| Phải dùng regex để lọc | chữ tự do thay vì JSON có field cố định |
| Một lỗi thành ba stack trace | log rồi ném lại ở mọi tầng |
| Log mất khi pod bị xoá | ghi file trong container thay vì stdout |
| Cụm log quá tải, tốn tiền | DEBUG trên production, field động không kiểm soát |

::::deep[Log tốt trông thế nào, metric và audit log]
Log tốt có **ngữ cảnh**: `Payment failed` vô dụng; `payment failed orderId=98765 provider=vnpay code=24 reason=user_cancelled` dùng được. Đếm lỗi, đo latency bằng metric, không đếm dòng log. Log đắt nhất trong ba tín hiệu, nên chỉ ghi thứ giúp dựng lại sự việc.

- Metric rẻ và đã tổng hợp sẵn; trả lời cả "nặng cỡ nào". Trace trả lời chậm hay lỗi ở chặng nào.
- Ngữ cảnh là id của thực thể, kết quả, lý do.
- Log còn là bằng chứng: audit log (ai làm gì lúc nào) có yêu cầu lưu trữ và không được sửa, nên tách khỏi log ứng dụng.
::::

::::deep[Năm bước của pipeline log tập trung]
Ứng dụng chỉ ghi stdout; nền tảng lo gom, lưu và tìm. App không phụ thuộc hệ thống log, và log còn khi pod đã bị xoá.

| Bước | Làm gì |
| --- | --- |
| 1. **Ghi** | Container ghi stdout/stderr, runtime lưu file trên node (`/var/log/pods/...`), có xoay vòng |
| 2. **Thu thập** | Agent DaemonSet (Fluent Bit, Filebeat, Vector, OTel Collector) gắn metadata Kubernetes, có buffer trên đĩa |
| 3. **Đệm** (tuỳ chọn) | Kafka, khi lưu lượng lớn hoặc nơi lưu hay quá tải |
| 4. **Xử lý** | Logstash hoặc ingest pipeline: parse, đổi tên field, bỏ log rác |
| 5. **Lưu và tìm** | Elasticsearch/OpenSearch, index theo ngày, ILM; Kibana |

- Metadata Kubernetes gồm namespace, pod, label. Buffer trên đĩa để không mất log khi đích tạm chết. Xử lý còn gồm parse dòng không phải JSON. Index theo ngày là data stream; vòng đời ILM: hot vài ngày, warm, rồi xoá; Kibana để tìm, dashboard, cảnh báo.
::::

## 3. Mô hình tư duy

**Ý chính:** mỗi dòng log: ai cần đọc và khi nào; cả hệ thống: cần tìm kiểu gì, trả bao nhiêu.

| Level | Khi nào | Ví dụ |
| --- | --- | --- |
| ERROR | không làm được việc, cần người xem | mất DB sau retry, lỗi `500` |
| WARN | bất thường, đã tự xử lý | retry lần 2 thành công, pool gần cạn |
| INFO | sự kiện nghiệp vụ, vòng đời | thanh toán thành công |
| DEBUG | điều tra, tắt mặc định | tham số gọi ra ngoài |
| TRACE | cực chi tiết, thường trong thư viện | từng byte gửi đi |

Lỗi validation, `404`, sai mật khẩu là hành vi bình thường của client: INFO hoặc không log, không phải ERROR. Dùng tham số `log.info("Order {} paid", orderId)` thay vì nối chuỗi.

| Nơi lưu | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Elasticsearch/OpenSearch | tìm toàn văn, aggregation, phân tích bảo mật | ngân sách đĩa, RAM nhỏ, không ai vận hành cluster |
| Loki + Grafana | log vận hành khối lượng lớn, lọc theo service, level | hay tìm theo nội dung trên khoảng thời gian rộng |
| Cloud (CloudWatch, Cloud Logging) | không muốn tự vận hành | lưu lượng lớn, phí ingest quá cao |
| OTLP thẳng tới Collector | đã chạy OpenTelemetry cho trace, metric | chưa có Collector; stdout vẫn là đường an toàn |

:::pitfall[Log rồi ném lại ở mọi tầng]{level=mid}
Repository, service, controller advice cùng log: một lỗi thành ba stack trace, đếm lỗi sai gấp ba. Hoặc xử lý (và log), hoặc ném tiếp (có thể bọc ngữ cảnh), không làm cả hai.
:::

::::deep[Log exception ở đâu và đổi level lúc chạy]
- Ví dụ đầy đủ theo level. ERROR: không kết nối được DB sau khi retry, outbox kẹt, lỗi không mong đợi. WARN: hoặc sắp có vấn đề; dùng giá trị mặc định vì thiếu config. INFO: đơn hàng tạo, ứng dụng khởi động với profile `prod`. DEBUG: nhánh rẽ trong logic.
- Lỗi phía client đã có metric. Mỗi exception log **một lần** kèm stack trace, ở tầng quyết định xử lý (thường là `@RestControllerAdvice` hoặc vòng lặp consumer). Tầng dưới chỉ bọc thêm ngữ cảnh rồi ném tiếp.
- Dùng tham số thì không tốn công dựng chuỗi khi level bị tắt.
- Log rồi ném lại còn làm người đọc không biết đâu là gốc.
- Đổi level lúc chạy mà không deploy: `POST /actuator/loggers/com.shop.payment` với `{"configuredLevel":"DEBUG"}`, nhớ trả lại sau khi xong; endpoint này và cách bảo vệ nó có ở [Spring Boot Actuator và giám sát production](/posts/spring-boot-actuator-va-giam-sat-production).
::::

::::deep[Elasticsearch/OpenSearch hay Loki: chi tiết]
:::tradeoff[Elasticsearch/OpenSearch hay Loki]{level=senior}
- **Elasticsearch/OpenSearch**: index toàn văn mọi field, tìm nhanh, aggregation mạnh; đắt về đĩa, RAM và vận hành.
- **Loki**: chỉ index **label** (service, namespace, level), nội dung nén trên object storage (S3); rẻ, nhẹ, đi cùng Grafana, nhưng tìm theo nội dung là quét chunk.
- Thực tế: Loki cho log vận hành khối lượng lớn, Elasticsearch khi cần tìm phức tạp hoặc phân tích bảo mật; cloud (CloudWatch, Cloud Logging) khi không muốn tự vận hành.
:::

- Elasticsearch: index thường làm dung lượng gần bằng hoặc lớn hơn log gốc, cần vận hành cluster (shard, mapping, ILM). Field động không kiểm soát gây "mapping explosion".
- Loki: tìm theo nội dung chậm khi khoảng thời gian rộng; label có độ phân tán cao (userId, traceId) phá nó, phải để trong nội dung.
::::

## 4. Trong Spring Boot

**Ý chính:** từ Spring Boot 3.4, log JSON có sẵn, không cần thư viện thêm; Micrometer Tracing đặt `traceId`, `spanId` vào MDC và chúng tự vào mỗi dòng JSON.

```properties
# application-prod.properties (Spring Boot 3.4+ và 4.x)
logging.structured.format.console=ecs        # hoặc logstash, gelf
logging.structured.ecs.service.name=order-service
logging.structured.ecs.service.environment=prod
logging.structured.json.exclude=process.pid  # bỏ field không cần
```

- Field nghiệp vụ: SLF4J 2 `log.atInfo().addKeyValue("orderId", id).log("order paid")` thành field JSON riêng.
- Định dạng có sẵn: `ecs` (Elastic Common Schema), `logstash`, `gelf` (Graylog); cả ba đưa MDC và `addKeyValue` vào JSON.
- `logstash-logback-encoder` giờ là phương án thay thế, cho Boot < 3.4 hoặc khi cần tính năng riêng của nó.
- Gửi log qua OTLP cần thêm appender của OpenTelemetry; Spring Boot không cài sẵn.

Ngôn ngữ khác: Go có `log/slog` với `JSONHandler`; Node.js dùng pino; .NET có JSON console formatter và Serilog; Python dùng structlog.

::::deep[Cấu hình đầy đủ, một dòng log mẫu và tuỳ biến JSON]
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

Một dòng ra stdout (đã xuống dòng cho dễ đọc):

```json
{"@timestamp":"2026-11-19T03:15:42.118Z","log.level":"INFO","process.thread.name":"http-nio-8080-exec-7",
 "log.logger":"com.shop.payment.PaymentService","message":"payment succeeded",
 "orderId":98765,"amount":150000,"provider":"vnpay",
 "traceId":"4bf92f3577b34da6a3ce929d0e0e4736","spanId":"00f067aa0ba902b7",
 "service.name":"order-service","service.environment":"prod","ecs.version":"8.11"}
```

| Việc | Cách làm |
| --- | --- |
| Field nghiệp vụ | SLF4J 2: `log.atInfo().addKeyValue("orderId", id).addKeyValue("amount", amount).log("order paid")` |
| Field mọi dòng | thời gian (UTC, ISO-8601), level, logger, message, `service.name`, môi trường, `traceId`, `spanId` |
| Ghi ra file thay vì console | `logging.structured.format.file=ecs` |
| Dịch vụ ECS | `logging.structured.ecs.service.name` (mặc định lấy `spring.application.name`), `.version` (mặc định `spring.application.version`), `.environment`, `.node-name` |
| GELF | `logging.structured.gelf.host`, `logging.structured.gelf.service.version` |
| Lọc, đổi tên, thêm field | `logging.structured.json.include`, `logging.structured.json.exclude`, `logging.structured.json.rename.process.id=procid`, `logging.structured.json.add.corpname=mycorp` |
| Tuỳ biến bằng code | class `StructuredLoggingJsonMembersCustomizer`, khai báo qua `logging.structured.json.customizer` |
| Stack trace (Boot 3.5+) | `logging.structured.json.stacktrace.root=first`, `.max-length`, `.max-throwable-depth`, `.include-common-frames`, `.include-hashes` |
| Định dạng riêng | class `StructuredLogFormatter<ILoggingEvent>`, đặt tên đầy đủ của class vào `logging.structured.format.console` |
| Tên field thống nhất | Theo ECS hoặc OpenTelemetry semantic conventions |

Có `logback-spring.xml` riêng thì phải dùng `StructuredLogEncoder` với `<format>${CONSOLE_LOG_STRUCTURED_FORMAT}</format>`, nếu không property trên không có tác dụng.

Khi chạy local, giữ định dạng chữ cho dễ đọc bằng mắt: chỉ bật structured format ở profile `prod` hoặc qua biến môi trường.

JSON với tên field cố định cho lọc `orderId:98765`, đếm theo `errorCode`, nối với trace qua `traceId`, không cần regex. Field nghiệp vụ thêm theo sự kiện. Không thống nhất tên thì mỗi service một kiểu `user_id`, `userId`, `uid` và không truy vấn chung được.
::::

::::deep[Phương án thay thế: `logstash-logback-encoder`]
Trước Boot 3.4 đây là cách phổ biến nhất để có log JSON. Thêm dependency `net.logstash.logback:logstash-logback-encoder` rồi khai báo encoder trong `logback-spring.xml`:

```xml
<appender name="JSON" class="ch.qos.logback.core.ConsoleAppender">
  <encoder class="net.logstash.logback.encoder.LogstashEncoder">
    <customFields>{"service":"order-service"}</customFields>
  </encoder>
</appender>
<root level="INFO"><appender-ref ref="JSON"/></root>
```

Vẫn đáng dùng khi còn ở Boot 2.x, 3.0–3.3. Cũng đáng dùng khi cần composite provider để tự sắp field, cần `JsonGeneratorDecorator` để che dữ liệu ở tầng encoder, hay đã có nhiều dashboard dựa trên đúng tên field của nó. Dự án mới trên Boot 3.4+ thì dùng định dạng `logstash` có sẵn trước, chỉ thêm thư viện khi thiếu tính năng.
::::

::::deep[MDC, correlation id và trace id]
MDC (Mapped Diagnostic Context) là map gắn với thread hiện tại, logger tự chèn vào mọi dòng. Với Micrometer Tracing, Spring Boot đưa correlation id vào log mặc định, dựng từ `traceId` và `spanId` trong MDC; đổi tên key bằng `management.tracing.mdc.trace-id-key`, `management.tracing.mdc.span-id-key`; log chữ dùng `logging.pattern.correlation`. OpenTelemetry cũng đặt sẵn `traceId`, `spanId`.

| Tình huống | Làm gì |
| --- | --- |
| Request đến | Filter đọc hoặc tạo trace id (header `traceparent`), đặt vào MDC; xong thì `MDC.clear()` |
| `@Async`, `CompletableFuture`, executor tự tạo | MDC là **ThreadLocal** nên mất: dùng `TaskDecorator` hoặc context-propagation |
| Qua Kafka | Trace id vào header message; consumer đặt lại vào MDC |
| Response lỗi | Trả `traceId` trong `ProblemDetail` để người dùng báo kèm mã tra cứu |

Bạn tự thêm `userId`, `tenantId` nếu cần. Quên `MDC.clear()` thì thread tiếp theo trong pool mang nhầm id cũ. Spring Boot làm sẵn context-propagation cho executor do nó quản lý khi bật tracing.

```java
@Bean
ThreadPoolTaskExecutor reportExecutor() {
    ThreadPoolTaskExecutor ex = new ThreadPoolTaskExecutor();
    ex.setCorePoolSize(4);
    ex.setTaskDecorator(task -> {
        Map<String, String> context = MDC.getCopyOfContextMap();   // chụp ở thread gọi
        return () -> {
            Map<String, String> previous = MDC.getCopyOfContextMap();
            if (context != null) MDC.setContextMap(context); else MDC.clear();
            try { task.run(); }
            finally {                                              // trả lại như cũ cho thread của pool
                if (previous != null) MDC.setContextMap(previous); else MDC.clear();
            }
        };
    });
    ex.initialize();
    return ex;
}
```

Virtual thread cũng là thread, MDC vẫn là ThreadLocal của nó: tạo một virtual thread mới cho mỗi tác vụ thì vẫn phải truyền context như trên. Xem [ExecutorService và virtual thread](/posts/executorservice-va-virtual-thread).
::::

::::deep[Gửi log qua OTLP tới OpenTelemetry Collector]
Mặc định Spring Boot không gửi log qua OpenTelemetry. Cần hai việc:

1. Đặt endpoint: Boot 4.x `management.opentelemetry.logging.export.otlp.endpoint=https://otlp.example.com:4318/v1/logs`; Boot 3.4, 3.5 là `management.otlp.logging.endpoint`.
2. Thêm OpenTelemetry Logback appender (thư viện của dự án opentelemetry-java-instrumentation, không thuộc Spring Boot), khai báo trong `logback-spring.xml`, và gọi `OpenTelemetryAppender.install(openTelemetry)` lúc khởi động, ví dụ trong một bean `InitializingBean`.

Lợi: log đi cùng đường với trace và metric, trace id gắn sẵn trên bản ghi. Hại: app tự gửi log qua mạng, nên Collector chậm thì phải tin vào batch processor và giới hạn hàng đợi. Trên Kubernetes, giữ stdout làm đường chính và để Collector đọc file trên node là lựa chọn an toàn hơn.
::::

::::deep[Log request/response và dữ liệu nhạy cảm]
Metadata mỗi request (method, path, status, thời gian, traceId) là đủ cho phần lớn nhu cầu; body chỉ log khi cần, có giới hạn, và luôn che trước khi ghi.

- Access log một dòng mỗi request: Tomcat, gateway/Ingress, hoặc `OncePerRequestFilter` ghi `method path status durationMs`.
- Không log: mật khẩu, access/refresh token, `Authorization`, `Cookie`, OTP, số thẻ đầy đủ, CVV, số CMND/CCCD.
- Che ở ứng dụng, không chờ Logstash: dữ liệu rời process là đã nằm trong file trên node, trong buffer Kafka.

:::pitfall[`toString()` của entity in hết dữ liệu ra log]{level=senior}
`log.info("Updated {}", user)` với `@Data` của Lombok in mọi field: password hash, số điện thoại, địa chỉ; với quan hệ JPA lazy còn kích hoạt query hoặc lặp vô hạn. Log id và vài field đã chọn, dùng `@ToString.Exclude`.
:::

- Body: bọc request bằng `ContentCachingRequestWrapper`/`ContentCachingResponseWrapper` để đọc lại được, cắt ở vài KB, bỏ qua upload file và endpoint đăng nhập, thanh toán.
- PCI DSS cấm lưu CVV. Email, số điện thoại: che một phần nếu thật cần.
- Che bằng encoder/converter của Logback, hoặc hàm mask khi dựng log.
- Log là dữ liệu cá nhân theo luật bảo vệ dữ liệu: có thời hạn lưu, ai được đọc, và quyền yêu cầu xoá.
- `toString()` lặp vô hạn khi quan hệ hai chiều. Đừng log cả request DTO chứa mật khẩu.
::::

::::deep[Những gì hỏng khi vận hành cụm log]
- **Nghẽn ngược (backpressure)**: Elasticsearch chậm, agent đầy buffer, bắt đầu bỏ log; tệ hơn là ứng dụng ghi log đồng bộ ra mạng và bị treo theo. Vì vậy ứng dụng chỉ ghi stdout hoặc file local.
- **Logback `AsyncAppender`**: hàng đợi mặc định 256 sự kiện; khi còn dưới 20% chỗ trống thì bỏ log TRACE/DEBUG/INFO, chỉ giữ WARN/ERROR; `neverBlock=false` (mặc định) nghĩa là đầy hẳn thì thread nghiệp vụ bị chặn. Chọn có ý thức: mất log hay chậm request.
- **Dòng nhiều line**: stack trace Java bị agent cắt thành chục bản ghi nếu không phải JSON. Log JSON giải quyết tận gốc (stack trace nằm trong một field).
- **Field động**: đặt `addKeyValue(userInput, value)` với key do người dùng gửi làm số field tăng không giới hạn; Elasticsearch giới hạn 1.000 field mỗi index mặc định và bắt đầu từ chối.
- **Đồng hồ**: dùng thời gian lúc ghi log (`@timestamp` từ ứng dụng), không dùng lúc agent nhận, nếu không thứ tự sự kiện sai khi agent bị trễ.
::::

::::deep[Tham khảo]
- Spring Boot reference, Structured Logging: https://docs.spring.io/spring-boot/reference/features/logging.html (bản 3.4: https://docs.spring.io/spring-boot/3.4/reference/features/logging.html; stack trace từ 3.5: https://docs.spring.io/spring-boot/3.5/reference/features/logging.html)
- Spring Boot reference, Logging correlation IDs: https://docs.spring.io/spring-boot/reference/actuator/tracing.html
- Spring Boot reference, OpenTelemetry logs: https://docs.spring.io/spring-boot/reference/actuator/loggers.html (Boot 3.5: https://docs.spring.io/spring-boot/3.5/reference/actuator/loggers.html)
- logstash-logback-encoder: https://github.com/logfellow/logstash-logback-encoder
::::

## 5. Làm việc với AI

**Ý chính:** AI hay chép mẫu cấu hình cũ, log thừa dữ liệu và quên dọn MDC; bạn tự kiểm thứ gì lọt ra khỏi process.

**Giao cho AI:** viết `logback-spring.xml` theo profile, filter access log, hàm che dữ liệu kèm test, câu truy vấn Kibana/LogQL, tóm tắt log quanh một `traceId`.

**Tự kiểm trong code AI viết:**

- [ ] Boot 3.4+ thì dùng `logging.structured.format.*` có sẵn; thêm `logstash-logback-encoder` phải có lý do.
- [ ] Có `logback-spring.xml` riêng thì nó dùng `StructuredLogEncoder`, nếu không property không ăn.
- [ ] Không log `Authorization`, `Cookie`, body đăng nhập, thanh toán; tìm bằng `grep -rn "getHeader\|getBody" src`.
- [ ] Mỗi `MDC.put` có `MDC.clear()` hoặc khôi phục trong `finally`.
- [ ] Exception log một lần; không có cặp `log.error(...)` rồi `throw e` ở tầng dưới.
- [ ] Key của `addKeyValue` là hằng số, không lấy từ dữ liệu người dùng.
- [ ] Profile `prod` không bật DEBUG cho `root` hay package của app.

**Prompt mẫu:**

```text
Service Spring Boot 4, chạy trên Kubernetes, log ra stdout cho Fluent Bit.
1. Bật log JSON định dạng ECS chỉ ở profile prod, local giữ log chữ.
2. Đặt service.name, service.environment; bỏ field process.pid.
3. Viết OncePerRequestFilter ghi một dòng INFO mỗi request: method, path,
   status, durationMs. Không log header Authorization, Cookie, không log body.
4. Liệt kê mọi chỗ code hiện tại log mật khẩu, token hoặc entity nguyên vẹn.
Không thêm thư viện ngoài nếu Spring Boot đã có sẵn tính năng.
```

## 6. Bài tập thời AI

**Ý chính:** luyện phán đoán: duyệt filter AI viết, đọc sự cố cụm log, chọn trong ba cấu hình AI đề xuất.

### Bài 1: Duyệt filter log AI viết

AI mô tả filter này là "log an toàn, đã che bằng `LogMasker`". Tìm ít nhất ba lỗi.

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

::::deep[Lời giải Bài 1]
- `MDC.put` không có `MDC.clear()` trong `finally`: thread tiếp theo của pool mang nhầm `userId`; lỗi ném ra thì MDC cũng còn.
- Header `Authorization` in nguyên, `LogMasker` không được gọi trên nó. Bỏ hẳn, không che.
- Body log ở mọi endpoint, không giới hạn kích thước: endpoint đăng nhập, thanh toán, upload file đi thẳng vào log. Chỉ log metadata; nếu thật cần body thì cắt vài KB và có danh sách endpoint loại trừ.
- Thiếu `status` và `durationMs`; dùng `log.atInfo().addKeyValue(...)` để thành field JSON thay vì nhồi vào message.

Một bản `LogMasker.mask(String)` đúng che bốn thứ. Token sau `Bearer`. Giá trị field JSON `password`, `secret`, `otp`, `cvv`. Số thẻ 13–19 chữ số: giữ 4 số cuối, chỉ che khi qua kiểm tra Luhn để không che nhầm mã đơn hàng. Email: giữ ký tự đầu và tên miền.

```java
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class LogMasker {
    private static final Pattern BEARER = Pattern.compile("(?i)(bearer\\s+)[A-Za-z0-9._~+/=-]+");
    private static final Pattern SECRET_FIELD =
            Pattern.compile("(?i)(\"(?:password|secret|otp|cvv)\"\\s*:\\s*\")[^\"]*(\")");
    private static final Pattern CARD = Pattern.compile("\\b(?:\\d[ -]?){12,18}\\d\\b");   // 13–19 chữ số
    private static final Pattern EMAIL =
            Pattern.compile("\\b([A-Za-z0-9._%+-])[A-Za-z0-9._%+-]*(@[A-Za-z0-9.-]+\\.[A-Za-z]{2,})\\b");

    static String mask(String line) {
        String s = BEARER.matcher(line).replaceAll("$1***");
        s = SECRET_FIELD.matcher(s).replaceAll("$1***$2");
        s = maskCards(s);
        return EMAIL.matcher(s).replaceAll("$1***$2");
    }

    /** Chỉ che chuỗi số qua được kiểm tra Luhn, để không che nhầm mã đơn hàng dài. */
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
            "order 2026111900012345 created",          // 16 chữ số nhưng không qua Luhn
        };
        for (String l : lines) System.out.println(mask(l));
    }
}
```

Chạy `java LogMasker.java` (JDK 21):

```
Authorization: Bearer ***
{"email":"n***@example.com","password":"***","amount":150000}
charge card ****1111 for order 98765
order 2026111900012345 created
```

Regex là lưới an toàn cuối cùng, không phải cách chính: cách chính là không đưa dữ liệu nhạy cảm vào lời gọi log ngay từ đầu. Trong Logback, đặt hàm này vào một `MessageConverter` hoặc `JsonGeneratorDecorator` để mọi dòng đi qua.
::::

### Bài 2: Đọc sự cố cụm log

Đĩa Elasticsearch 92%, Kibana chậm. 40 pod, mỗi pod 150 request/s, mỗi request ghi 4 dòng log JSON, trung bình 600 byte một dòng. Elasticsearch có 1 replica, giữ 14 ngày. Ước lượng dung lượng mỗi ngày và tổng, việc làm trong 15 phút, cách sửa gốc.

::::deep[Lời giải Bài 2]
- Dòng/giây: 40 × 150 × 4 = 24.000 dòng/s. Byte/giây: 24.000 × 600 = 14,4 MB/s.
- Mỗi ngày: 14,4 MB × 86.400 ≈ **1,24 TB** log gốc.
- Elasticsearch: nén làm nhỏ đi nhưng index làm lớn lên; ước lượng thô "dung lượng lưu ≈ dung lượng gốc", nhân 2 vì replica ≈ 2,5 TB/ngày. 14 ngày ≈ **35 TB** đĩa, chưa tính dư 20–30% cho merge và đĩa không được đầy.
- 15 phút: tìm service ồn nhất (aggregation theo `service.name`, `log.level`), hạ level qua `/actuator/loggers`, xoá sớm index cũ nhất để có chỗ.
- Sửa gốc, chỉ 1 dòng INFO mỗi request: 6.000 dòng/s → 3,6 MB/s → ~311 GB/ngày gốc → ~8,7 TB cho 14 ngày với replica. Giảm 4 lần chỉ bằng kỷ luật log.
- Thêm: DEBUG tắt mặc định, giữ log lỗi lâu hơn log INFO (ILM theo level hoặc index riêng), lấy mẫu access log của endpoint health check (hoặc bỏ hẳn).
::::

### Bài 3: Chọn trong ba cấu hình AI đề xuất

Service Spring Boot 4 mới trên Kubernetes, đã có Fluent Bit và Elasticsearch. AI đề xuất: (A) `logging.structured.format.console=ecs`; (B) thêm `logstash-logback-encoder` với `LogstashEncoder`; (C) bỏ stdout, gửi log qua OTLP appender thẳng tới Collector. Chọn một; khi nào chọn hai cái kia.

::::deep[Lời giải Bài 3]
- Chọn **A**: không thêm thư viện, ECS khớp sẵn tên field của Elasticsearch, MDC và `traceId` tự vào JSON, vẫn ghi stdout nên Fluent Bit không đổi gì.
- **B** khi còn ở Boot < 3.4, hoặc cần provider, `JsonGeneratorDecorator` mà định dạng có sẵn không có, hoặc dashboard cũ phụ thuộc tên field của thư viện.
- **C** khi tổ chức đã chuẩn hoá trên OpenTelemetry Collector cho cả trace, metric, log. Ngay cả khi đó, nên giữ stdout làm đường dự phòng: Collector chết thì log vẫn còn trên node.
::::

## Ghi nhớ

- [ ] Phân biệt ERROR, WARN, INFO bằng câu hỏi "ai cần đọc và khi nào".
- [ ] Mỗi exception log một lần, ở tầng xử lý nó.
- [ ] Log JSON với tên field thống nhất, có `traceId`; trên Boot 3.4+ bật bằng `logging.structured.format.console`.
- [ ] MDC là ThreadLocal; giữ `traceId` qua thread pool và Kafka.
- [ ] Những gì không bao giờ log, và vì sao che ở ứng dụng.
- [ ] Vẽ pipeline stdout → agent → (Kafka) → Elasticsearch/Loki; trade-off Elasticsearch và Loki.
- [ ] Duyệt cấu hình và filter log AI viết theo checklist ở mục 5: không lộ token, có dọn MDC, không thêm thư viện thừa.

Đọc thêm cho thời AI: [Observability cho LLM call](/posts/observability-cho-llm-call), nên log gì và không log gì khi gọi LLM (prompt, token, chi phí).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| structured logging | /ˈstrʌk.tʃɚd ˈlɑː.ɡɪŋ/ | log có cấu trúc | "With structured logging we can filter by orderId instead of grepping text." |
| log level | /lɑːɡ ˈlev.əl/ | mức log | "Validation errors are logged at INFO, not ERROR." |
| correlation id | /ˌkɔːr.əˈleɪ.ʃən aɪ diː/ | mã nối các log của một request | "Every log line carries the trace id as a correlation id." |
| MDC | /em diː siː/ | ngữ cảnh gắn với thread | "MDC is thread-local, so we copy it into executor threads." |
| log aggregation | /lɑːɡ ˌæɡ.rəˈɡeɪ.ʃən/ | gom log về một chỗ | "A DaemonSet agent handles log aggregation for every node." |
| retention | /rɪˈten.ʃən/ | thời gian lưu giữ | "We keep INFO logs for seven days and errors for ninety." |
| backpressure | /ˈbæk.preʃ.ɚ/ | nghẽn ngược | "The agent buffers to disk so backpressure never blocks the app." |
| redact / mask | /rɪˈdækt/ /mæsk/ | che dữ liệu | "Tokens are redacted before the log line leaves the process." |
| cardinality | /ˌkɑːr.dəˈnæl.ə.t̬i/ | số giá trị khác nhau | "User ids are high-cardinality, so they can't be Loki labels." |
| index lifecycle | /ˈɪn.deks ˈlaɪf.saɪ.kəl/ | vòng đời index | "Index lifecycle management deletes log indices after fourteen days." |

---

Ghi chép tự tổng hợp từ tài liệu chính thức và kinh nghiệm thực tế.
