---
title: "Timeout, retry, circuit breaker và bulkhead khi gọi bên thứ ba"
description: "Giữ cho một bên thứ ba chậm hoặc chết không kéo sập hệ thống: ba loại timeout, retry an toàn với idempotency key, backoff và jitter, retry storm, circuit breaker, bulkhead, fallback theo nghiệp vụ và cấu hình Resilience4j trong Spring Boot 3."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [timeout, retry-backoff, circuit-breaker, bulkhead, resilience4j]
---

> Cụm bài **Tích hợp bên thứ ba**: [1. Chọn nhà cung cấp, webhook và lớp chống ăn mòn](/posts/tich-hop-api-ben-thu-ba) · **2. Timeout, retry, circuit breaker và bulkhead**

Một bên thứ ba chậm đi mười lần trong giờ cao điểm là đủ làm sập một hệ thống không phòng bị: thread bị giữ, retry ở mọi tầng nhân tải lên, và cả những API không liên quan cũng ngừng phục vụ. Bài này là phần "phòng thủ" khi gọi ra ngoài: timeout, retry, circuit breaker, bulkhead và fallback, mỗi thứ giải quyết gì và cấu hình thế nào trong Spring Boot 3. Phần chọn nhà cung cấp, kiểu tích hợp và webhook nằm ở [phần 1](/posts/tich-hop-api-ben-thu-ba).

:::summary
- Mọi lời gọi ra ngoài cần ba timeout: connect (1–2 giây), read (theo p99 của bên kia) và deadline tổng gồm cả retry.
- Client HTTP mặc định của Java (`HttpURLConnection`, `RestTemplate` không cấu hình) chờ vô hạn.
- Chỉ retry lỗi thoáng qua (timeout, 429, 502–504), và chỉ retry thao tác ghi khi có idempotency key.
- Retry dùng exponential backoff có trần cộng jitter, để client không retry cùng lúc.
- Bẫy số 1: retry ở nhiều tầng nhân tải (3 × 3 × 3 = 27). Chỉ retry ở **một** tầng.
- Circuit breaker: lỗi vượt ngưỡng thì từ chối ngay (fail fast), sau đó thử lại vài lời gọi. Bulkhead: giới hạn số lời gọi đồng thời cho từng bên thứ ba.
- Fallback chọn theo nghiệp vụ: thanh toán thì trả lỗi, tỉ giá thì dữ liệu cũ, SMS thì nhà cung cấp dự phòng.

**Hình dung:** cầu dao điện trong nhà. Một thiết bị chập thì cầu dao ngắt để cả nhà không cháy, và mỗi phòng có cầu dao riêng (bulkhead) nên một phòng chập không làm cả nhà mất điện.
:::

::::sheet
### Ba loại timeout
Không có **timeout**, bên thứ ba treo giữ thread mãi; 200 thread của Tomcat cạn dần và cả service ngừng phục vụ, kể cả API không liên quan.

| Timeout | Đo gì | Gợi ý |
| --- | --- | --- |
| Connect | Kết nối TCP và TLS | 1–2 giây |
| Read | Chờ phản hồi | p99 bên kia + biên độ |
| Deadline | Mọi lần gọi, gồm retry | Trong cam kết API, ví dụ 3 giây |

### Retry khi nào an toàn
Chỉ retry **lỗi thoáng qua** và chỉ gửi lại thao tác ghi khi có **idempotency key** (cùng key thì bên kia trả kết quả cũ).

- Retry: timeout, lỗi kết nối, 429, 502, 503, 504
- Không retry: 400, 401, 403, 404, 422
- POST timeout không có key: hỏi trạng thái trước
- 429: chờ theo header `Retry-After`

### Backoff, jitter và retry một tầng
**Exponential backoff** nhân đôi thời gian chờ có trần; **jitter** chọn ngẫu nhiên để client không retry cùng lúc. Retry ba tầng, mỗi tầng 3 lần: 3 × 3 × 3 = 27 request.

```java
long ceiling = Math.min(cap.toMillis(),
    base.toMillis() * (1L << (attempt - 1)));
// full jitter: ngẫu nhiên từ 0 tới trần
Thread.sleep(ThreadLocalRandom.current()
    .nextLong(ceiling + 1));
```

### Circuit breaker
Bên kia đã chết thì **circuit breaker** ngừng gọi và từ chối ngay (**fail fast**) thay vì chờ timeout, cho họ thời gian hồi phục.

