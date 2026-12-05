---
title: "Logging cho backend: log level, structured log, MDC và pipeline log tập trung với ELK hoặc Loki"
description: "Log cái gì ở level nào, bật log JSON có sẵn trong Spring Boot 3.4+ (ECS, Logstash, GELF), gắn traceId qua MDC và thread pool, không lộ mật khẩu và token, gửi log qua stdout → Fluent Bit → Elasticsearch/Kibana hay Loki hoặc OTLP, kèm cách ước lượng dung lượng và cách duyệt cấu hình log do AI viết."
date: 2026-11-19
area: devops-tooling
level: mid
access: pro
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
- App chỉ ghi stdout; agent gom về Elasticsearch/OpenSearch hoặc Loki.

**Đọc tiếp nếu:** bạn sắp bật log JSON cho service Spring Boot, hoặc chọn giữa ELK và Loki.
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
| INFO | sự kiện nghiệp vụ, lifecycle app |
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

## 1. Vấn đề

2 giờ sáng, thanh toán lỗi 5%. Log là chữ tự do rải trên 30 pod, không có `orderId` hay `traceId`; grep từng pod mất 40 phút. Tuần trước có người bật DEBUG: 1,24 TB log mỗi ngày, cụm Elasticsearch đầy đĩa trước cả app.

## 2. Ý chính

Log như hộp đen máy bay: ghi đủ để dựng lại chuyện đã xảy ra, không ghi mọi tiếng động. **Metric** trả lời "có vấn đề không", **trace** trả lời "chậm ở chặng nào", **log** trả lời "request này đã gặp chuyện gì". Log tốt có **ngữ cảnh**: `payment failed orderId=98765 provider=vnpay code=24`, không phải `Payment failed`.

### 2.1 Level nào?

| Level | Khi nào | Ví dụ |
| --- | --- | --- |
| ERROR | không làm được việc, cần người xem | mất DB sau retry, lỗi `500` |
| WARN | bất thường, đã tự xử lý | retry lần 2 thành công |
| INFO | sự kiện nghiệp vụ, lifecycle | thanh toán thành công |
| DEBUG | điều tra, tắt mặc định | tham số gọi ra ngoài |

Lỗi validation, `404`, sai mật khẩu là hành vi bình thường của client: INFO hoặc không log. Mỗi exception log **một lần**, ở tầng quyết định xử lý (thường `@RestControllerAdvice`). Tầng dưới bọc ngữ cảnh rồi ném tiếp; log rồi ném lại ở mọi tầng thì một lỗi thành ba stack trace.

### 2.2 Gom log về đâu?

App chỉ ghi **stdout**. Agent DaemonSet (Fluent Bit, Vector, OTel Collector) đọc file trên node, gắn metadata Kubernetes, gửi đi. App không phụ thuộc hệ thống log, và log còn khi pod đã bị xoá.

| Nơi lưu | Dùng khi | Không dùng khi |
| --- | --- | --- |
| **Elasticsearch/OpenSearch** | tìm toàn văn, aggregation, phân tích bảo mật | ít đĩa, RAM, không ai vận hành cluster |
| **Loki + Grafana** | log vận hành khối lượng lớn; chỉ index label, rẻ | hay tìm theo nội dung trên khoảng thời gian rộng |
| **Cloud** (CloudWatch, Cloud Logging) | không muốn tự vận hành | lưu lượng lớn, phí ingest quá cao |

Loki không chịu được label phân tán cao (`userId`, `traceId`): để chúng trong nội dung.

## 3. Trong Java

```properties
# application-prod.properties (Spring Boot 3.4+ và 4.x), local giữ log chữ
logging.structured.format.console=ecs        # hoặc logstash, gelf
logging.structured.ecs.service.name=order-service
logging.structured.ecs.service.environment=prod
```

```java
log.atInfo()
   .addKeyValue("orderId", order.id())        // thành field JSON riêng, lọc được orderId:98765
   .addKeyValue("provider", r.provider())
   .log("payment succeeded");
// {"@timestamp":"...","log.level":"INFO","message":"payment succeeded","orderId":98765,
//  "provider":"vnpay","traceId":"4bf92f35...","spanId":"00f067aa...","service.name":"order-service"}
```

Micrometer Tracing đặt `traceId`, `spanId` vào **MDC** (map gắn với thread hiện tại), nên chúng tự vào mỗi dòng. Có `logback-spring.xml` riêng thì phải dùng `StructuredLogEncoder`, nếu không property trên không có tác dụng. Ngôn ngữ khác: Go `log/slog` với `JSONHandler`; Node.js pino; Python structlog.

