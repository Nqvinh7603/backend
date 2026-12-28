---
title: "Logging cho backend: log level, structured log, MDC và pipeline log tập trung với ELK hoặc Loki"
description: "Hai giờ sáng, thanh toán lỗi 5%, log nằm rải trên 30 pod và không dòng nào có mã đơn hàng. Cách ghi log để lần sau tìm ra trong một câu lọc: log JSON có sẵn của Spring Boot, traceId đi theo request, thứ không được ghi, và chọn Elasticsearch hay Loki."
date: 2026-11-19
area: devops-tooling
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [logging, elk, structured-logging, mdc, observability]
---

:::summary
Một dòng log có ích khi người đọc nó lúc nửa đêm biết ngay nó nói về đơn nào, request nào. Ghi log dạng JSON có field cố định, để traceId đi theo request, và chỉ dùng ERROR cho thứ đáng gọi người dậy. App cứ ghi ra stdout, việc gom về Elasticsearch hay Loki để một agent bên ngoài lo.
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

`Payment failed`. Người trực tìm thấy đúng dòng đó, lặp lại hàng trăm lần trên 30 pod, vào lúc 2 giờ sáng khi 5% giao dịch đang lỗi. Không có mã đơn, cũng không có mã request. Grep từng pod mất 40 phút mới ghép được chuyện gì xảy ra với một khách.

Phản xạ sáng hôm sau thường là "ghi nhiều log hơn". Tuần trước team này đã thử rồi: có người bật DEBUG trên production, log lên 1,24 TB một ngày, và cụm Elasticsearch đầy đĩa trước khi app có vấn đề gì. Thiếu ở đây là thông tin trong mỗi dòng.

## Cho mỗi dòng log một mã để tìm

Dòng `payment failed orderId=98765 provider=vnpay code=24` cho biết đơn nào, qua cổng nào, lỗi gì. Ghi nó thành JSON thì `orderId` là một field riêng, lọc thẳng được mà khỏi viết regex. Spring Boot làm sẵn việc này từ 3.4:

```properties
# application-prod.properties (Spring Boot 3.4+ và 4.x), local giữ log chữ
# ecs, hoặc logstash, gelf
logging.structured.format.console=ecs
logging.structured.ecs.service.name=order-service
logging.structured.ecs.service.environment=prod
```

```java
log.atInfo()
   .addKeyValue("orderId", order.id())        // thành field JSON riêng, lọc được orderId:98765
   .addKeyValue("provider", r.provider())
   .log("payment succeeded");
// {"@timestamp":"...","log":{"level":"INFO","logger":"PaymentService"},"service":{"name":"order-service",
//  "environment":"prod"},"message":"payment succeeded","traceId":"4bf92f35...","spanId":"00f067aa...",
//  "orderId":98765,"provider":"vnpay", ...}
```

`addKeyValue` thêm field cho riêng dòng đó. Còn `traceId` và `spanId` bạn không phải viết: có Micrometer Tracing thì chúng tự vào mọi dòng của cùng một request. Tìm được một dòng lỗi, lọc tiếp theo `traceId` của nó là ra cả câu chuyện, kể cả ở service khác.

Bật rồi mà log vẫn là chữ thường thì xem project có file `logback-spring.xml` không. File đó thay cấu hình mặc định, nên phải khai `StructuredLogEncoder` trong đó.

## Thread khác không có traceId

Hai mã đó nằm trong MDC, một cái map gắn với thread đang chạy. Việc chuyển sang `@Async`, `CompletableFuture` hay executor riêng là sang thread khác, và dòng log ở đó mất mã. Khai một `TaskDecorator` để chép map này sang, xong việc thì trả lại như cũ.

Tự `MDC.put` thứ gì vào thì phải dọn trong `finally`. Thread được dùng lại cho request sau, quên dọn là log của khách này mang mã của khách kia, và người đọc sẽ tin nó.

## Dòng nào đáng gọi người dậy

Mình chọn level bằng cách nghĩ xem ai sẽ đọc dòng này. ERROR là cần người xem, như mất database sau khi đã thử lại. WARN là chuyện lạ nhưng app tự xử lý xong. INFO là các sự kiện nghiệp vụ như thanh toán thành công. DEBUG để tắt, lúc cần thì bật cho đúng một package qua `/actuator/loggers` rồi tắt lại. Khách gõ sai mật khẩu hay gọi vào đường dẫn không có là chuyện thường ngày, để ERROR thì vài hôm sau chẳng ai nhìn ERROR nữa.