```mermaid
flowchart TD
  C["CLOSED: gọi và đếm lỗi"] -->|"lỗi vượt ngưỡng"| O["OPEN: từ chối ngay"]
  O -->|"hết thời gian chờ"| H["HALF_OPEN: vài lời gọi thử"]
  H -->|"thành công"| C
  H -->|"thất bại"| O
```

### Bulkhead và fallback
**Bulkhead** giới hạn số lời gọi đồng thời cho từng bên: SMS chậm chỉ chiếm tối đa 20 thread. **Fallback** chọn theo nghiệp vụ.

| Nghiệp vụ | Fallback |
| --- | --- |
| Thanh toán | Trả lỗi nhanh |
| Tỉ giá | Dữ liệu cũ từ cache |
| SMS, email | Nhà cung cấp dự phòng |
| Xuất hoá đơn | Đưa vào queue, xử lý sau |

### Ghi nhớ
- Client HTTP mặc định của Java chờ vô hạn.
- Resilience4j bọc Retry ngoài cùng, mỗi lần retry qua breaker.
- Virtual thread vẫn cần bulkhead: connection pool, bộ nhớ có hạn.
- `orTimeout` chỉ hoàn thành future, lời gọi bên dưới vẫn chạy.
### Điểm phỏng vấn
- Vì sao cần jitter? → Để hàng nghìn client không retry cùng lúc.
- Tạo giao dịch bị timeout, gửi lại không? → Chỉ khi có idempotency key, không thì hỏi trạng thái.
- Circuit breaker hoạt động thế nào? → CLOSED đếm lỗi, OPEN từ chối, HALF_OPEN thử.
### Lỗi thường gặp
- Đặt read timeout "30 giây cho chắc" thay vì theo p99.
- Retry ở gateway, service và client cùng lúc: retry storm.
- Hiện "thanh toán thành công" khi cổng timeout: đơn chưa thu tiền.
::::

## 1. Timeout: thứ đầu tiên phải có

**Ý chính:** không có timeout thì một lời gọi tới dịch vụ đang treo giữ thread mãi. Pool thread cạn dần và cả service ngừng phục vụ, kể cả API không liên quan.

Tomcat mặc định có 200 thread; bên thứ ba treo thì chúng bị giữ dần tới hết. Cần đặt riêng ba loại timeout:

| Timeout | Đo cái gì | Giá trị gợi ý |
| --- | --- | --- |
| **Connect timeout** | thiết lập kết nối TCP (và bắt tay TLS) | 1–2 giây: 2 giây không kết nối được thì thường là không được |
| **Read timeout** (hoặc timeout cả request) | chờ phản hồi | p99 thực tế của bên thứ ba cộng biên độ, không phải "30 giây cho chắc" |
| **Deadline** (timeout tổng của thao tác) | mọi lần gọi, gồm cả retry | nằm trong cam kết của API mình, ví dụ 3 giây |

Ở tầng TCP, connect timeout, connection refused và connection reset khác nhau thế nào có ở [Mạng máy tính cho backend](/posts/mang-may-tinh-cho-backend-tcp-dns-tls).

Giữa các service nội bộ, gRPC có sẵn deadline lan truyền qua từng hop, nên service phía sau biết còn bao nhiêu thời gian; xem [Giao tiếp đồng bộ: REST, gRPC, HTTP/2](/posts/giao-tiep-dong-bo-rest-grpc-http2).

```java
HttpClient http = HttpClient.newBuilder()
        .connectTimeout(Duration.ofSeconds(1))
        .build();

HttpRequest charge = HttpRequest.newBuilder(URI.create(base + "/charge"))
        .timeout(Duration.ofSeconds(2))                      // timeout cho request này
        .header("Idempotency-Key", "order-42-attempt-1")
        .POST(HttpRequest.BodyPublishers.ofString("{\"amount\":150000}"))
        .build();
// Gọi endpoint chậm 3 giây với timeout 500 ms: HttpTimeoutException sau khoảng 501 ms (đã chạy thử, JDK 21)
```

Timeout trên chuỗi `CompletableFuture` (`orTimeout`) chỉ hoàn thành future, còn lời gọi bên dưới vẫn chạy tiếp, nên timeout thật phải đặt ở client như trên; xem [bài CompletableFuture](/posts/completablefuture-va-lap-trinh-bat-dong-bo).