::::deep[MDC qua thread pool và dữ liệu nhạy cảm]
**MDC là ThreadLocal.** `@Async`, `CompletableFuture`, executor tự tạo đều mất nó. Dùng `TaskDecorator` (chụp `MDC.getCopyOfContextMap()` ở thread gọi, đặt lại trong task, trả như cũ trong `finally`) hoặc context-propagation. Qua Kafka thì trace id đi trong header. Quên `MDC.clear()` thì thread kế của pool mang nhầm id cũ.

**Không log:** mật khẩu, access/refresh token, `Authorization`, `Cookie`, OTP, số thẻ đầy đủ, CVV, số CCCD. Che ở ứng dụng, không chờ Logstash: dữ liệu rời process là đã nằm trong file trên node, trong buffer Kafka. `log.info("Updated {}", user)` với `@Data` của Lombok in cả password hash; log id và vài field đã chọn, dùng `@ToString.Exclude`.

**Vận hành:** `AsyncAppender` của Logback mặc định hàng đợi 256, gần đầy thì bỏ INFO trở xuống. Key của `addKeyValue` lấy từ dữ liệu người dùng làm số field tăng không giới hạn; Elasticsearch mặc định từ chối khi quá 1.000 field mỗi index.
::::

## 4. Làm việc với AI

**Giao cho AI:** `logback-spring.xml` theo profile, filter access log, hàm che dữ liệu kèm test, câu truy vấn Kibana/LogQL.

**Tự kiểm:**

- [ ] Boot 3.4+ dùng `logging.structured.format.*` có sẵn; thêm `logstash-logback-encoder` phải có lý do.
- [ ] Không log `Authorization`, `Cookie`, body đăng nhập, thanh toán.
- [ ] Mỗi `MDC.put` có `MDC.clear()` hoặc khôi phục trong `finally`.
- [ ] Không có cặp `log.error(...)` rồi `throw e` ở tầng dưới.
- [ ] Profile `prod` không bật DEBUG cho `root` hay package của app.

## 5. Bài tập

### Bài 1: Duyệt filter "log an toàn, đã che"

Tìm ít nhất ba lỗi.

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
- `MDC.put` không có `MDC.clear()` trong `finally`: thread kế của pool mang nhầm `userId`, kể cả khi lỗi ném ra.
- Header `Authorization` in nguyên; `LogMasker` không được gọi trên nó. Bỏ hẳn, không che.
- Body log ở mọi endpoint, không giới hạn: đăng nhập, thanh toán, upload đi thẳng vào log. Chỉ log metadata; thật cần body thì cắt vài KB, có danh sách loại trừ.
- Thiếu `status`, `durationMs`; dùng `addKeyValue` để thành field JSON.
- Test: gọi `/login` với `Authorization: Bearer x`, đọc log bằng `OutputCaptureExtension`, kiểm không có `Bearer x` và mật khẩu.
::::

### Bài 2: Đọc sự cố cụm log

Đĩa Elasticsearch 92%. 40 pod, mỗi pod 150 request/s, mỗi request 4 dòng log, 600 byte một dòng; 1 replica, giữ 14 ngày. Ước lượng dung lượng, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- 40 × 150 × 4 = 24.000 dòng/s × 600 byte = 14,4 MB/s ≈ **1,24 TB/ngày**. Ước thô dung lượng lưu ≈ gốc, nhân 2 vì replica, 14 ngày ≈ **35 TB**.
- **15 phút:** aggregation theo `service.name`, `log.level` tìm service ồn nhất; hạ level qua `/actuator/loggers`; xoá sớm index cũ nhất.
- **Sửa gốc:** 1 dòng INFO mỗi request → ~8,7 TB cho 14 ngày, giảm 4 lần chỉ bằng kỷ luật log. DEBUG tắt mặc định; giữ log lỗi lâu hơn INFO; bỏ access log của health check.
::::

## Tóm tắt

- Level theo "ai cần đọc và khi nào"; lỗi client không phải ERROR.
- Mỗi exception log một lần, ở tầng xử lý nó.
- Log JSON có `traceId`; Boot 3.4+ bật bằng `logging.structured.format.console`.
- MDC là ThreadLocal: truyền qua thread pool, dọn trong `finally`.
- Không log bí mật; che ngay trong app; app chỉ ghi stdout.

Đọc thêm: [Observability cho LLM call](/posts/observability-cho-llm-call).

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