Mỗi exception chỉ ghi một lần, ở nơi xử lý nó, thường là `@RestControllerAdvice`. Các tầng dưới bọc thêm ngữ cảnh rồi ném tiếp. Tầng nào cũng ghi rồi ném thì một lỗi hiện thành ba stack trace, đếm lỗi cũng sai theo.

Có những thứ không được ghi ở bất cứ level nào: mật khẩu, token, header `Authorization` và `Cookie`, OTP, số thẻ, số CCCD. Phải chặn ngay trong app. Đợi tới Logstash mới che thì dữ liệu đã nằm trong file trên node rồi. Cách lộ hay gặp nhất trông rất vô hại, `log.info("Updated {}", user)`, khi `User` dùng `@Data` của Lombok và `toString` in cả password hash.

## Gom về một chỗ

App chỉ ghi ra stdout. Trên mỗi node có một agent như Fluent Bit đọc log, gắn thêm tên pod rồi gửi đi. Nhờ vậy pod bị xoá thì log vẫn còn, và nơi lưu có chết thì app không bị kéo theo.

```mermaid
flowchart LR
  A["App: JSON ra stdout"] --> F["Agent trên node"]
  F --> ES[("Elasticsearch")]
  F -.->|rẻ hơn| LO[("Loki")]
  A -.->|OTLP| C["OTel Collector"]
```

Chọn nơi lưu thì xem team tìm log kiểu gì. Loki chỉ đánh chỉ mục vài nhãn như tên service và môi trường, nên rẻ hơn nhiều. Hợp khi bạn thường biết service nào, lúc mấy giờ, rồi mới lọc nội dung. Đừng lấy `userId` hay `traceId` làm nhãn, có quá nhiều giá trị khác nhau thì Loki chậm hẳn. Elasticsearch đánh chỉ mục toàn bộ nội dung, tìm chữ gì ở đâu cũng nhanh, đổi lại tốn đĩa, tốn RAM và cần người trông cụm.

Team nhỏ đã dùng Grafana thì mình chọn Loki. Cần tìm toàn văn thường xuyên, hoặc bên bảo mật cần phân tích, thì Elasticsearch đáng tiền. Không ai rảnh trông cả hai thì dùng dịch vụ log của cloud, và để mắt tới hoá đơn.

## Bài tập

### Bài 1: Duyệt filter "log an toàn, đã che"

Filter này được giới thiệu là an toàn. Tìm ít nhất ba lỗi, rồi nghĩ ra một test chứng minh lỗi nặng nhất.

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
Header `Authorization` in ra nguyên vẹn. `LogMasker` chỉ được gọi cho body. Bỏ hẳn header này khỏi log.

Body bị ghi ở mọi endpoint, kể cả đăng nhập và thanh toán, và không giới hạn độ dài. Chỉ cần method, đường dẫn, status và thời gian xử lý, mà filter lại thiếu đúng hai thứ sau.

`MDC.put` không có phần dọn trong `finally`, nên request sau trên cùng thread mang nhầm `userId`. Lấy `userId` từ header do client gửi cũng không tin được.

Nếu `chain.doFilter` ném lỗi thì không có dòng log nào, đúng lúc cần nó nhất. Đưa phần ghi log vào `finally` luôn.

Test: gọi `/login` với `Authorization: Bearer x`, đọc log bằng `OutputCaptureExtension`, kiểm trong đó không có `Bearer x` và không có mật khẩu.
::::

### Bài 2: Đĩa của cụm log sắp đầy

Đĩa Elasticsearch đang 92%. Có 40 pod, mỗi pod 150 request mỗi giây, mỗi request 4 dòng log, mỗi dòng 600 byte, 1 replica, giữ 14 ngày. Tính dung lượng, nói việc làm trong 15 phút đầu và cách sửa gốc.

::::deep[Lời giải Bài 2]
40 × 150 × 4 = 24.000 dòng mỗi giây, nhân 600 byte là 14,4 MB mỗi giây, khoảng 1,24 TB mỗi ngày. Coi dung lượng trên đĩa xấp xỉ log gốc, nhân 2 vì có replica, 14 ngày là khoảng 35 TB.

Trong 15 phút đầu, đếm theo `service.name` và `log.level` để tìm service ồn nhất, hạ level của nó qua `/actuator/loggers`, rồi xoá sớm vài index cũ nhất.

Sửa gốc là mỗi request chỉ còn 1 dòng INFO, 14 ngày còn khoảng 8,7 TB. Bỏ access log của health check. Giữ log lỗi lâu hơn log INFO.
::::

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