Với Spring 6.1+ và `RestClient`, truyền timeout qua request factory (phác thảo, chưa chạy):

```java
@Bean
RestClient paymentClient(RestClient.Builder builder) {
    var jdk = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(1)).build();
    var factory = new JdkClientHttpRequestFactory(jdk);
    factory.setReadTimeout(Duration.ofSeconds(3));
    return builder.baseUrl("https://pay.example.com").requestFactory(factory).build();
}
```

:::pitfall[Client HTTP mặc định của Java chờ vô hạn]{level=mid}
`HttpURLConnection` và `SimpleClientHttpRequestFactory` (factory mặc định của `RestTemplate` khi không có thư viện HTTP khác) có connect và read timeout bằng 0, tức không bao giờ hết hạn. `java.net.http.HttpClient` cũng không có timeout cho request nếu không gọi `.timeout(...)`. Nhiều SDK của nhà cung cấp bọc các client này và không đặt gì.

Mọi client gọi ra ngoài phải đặt connect và read timeout rõ ràng, review như một phần của tích hợp, và có test gọi một server giả lập chậm để chứng minh lời gọi bị cắt đúng hạn.
:::

## 2. Retry: chỉ khi an toàn, có backoff và jitter

**Ý chính:** retry cứu được lỗi thoáng qua nhưng cũng biến sự cố nhỏ thành lớn. Chỉ retry khi lỗi đáng retry, gửi lại an toàn, và có chờ giãn cách.

Lỗi thoáng qua là lỗi tự hết sau ít giây (mạng chập, 503 khi bên kia deploy). Ba câu hỏi trước khi retry:

1. **Lỗi này có đáng retry không?** Có: timeout, lỗi kết nối, 429, 502, 503, 504. Không: 400, 401, 403, 404, 422 (gửi lại y nguyên vẫn sai). 500 thì tuỳ, vì nhiều API trả 500 cho lỗi dữ liệu. Với 429, chờ theo header `Retry-After` nếu có; phía server sinh ra 429 thế nào ở [Rate limiting: năm thuật toán và token bucket trên Redis](/posts/rate-limiting-thuat-toan-va-redis).
2. **Gửi lại có an toàn không?** GET thì an toàn. POST tạo giao dịch chỉ an toàn khi bên kia hỗ trợ **idempotency key**: cùng key thì họ trả lại kết quả cũ thay vì tạo giao dịch thứ hai. Không có key thì timeout của lệnh chuyển tiền là trạng thái "không biết": hỏi trạng thái trước khi gửi lại. Cách thiết kế key có ở [bài idempotency](/posts/idempotency-trong-he-thong-phan-tan).
3. **Chờ bao lâu giữa các lần?** **Exponential backoff** (thời gian chờ nhân đôi sau mỗi lần) có trần, cộng **jitter** (chọn ngẫu nhiên thời gian chờ) để hàng nghìn client không retry cùng một lúc.

Ngược lại, phía mình nên deploy sao cho người gọi không thấy 503: readiness, graceful shutdown và rolling update ở [Chiến lược deploy](/posts/chien-luoc-deploy-rolling-blue-green-canary).

```java
static Result callWithRetry(HttpClient http, HttpRequest req, int maxAttempts,
                            Duration base, Duration cap) throws Exception {
    for (int attempt = 1; ; attempt++) {
        try {
            HttpResponse<String> r = http.send(req, HttpResponse.BodyHandlers.ofString());
            boolean retryable = r.statusCode() == 429 || r.statusCode() >= 500;
            if (!retryable || attempt == maxAttempts) return new Result(r.statusCode(), r.body());
        } catch (HttpTimeoutException e) {
            if (attempt == maxAttempts) throw e;
        }
        long ceiling = Math.min(cap.toMillis(), base.toMillis() * (1L << (attempt - 1)));
        Thread.sleep(ThreadLocalRandom.current().nextLong(ceiling + 1));   // full jitter
    }
}
```

::::deep[Kết quả chạy thử vòng retry và những gì production cần thêm]
Code Java trong bài (retry có jitter, circuit breaker tối giản) đã chạy thử với JDK 21 trên một server giả lập bằng `com.sun.net.httpserver`.

Server giả lập trả 503 cho hai lần đầu:

