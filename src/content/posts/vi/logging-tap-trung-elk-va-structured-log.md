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
### Log khác metric và trace ở đâu
Metric cho biết hệ thống có vấn đề không, trace cho biết request chậm ở chặng nào, log cho biết một request đã gặp chuyện gì. Log tốn chỗ lưu nhất nên chỉ ghi thứ cần dùng.

- Đếm lỗi, đo latency bằng metric
- Dòng log tốt có id, kết quả và lý do
- `payment failed orderId=98765 code=24` cho biết đơn nào lỗi gì
- Audit log lưu riêng, không ai được sửa

### Chọn log level: ERROR, WARN, INFO, DEBUG
Chọn level theo việc ai cần đọc dòng này. ERROR dành cho lỗi cần người trực xử lý, không dùng khi người dùng nhập sai.

| Level | Khi nào |
| --- | --- |
| ERROR | hệ thống không làm được việc, cần người |
| WARN | bất thường nhưng đã tự xử lý |
| INFO | sự kiện nghiệp vụ, app khởi động, dừng |
| DEBUG | điều tra lỗi, mặc định tắt |

### Structured log dạng JSON và MDC
**Structured log** ghi JSON với field cố định, nên lọc được `orderId:98765` không cần regex. **MDC** gắn `traceId` vào mọi dòng của một request, nhưng không tự sang thread khác.

```java
log.atInfo()
   .addKeyValue("orderId", order.id())
   .addKeyValue("provider", r.provider())
   .log("payment succeeded");
// Boot 3.4+: logging.structured.format.console=ecs
```

### Dữ liệu nhạy cảm không được ghi vào log
Phần lớn trường hợp chỉ cần method, path, status, thời gian xử lý và traceId. Dữ liệu nhạy cảm phải được chặn trong ứng dụng, trước khi vào file log.

- Không ghi mật khẩu, token, header `Authorization` và `Cookie`
- Không ghi OTP, số thẻ đầy đủ, CVV
- Không gọi `log.info("{}", user)` với Lombok `@Data`
- Log có dữ liệu cá nhân nên phải có thời hạn lưu

### Pipeline log tập trung với ELK hoặc Loki
Ứng dụng chỉ ghi ra **stdout**, agent trên node gửi log về nơi lưu. Pod bị xoá thì log vẫn còn.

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
- Mỗi lỗi chỉ log một lần, ở tầng xử lý nó.
- Truyền tham số qua `{}`, không nối chuỗi.
- Gọi `MDC.clear()` khi request xong; dùng `TaskDecorator` cho thread pool.
- Loki chỉ index label nên rẻ, Elasticsearch index toàn văn.
### Điểm phỏng vấn
- Vì sao container ghi log ra stdout? → File mất khi pod bị xoá, còn stdout được agent gom.
- Structured log có lợi gì? → Lọc, đếm theo field và nối được với trace.
- Vì sao `traceId` mất khi qua `@Async`? → MDC là ThreadLocal nên phải tự chép.
### Lỗi thường gặp
- Tầng nào cũng log rồi ném lại, nên một lỗi thành ba stack trace.
- Bật DEBUG cho mọi request trên production làm cụm log đầy đĩa.
- Lấy key do người dùng gửi làm tên field, vượt giới hạn 1.000 field.
::::

`Payment failed`. Người trực tìm thấy đúng dòng đó, lặp lại hàng trăm lần trên 30 pod, vào lúc 2 giờ sáng khi 5% giao dịch đang lỗi. Không có mã đơn, cũng không có mã request. Grep từng pod mất 40 phút mới ghép được chuyện gì xảy ra với một khách.

Sáng hôm sau, nhiều người sẽ đề xuất ghi nhiều log hơn. Tuần trước team này đã thử rồi: có người bật DEBUG trên production, log lên 1,24 TB một ngày, và cụm Elasticsearch đầy đĩa trước khi app có vấn đề gì. Số dòng log không thiếu, nhưng từng dòng thiếu thông tin để tìm ra đơn hàng bị lỗi.

## Ghi structured log dạng JSON trong Spring Boot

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

`addKeyValue` thêm field cho riêng dòng đó. Còn `traceId` và `spanId` bạn không phải viết: có Micrometer Tracing thì chúng tự vào mọi dòng của cùng một request. Tìm được một dòng lỗi, lọc tiếp theo `traceId` của nó là thấy mọi dòng log của request đó, kể cả ở service khác.

Bật rồi mà log vẫn là chữ thường thì xem project có file `logback-spring.xml` không. File đó thay cấu hình mặc định, nên phải khai `StructuredLogEncoder` trong đó.