- Lần 1 lỗi, ngủ 60 ms (trần 100).
- Lần 2 lỗi, ngủ 133 ms (trần 200).
- Lần 3 thành công. Server nhận đúng một idempotency key cho cả ba lần.

Đây là bản tối giản để thấy cơ chế. Trong production thêm: tôn trọng header `Retry-After` của 429/503, deadline tổng, và metric số lần retry.
::::

:::pitfall[Retry ở nhiều tầng nhân số request lên theo cấp số nhân]{level=senior}
Gateway retry 3 lần, service A retry 3 lần khi gọi B, B retry 3 lần khi gọi nhà cung cấp. Nhà cung cấp chậm thì một request của người dùng thành 27 request tới họ, đúng lúc họ quá tải: "retry storm" (bão retry).

Quy tắc: chỉ retry ở **một** tầng, thường là tầng gần bên thứ ba nhất; tầng trên trả lỗi nhanh. Thêm **retry budget** (ví dụ retry không vượt 10% số request thành công trong cửa sổ gần nhất) và circuit breaker để ngừng retry khi bên kia rõ ràng đang chết. Muốn thấy retry storm trước khi nó xảy ra thật thì chạy stress test ([Performance test](/posts/performance-test-load-stress-soak)).
:::

Retry ngay trong request hay đẩy vào queue tuỳ người dùng có cần kết quả ngay không.

::::deep[Retry đồng bộ hay đẩy vào queue]
:::tradeoff[Retry đồng bộ trong request hay đẩy vào queue để thử lại sau]{level=senior}
- **Retry đồng bộ** (người dùng đang chờ): đơn giản, người dùng nhận kết quả cuối ngay. Nhưng mỗi lần chờ cộng vào latency, nên chỉ chịu được 1–2 lần retry ngắn trong deadline vài giây.
- **Đẩy vào queue** (người dùng nhận "đã tiếp nhận"): retry được lâu theo lịch dài (phút, giờ), có dead letter cho lần thất bại cuối, tải dồn không chạm request của người dùng. Đổi lại cần trạng thái trung gian, cách báo kết quả sau (webhook của mình, email, polling) và idempotency phía worker.

Quy tắc: thao tác cần kết quả ngay (thanh toán, kiểm tra tồn kho) retry ngắn đồng bộ rồi trả lỗi. Thao tác làm sau được (xuất hoá đơn, đẩy đơn vận chuyển, gửi thông báo) đưa vào queue.
:::
::::

## 3. Circuit breaker và bulkhead

**Ý chính:** khi bên thứ ba đã chết, circuit breaker ngừng gọi họ và từ chối ngay (fail fast) thay vì chờ timeout. Bulkhead giới hạn số lời gọi đồng thời tới từng bên, để một bên chậm không ăn hết tài nguyên chung.

Retry vào dịch vụ đã chết chỉ giữ thêm thread và làm bên kia khó hồi phục vì vẫn bị gọi dồn. **Circuit breaker** theo dõi tỉ lệ lỗi qua ba trạng thái:

- **CLOSED** (đóng mạch): cho gọi bình thường và đếm lỗi.
- **OPEN** (mở mạch): lỗi vượt ngưỡng thì từ chối ngay mọi lời gọi trong một khoảng thời gian.
- **HALF_OPEN** (nửa mở): hết thời gian chờ thì cho vài lời gọi thử; thành công thì đóng lại, thất bại thì mở tiếp.

Trong microservices, mọi lời gọi giữa service đều là "bên thứ ba" theo nghĩa này: một service chậm giữ thread của cả chuỗi phía trên, xem [Microservices: khi nào tách và tìm ranh giới service](/posts/microservices-ranh-gioi-service). Khi chuỗi đó đã sập trên production, thứ tự xử lý (giảm thiệt hại trước, rồi metric, log, trace) có ở [bài xử lý sự cố và postmortem](/posts/xu-ly-su-co-va-postmortem).

```mermaid
stateDiagram-v2
    [*] --> CLOSED
    CLOSED --> OPEN: tỉ lệ lỗi vượt ngưỡng
    OPEN --> HALF_OPEN: hết thời gian chờ
    HALF_OPEN --> CLOSED: lời gọi thử thành công
    HALF_OPEN --> OPEN: lời gọi thử thất bại
```

::::deep[Circuit breaker tối giản bằng Java (đã chạy thử)]
```java
static final class Breaker {
    enum State { CLOSED, OPEN, HALF_OPEN }
    private State state = State.CLOSED; private int failures; private Instant openedAt;
    private final int threshold; private final Duration openFor;
    Breaker(int threshold, Duration openFor) { this.threshold = threshold; this.openFor = openFor; }

    synchronized boolean allow() {
        if (state == State.OPEN && Instant.now().isAfter(openedAt.plus(openFor))) state = State.HALF_OPEN;
        return state != State.OPEN;
    }
    synchronized void success() { failures = 0; state = State.CLOSED; }
    synchronized void failure() {
        if (state == State.HALF_OPEN || ++failures >= threshold) { state = State.OPEN; openedAt = Instant.now(); }
    }
}
// Ngưỡng 3: lỗi lần 1, 2 vẫn CLOSED, lần 3 chuyển OPEN, lần 4, 5 bị từ chối ngay;
// sau thời gian chờ thì HALF_OPEN, một lời gọi thử thành công thì CLOSED (đã chạy thử)
```
::::

**Bulkhead** (vách ngăn, như các khoang kín trên tàu) giới hạn số lời gọi đồng thời tới từng bên thứ ba, bằng semaphore hoặc pool riêng. Nhà cung cấp SMS chậm chỉ chiếm tối đa 20 thread, không kéo theo luồng thanh toán. Với virtual thread (Java 21), thread không còn khan hiếm, nhưng bulkhead vẫn bảo vệ connection pool, bộ nhớ và chính bên thứ ba. Pool connection DB và pool của HTTP client (Apache HttpClient mặc định 5 connection mỗi host) mà bulkhead bảo vệ có ở [Connection pool và HikariCP](/posts/connection-pool-hikaricp).

Trong Spring Boot 3, dùng Resilience4j thay vì tự viết.

::::deep[Cấu hình Resilience4j trong Spring Boot 3 và thứ tự các lớp bọc]
Cấu hình dưới đây là phác thảo, chưa chạy.

```yaml
resilience4j:
  circuitbreaker:
    instances:
      sms:
        sliding-window-size: 50
        failure-rate-threshold: 50          # phần trăm
        slow-call-duration-threshold: 2s
        slow-call-rate-threshold: 80
        wait-duration-in-open-state: 30s
        permitted-number-of-calls-in-half-open-state: 5
  retry:
    instances:
      sms:
        max-attempts: 3
        wait-duration: 200ms
        enable-exponential-backoff: true
        enable-randomized-wait: true
  bulkhead:
    instances:
      sms:
        max-concurrent-calls: 20
```

```java
@CircuitBreaker(name = "sms", fallbackMethod = "sendViaBackupProvider")
@Retry(name = "sms")
@Bulkhead(name = "sms")
public SmsResult send(OtpMessage m) { return primary.send(m); }

SmsResult sendViaBackupProvider(OtpMessage m, Throwable cause) { return backup.send(m); }
```

:::til[Resilience4j bọc Retry ngoài cùng, nên mỗi lần retry đều đi qua circuit breaker]{level=senior}
Khi chồng `@Retry`, `@CircuitBreaker`, `@RateLimiter`, `@TimeLimiter`, `@Bulkhead` lên một method, thứ tự mặc định là Retry ngoài cùng, rồi CircuitBreaker, RateLimiter, TimeLimiter, Bulkhead trong cùng.

Hệ quả: breaker đếm mỗi lần retry như một lời gọi. Khi mạch đã mở, các lần retry bị từ chối ngay (`CallNotPermittedException`) thay vì đập tiếp vào dịch vụ đang chết. Đổi thứ tự bằng các thuộc tính `*-aspect-order`; đừng đổi khi chưa hiểu rõ, vì đặt breaker ngoài retry nghĩa là cả chuỗi retry chỉ tính là một lần lỗi.
:::
::::

:::tradeoff[Fallback khi bên thứ ba lỗi: trả lỗi, dùng dữ liệu cũ, chuyển nhà cung cấp hay đưa vào hàng đợi]{level=senior}
Không có fallback chung; chọn theo nghiệp vụ.