## Giữ traceId trong MDC khi chuyển sang thread khác

`traceId` và `spanId` nằm trong MDC, một cái map gắn với thread đang chạy. Việc chuyển sang `@Async`, `CompletableFuture` hay executor riêng là sang thread khác, và dòng log ở đó không có hai mã này. Khai một `TaskDecorator` để chép map này sang thread mới, và khôi phục map cũ của thread đó khi việc xong.

Tự `MDC.put` thứ gì vào thì phải dọn trong `finally`. Thread được dùng lại cho request sau, quên dọn là log của khách này mang mã của khách kia, và người điều tra lỗi sẽ tìm nhầm khách.

## Chọn log level và chặn dữ liệu nhạy cảm

Mình chọn level bằng cách nghĩ xem ai sẽ đọc dòng này. ERROR là cần người xem, như mất database sau khi đã thử lại. WARN là chuyện lạ nhưng app tự xử lý xong. INFO là các sự kiện nghiệp vụ như thanh toán thành công. DEBUG để tắt, lúc cần thì bật cho đúng một package qua `/actuator/loggers` rồi tắt lại. Khách gõ sai mật khẩu hay gọi vào đường dẫn không có là chuyện thường ngày, để ERROR thì vài hôm sau chẳng ai nhìn ERROR nữa.

Mỗi exception chỉ ghi một lần, ở nơi xử lý nó, thường là `@RestControllerAdvice`. Các tầng dưới bọc thêm ngữ cảnh rồi ném tiếp. Tầng nào cũng ghi rồi ném thì một lỗi hiện thành ba stack trace, đếm lỗi cũng sai theo.

Có những thứ không được ghi ở bất cứ level nào: mật khẩu, token, header `Authorization` và `Cookie`, OTP, số thẻ, số CCCD. Phải chặn ngay trong app. Đợi tới Logstash mới che thì dữ liệu đã nằm trong file trên node rồi. Cách lộ hay gặp nhất trông rất vô hại, `log.info("Updated {}", user)`, khi `User` dùng `@Data` của Lombok và `toString` in cả password hash.

## Gom log về Elasticsearch hoặc Loki

App chỉ ghi ra stdout. Trên mỗi node có một agent như Fluent Bit đọc log, gắn thêm tên pod rồi gửi đi. Nhờ vậy pod bị xoá thì log vẫn còn, và nơi lưu log có hỏng thì app vẫn chạy.

```mermaid
flowchart LR
  A["App: JSON ra stdout"] --> F["Agent trên node"]
  F --> ES[("Elasticsearch")]
  F -.->|rẻ hơn| LO[("Loki")]
  A -.->|OTLP| C["OTel Collector"]
```

Chọn nơi lưu thì xem team tìm log kiểu gì. Loki chỉ đánh chỉ mục vài nhãn như tên service và môi trường, nên rẻ hơn nhiều. Hợp khi bạn thường biết service nào, lúc mấy giờ, rồi mới lọc nội dung. Đừng lấy `userId` hay `traceId` làm nhãn, có quá nhiều giá trị khác nhau thì Loki chậm hẳn. Elasticsearch đánh chỉ mục toàn bộ nội dung, tìm chữ gì ở đâu cũng nhanh, đổi lại tốn đĩa, tốn RAM và cần người vận hành cụm.

Team nhỏ đã dùng Grafana thì mình chọn Loki. Cần tìm toàn văn thường xuyên, hoặc bên bảo mật cần phân tích, thì Elasticsearch đáng với chi phí bỏ ra. Team không có người vận hành thì dùng dịch vụ log của cloud, và theo dõi chi phí hằng tháng.

## Bài tập

### Bài 1: Tìm lỗi trong filter ghi log request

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

### Bài 2: Tính dung lượng log khi đĩa Elasticsearch sắp đầy

Đĩa Elasticsearch đang 92%. Có 40 pod, mỗi pod 150 request mỗi giây, mỗi request 4 dòng log, mỗi dòng 600 byte, 1 replica, giữ 14 ngày. Tính dung lượng, nói việc làm trong 15 phút đầu và cách sửa gốc.

::::deep[Lời giải Bài 2]
40 × 150 × 4 = 24.000 dòng mỗi giây, nhân 600 byte là 14,4 MB mỗi giây, khoảng 1,24 TB mỗi ngày. Coi dung lượng trên đĩa xấp xỉ log gốc, nhân 2 vì có replica, 14 ngày là khoảng 35 TB.

Trong 15 phút đầu, đếm theo `service.name` và `log.level` để tìm service ghi nhiều log nhất, hạ level của nó qua `/actuator/loggers`, rồi xoá sớm vài index cũ nhất.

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