| Fallback | Hợp với | Cần thêm |
| --- | --- | --- |
| **Trả lỗi nhanh** (503 kèm thông báo rõ) | thanh toán, nơi đoán bừa nguy hiểm hơn từ chối | |
| **Dữ liệu cũ** từ cache | tỉ giá, phí vận chuyển ước tính | hiện kèm thời điểm cập nhật |
| **Nhà cung cấp dự phòng** | SMS, email | cùng interface, theo dõi chi phí |
| **Nhận và xử lý sau** qua queue | xuất hoá đơn, đẩy đơn vận chuyển | trạng thái "đang xử lý", cách báo kết quả sau |

Fallback sai chỗ còn tệ hơn không có: hiện "thanh toán thành công" khi cổng timeout là tạo ra đơn chưa thu tiền.
:::

## Bài tập

### Bài 1: Review một client gọi nhà cung cấp SMS

Một service gửi OTP dùng `new RestTemplate()` không cấu hình; khi gọi lỗi thì vòng lặp `for` gửi lại tối đa 5 lần ngay lập tức; gateway phía trước cũng retry 3 lần; nhà cung cấp SMS không hỗ trợ idempotency key. Chỉ ra vấn đề và đề xuất sửa.

::::deep[Lời giải bài 1]
1. `RestTemplate` mặc định không có timeout: một lần nhà cung cấp treo là cạn thread. Đặt connect 1 giây, read theo p99 của họ (ví dụ 3 giây).
2. Retry ngay lập tức, không backoff, không jitter: dồn tải vào lúc họ đang yếu. Dùng backoff có trần và jitter, tối đa 2–3 lần.
3. Retry ở hai tầng: 3 × 5 = 15 lời gọi cho một OTP. Bỏ retry ở gateway cho endpoint này.
4. Không có idempotency key nên lần timeout có thể đã gửi tin, người dùng nhận nhiều OTP. Với OTP, gửi trùng ít hại hơn không gửi, nhưng nên giới hạn và chỉ retry khi lỗi kết nối (chắc chắn chưa gửi), không retry khi read timeout.
5. Thêm circuit breaker với nhà cung cấp dự phòng làm fallback, bulkhead riêng cho SMS, và metric tỉ lệ gửi thành công.
::::

## Ghi nhớ

- Kể được ba loại timeout, mỗi loại đặt theo gì, và vì sao client mặc định của Java nguy hiểm.
- Biết lỗi nào retry, lỗi nào không, và khi nào gửi lại một POST là an toàn.
- Giải thích được vì sao cần jitter và vì sao retry ở nhiều tầng gây retry storm.
- Vẽ được ba trạng thái của circuit breaker và nói được bulkhead bảo vệ cái gì khi đã có virtual thread.
- Chọn được fallback cho thanh toán, tỉ giá, SMS và xuất hoá đơn.

## Câu hỏi phỏng vấn

### Junior

:::interview[Vì sao mọi lời gọi ra ngoài phải có timeout?]{level=junior}
**Vì không có timeout, một dịch vụ đang treo giữ thread mãi, và pool thread cạn làm cả service ngừng phục vụ.**

Pool thread của server có hạn (Tomcat mặc định 200), nên vài phút sau cả API không liên quan cũng chết. Đặt connect timeout ngắn (1–2 giây), read timeout theo p99 của bên kia, và deadline tổng cho cả các lần retry.
:::

:::interview[Lỗi nào nên retry, lỗi nào không?]{level=junior}
**Retry lỗi thoáng qua (timeout, lỗi kết nối, 429, 502, 503, 504); không retry lỗi do chính request (400, 401, 403, 404, 422).**

Tôn trọng `Retry-After` nếu có. Lỗi do request thì gửi lại y nguyên vẫn sai. Và chỉ retry thao tác ghi khi chắc chắn idempotent, thường nhờ idempotency key.
:::

### Mid

:::interview[Exponential backoff và jitter là gì, vì sao cần jitter?]{level=mid}
**Backoff tăng thời gian chờ theo cấp số nhân có trần; jitter chọn ngẫu nhiên thời gian chờ để các client không retry cùng lúc.**

Backoff (100 ms, 200, 400...) cho bên kia thời gian hồi phục. Không có jitter, hàng nghìn client lỗi cùng lúc sẽ retry cùng lúc, tạo các đợt tải đồng bộ đập vào dịch vụ đang yếu. Full jitter (ngẫu nhiên từ 0 tới trần) trải đều tải tốt nhất.
:::

:::interview[Circuit breaker hoạt động thế nào?]{level=mid}
**Ba trạng thái: CLOSED đếm lỗi, OPEN từ chối ngay khi lỗi vượt ngưỡng, HALF_OPEN cho vài lời gọi thử để quyết định đóng lại hay mở tiếp.**

CLOSED đếm lỗi thường theo tỉ lệ trong một cửa sổ trượt, gồm cả lời gọi chậm. OPEN giữ trong một khoảng thời gian, mọi lời gọi đi thẳng vào fallback. Lợi ích: fail fast thay vì chờ timeout, và bên kia có thời gian hồi phục.
:::

:::interview[Bulkhead là gì? Có virtual thread rồi thì còn cần không?]{level=mid}
**Bulkhead giới hạn số lời gọi đồng thời tới từng dependency; vẫn cần với virtual thread, vì tài nguyên khác ngoài thread vẫn hữu hạn.**

Dùng semaphore hoặc pool riêng, để một nhà cung cấp chậm chỉ chiếm phần của nó, không ăn hết pool chung. Virtual thread làm thread rẻ, nhưng connection pool HTTP, bộ nhớ cho request đang chờ, quota và sức chịu của bên thứ ba vẫn có hạn. Thường dùng dạng semaphore thay vì thread pool riêng.
:::

### Senior

:::interview[Một nhà cung cấp chậm đi 10 lần làm sập cả hệ thống của bạn. Phân tích và sửa.]{level=senior}
**Nguyên nhân là chuỗi: timeout dài giữ tài nguyên, retry nhiều tầng nhân tải, rồi sự cố lan sang cả hệ thống. Sửa bằng timeout, retry một tầng, circuit breaker, bulkhead và fallback.**

Chuỗi thường gặp: không có timeout hoặc timeout quá dài, thread và connection pool bị giữ, retry ở nhiều tầng nhân tải, request của người dùng xếp hàng, health check cũng chậm, instance bị restart, tải dồn sang instance còn lại.

Sửa:

- Timeout theo p99 và deadline tổng.
- Retry ở một tầng với jitter và retry budget.
- Circuit breaker tính cả lời gọi chậm; bulkhead riêng cho nhà cung cấp đó.
- Fallback theo nghiệp vụ; đưa lời gọi không cần đồng bộ vào queue.
- Metric và cảnh báo latency theo từng nhà cung cấp.
:::

:::interview[Gọi API tạo giao dịch bị timeout. Bạn có gửi lại không?]{level=senior}
**Chỉ gửi lại khi có idempotency key; không có thì hỏi trạng thái trước, vì timeout nghĩa là "không biết", bên kia có thể đã tạo giao dịch.**

Có key thì gửi lại với cùng key, bên kia trả kết quả cũ thay vì tạo cái mới. Không có key thì không gửi lại mù: hỏi trạng thái theo mã tham chiếu của mình, đánh dấu bản ghi là `UNKNOWN` và để job đối soát giải quyết. Lỗi kết nối trước khi gửi được request (connect timeout) thì retry an toàn hơn read timeout.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| connect timeout | /kəˈnekt ˈtaɪm.aʊt/ | thời gian chờ kết nối | "We set a one-second connect timeout on every outbound client." |
| exponential backoff | /ˌek.spoʊˈnen.ʃəl ˈbæk.ɔːf/ | chờ tăng theo cấp số nhân | "We retry with exponential backoff capped at two seconds." |
| jitter | /ˈdʒɪt̬.ɚ/ | độ ngẫu nhiên thêm vào thời gian chờ | "Jitter spreads retries out so clients don't hit the provider in lockstep." |
| retry storm | /ˈriː.traɪ stɔːrm/ | bão retry | "Retrying at every layer turned a slowdown into a retry storm." |
| idempotency key | /ˌaɪ.dəmˈpoʊ.tən.si kiː/ | khoá idempotent | "We resend the payment with the same idempotency key." |
| circuit breaker | /ˈsɝː.kɪt ˈbreɪ.kɚ/ | cầu dao ngắt mạch | "The circuit breaker opens once half of the calls fail." |
| bulkhead | /ˈbʌlk.hed/ | vách ngăn tài nguyên | "A bulkhead caps concurrent SMS calls at twenty." |
| fallback | /ˈfɔːl.bæk/ | phương án dự phòng | "For SMS the fallback is a secondary provider." |

---

Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
