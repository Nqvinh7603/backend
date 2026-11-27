---
title: "Timeout, retry, circuit breaker và bulkhead khi gọi bên thứ ba"
description: "Giữ cho một bên thứ ba chậm hoặc chết không kéo sập hệ thống: ba loại timeout, retry an toàn với idempotency key, backoff và jitter, retry storm, circuit breaker, bulkhead, fallback theo nghiệp vụ và Resilience4j trong Spring Boot 3."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [timeout, retry-backoff, circuit-breaker, bulkhead, resilience4j]
---

> Cụm bài **Tích hợp bên thứ ba**: [1. Chọn nhà cung cấp, webhook và anti-corruption layer](/posts/tich-hop-api-ben-thu-ba) · **2. Timeout, retry, circuit breaker và bulkhead**

Một bên thứ ba chậm đi mười lần giờ cao điểm là đủ sập hệ thống không phòng bị: thread bị giữ, retry ở mọi tầng nhân tải lên. Bài này là phần "phòng thủ" khi gọi ra ngoài: timeout, retry, circuit breaker, bulkhead, fallback và cấu hình trong Spring Boot 3. Chọn nhà cung cấp và webhook ở [phần 1](/posts/tich-hop-api-ben-thu-ba).

:::summary
- Ba timeout: connect (1–2 giây), read (theo p99 bên kia), deadline tổng gồm cả retry.
- Client HTTP mặc định của Java (`HttpURLConnection`, `RestTemplate` không cấu hình) chờ vô hạn.
- Chỉ retry lỗi thoáng qua (timeout, 429, 502–504); thao tác ghi cần idempotency key.
- Exponential backoff có giới hạn trên cộng jitter, để client không retry cùng lúc.
- Bẫy số 1: retry nhiều tầng nhân tải (3 × 3 × 3 = 27); chỉ retry ở **một** tầng.
- Circuit breaker từ chối ngay khi lỗi vượt ngưỡng; bulkhead giới hạn lời gọi đồng thời mỗi bên.
- Fallback theo nghiệp vụ: thanh toán trả lỗi, tỉ giá dùng dữ liệu cũ, SMS đổi nhà cung cấp.

**Hình dung:** cầu dao điện: thiết bị chập thì cầu dao ngắt, mỗi phòng có cầu dao riêng (bulkhead) nên một phòng chập không làm cả nhà mất điện.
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
**Exponential backoff** nhân đôi thời gian chờ tới một mức tối đa; **jitter** chọn ngẫu nhiên để client không retry cùng lúc. Retry ba tầng, mỗi tầng 3 lần: 3 × 3 × 3 = 27 request.

```java
long ceiling = Math.min(cap.toMillis(),
    base.toMillis() * (1L << (attempt - 1)));
// full jitter: ngẫu nhiên từ 0 tới mức tối đa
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

**Ý chính:** không có timeout, một dịch vụ treo giữ thread mãi tới khi cả service ngừng phục vụ.

| Timeout | Đo cái gì | Giá trị gợi ý |
| --- | --- | --- |
| **Connect timeout** | Kết nối TCP và bắt tay TLS | 1–2 giây |
| **Read timeout** | Chờ phản hồi | p99 thực tế của bên kia + biên độ |
| **Deadline** | Mọi lần gọi, gồm retry | Trong cam kết API của mình, ví dụ 3 giây |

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

:::pitfall[Client HTTP mặc định của Java chờ vô hạn]{level=mid}
`HttpURLConnection` và `SimpleClientHttpRequestFactory` (mặc định của `RestTemplate`) có timeout bằng 0, tức không bao giờ hết hạn; `java.net.http.HttpClient` cũng vậy nếu không gọi `.timeout(...)`.

Mọi client gọi ra ngoài phải đặt connect và read timeout rõ ràng, có test với server giả lập chậm.
:::

::::deep[Timeout ở tầng mạng, gRPC, CompletableFuture và RestClient]
- Tomcat mặc định có 200 thread; bên thứ ba treo thì chúng bị giữ dần tới hết, kể cả API không liên quan cũng ngừng.
- Connect: 2 giây không kết nối được thì thường là không được. Read: theo p99, không phải "30 giây cho chắc".
- Connect timeout, connection refused và connection reset khác nhau ở tầng TCP: [Mạng máy tính cho backend](/posts/mang-may-tinh-cho-backend-tcp-dns-tls).
- Giữa service nội bộ, gRPC có deadline lan truyền qua từng hop, nên service phía sau biết còn bao nhiêu thời gian: [Giao tiếp đồng bộ: REST, gRPC, HTTP/2](/posts/giao-tiep-dong-bo-rest-grpc-http2).
- `orTimeout` trên `CompletableFuture` chỉ hoàn thành future, lời gọi bên dưới vẫn chạy; timeout thật đặt ở client ([bài CompletableFuture](/posts/completablefuture-va-lap-trinh-bat-dong-bo)).
- `SimpleClientHttpRequestFactory` là factory mặc định của `RestTemplate` khi không có thư viện HTTP khác. Nhiều SDK của nhà cung cấp bọc các client này và không đặt gì; review timeout như một phần của tích hợp.

Spring 6.1+ với `RestClient`, truyền timeout qua request factory (phác thảo, chưa chạy):

```java
@Bean
RestClient paymentClient(RestClient.Builder builder) {
    var jdk = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(1)).build();
    var factory = new JdkClientHttpRequestFactory(jdk);
    factory.setReadTimeout(Duration.ofSeconds(3));
    return builder.baseUrl("https://pay.example.com").requestFactory(factory).build();
}
```
::::

## 2. Retry: chỉ khi an toàn, có backoff và jitter

**Ý chính:** retry cứu lỗi thoáng qua nhưng cũng biến sự cố nhỏ thành lớn.

| Câu hỏi trước khi retry | Trả lời |
| --- | --- |
| Lỗi có đáng retry? | Có: timeout, lỗi kết nối, 429, 502, 503, 504. Không: 400, 401, 403, 404, 422. 500 thì tuỳ |
| Gửi lại có an toàn? | GET an toàn; POST chỉ khi có **idempotency key** ([bài idempotency](/posts/idempotency-trong-he-thong-phan-tan)). Không có key: hỏi trạng thái trước |
| Chờ bao lâu? | **Exponential backoff** có giới hạn trên + **jitter** ngẫu nhiên |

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

:::pitfall[Retry ở nhiều tầng nhân số request lên theo cấp số nhân]{level=senior}
Gateway, service A, service B mỗi tầng retry 3 lần: một request thành 27 request đúng lúc nhà cung cấp quá tải. Chỉ retry ở **một** tầng, gần bên thứ ba nhất.
:::

::::deep[Chi tiết retry: lỗi thoáng qua, retry budget và kết quả chạy thử]
- Lỗi thoáng qua tự hết sau ít giây (mạng chập, 503 khi bên kia deploy). 400–422 gửi lại y nguyên vẫn sai; 500 tuỳ vì nhiều API trả 500 cho lỗi dữ liệu.
- 429: chờ theo header `Retry-After` nếu có; phía server sinh 429 thế nào ở [Rate limiting: năm thuật toán và token bucket trên Redis](/posts/rate-limiting-thuat-toan-va-redis).
- Idempotency key: cùng key thì bên kia trả kết quả cũ thay vì tạo giao dịch thứ hai. Không có key, timeout của lệnh chuyển tiền là trạng thái "không biết".
- Backoff nhân đôi thời gian chờ sau mỗi lần; jitter để hàng nghìn client không retry cùng một lúc.
- Phía mình deploy sao cho người gọi không thấy 503: readiness, graceful shutdown, rolling update ở [Chiến lược deploy](/posts/chien-luoc-deploy-rolling-blue-green-canary).
- Retry storm (bão retry): tầng trên trả lỗi nhanh. Thêm **retry budget** (ví dụ retry không vượt 10% số request thành công trong cửa sổ gần nhất) và circuit breaker để ngừng khi bên kia rõ ràng đang chết. Thấy retry storm trước bằng stress test ([Performance test](/posts/performance-test-load-stress-soak)).
- Chạy thử (JDK 21, server giả lập bằng `com.sun.net.httpserver`, trả 503 hai lần đầu): lần 1 lỗi ngủ 60 ms (tối đa 100), lần 2 lỗi ngủ 133 ms (tối đa 200), lần 3 thành công; server nhận đúng một idempotency key cho cả ba lần. Code circuit breaker tối giản cũng chạy thử như vậy.
- Production thêm: tôn trọng `Retry-After` của 429/503, deadline tổng, metric số lần retry.

:::tradeoff[Retry đồng bộ trong request hay đẩy vào queue để thử lại sau]{level=senior}
- **Retry đồng bộ** (người dùng đang chờ): đơn giản, người dùng nhận kết quả cuối ngay. Nhưng mỗi lần chờ cộng vào latency, nên chỉ chịu được 1–2 lần retry ngắn trong deadline vài giây.
- **Đẩy vào queue** (người dùng nhận "đã tiếp nhận"): retry được lâu theo lịch dài (phút, giờ), có dead letter cho lần thất bại cuối, tải dồn không chạm request của người dùng. Đổi lại cần trạng thái trung gian, cách báo kết quả sau (webhook của mình, email, polling) và idempotency phía worker.

Quy tắc: thao tác cần kết quả ngay (thanh toán, kiểm tra tồn kho) retry ngắn đồng bộ rồi trả lỗi. Thao tác làm sau được (xuất hoá đơn, đẩy đơn vận chuyển, gửi thông báo) đưa vào queue.
:::
::::

## 3. Circuit breaker và bulkhead

**Ý chính:** breaker ngừng gọi bên đã chết (fail fast); bulkhead giới hạn lời gọi đồng thời mỗi bên.

| Trạng thái | Hành vi |
| --- | --- |
| **CLOSED** | Gọi bình thường, đếm lỗi |
| **OPEN** | Lỗi vượt ngưỡng: từ chối ngay trong một khoảng thời gian |
| **HALF_OPEN** | Hết thời gian chờ: vài lời gọi thử; thành công thì đóng, thất bại thì mở lại |

```mermaid
stateDiagram-v2
    [*] --> CLOSED
    CLOSED --> OPEN: tỉ lệ lỗi vượt ngưỡng
    OPEN --> HALF_OPEN: hết thời gian chờ
    HALF_OPEN --> CLOSED: lời gọi thử thành công
    HALF_OPEN --> OPEN: lời gọi thử thất bại
```

**Bulkhead** (semaphore hoặc pool riêng): SMS chậm chỉ chiếm tối đa 20 thread, không kéo theo thanh toán. Virtual thread (Java 21) vẫn cần bulkhead để bảo vệ connection pool, bộ nhớ và chính bên thứ ba.

:::tradeoff[Fallback khi bên thứ ba lỗi: trả lỗi, dùng dữ liệu cũ, chuyển nhà cung cấp hay đưa vào hàng đợi]{level=senior}
| Fallback | Hợp với | Cần thêm |
| --- | --- | --- |
| **Trả lỗi nhanh** (503 kèm thông báo rõ) | thanh toán | |
| **Dữ liệu cũ** từ cache | tỉ giá, phí vận chuyển ước tính | hiện thời điểm cập nhật |
| **Nhà cung cấp dự phòng** | SMS, email | cùng interface, theo dõi chi phí |
| **Xử lý sau** qua queue | xuất hoá đơn, đẩy đơn vận chuyển | trạng thái "đang xử lý", báo kết quả sau |

Fallback sai còn tệ hơn không có: hiện "thanh toán thành công" khi cổng timeout là đơn chưa thu tiền.
:::

::::deep[Circuit breaker tối giản bằng Java (đã chạy thử) và bối cảnh]
Retry vào dịch vụ đã chết chỉ giữ thêm thread và làm bên kia khó hồi phục vì vẫn bị gọi dồn. Trong microservices, mọi lời gọi giữa service đều là "bên thứ ba" theo nghĩa này: [Microservices: khi nào tách và tìm ranh giới service](/posts/microservices-ranh-gioi-service). Khi chuỗi đã sập trên production, thứ tự xử lý (giảm thiệt hại trước, rồi metric, log, trace) ở [bài xử lý sự cố và postmortem](/posts/xu-ly-su-co-va-postmortem).

Bulkhead nghĩa là vách ngăn, như các khoang kín trên tàu. Pool connection DB và pool của HTTP client (Apache HttpClient mặc định 5 connection mỗi host) ở [Connection pool và HikariCP](/posts/connection-pool-hikaricp). Thanh toán trả lỗi vì đoán bừa nguy hiểm hơn từ chối; không có fallback chung.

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

::::deep[Cấu hình Resilience4j trong Spring Boot 3 và thứ tự các lớp bọc]
Trong Spring Boot 3, dùng Resilience4j thay vì tự viết. Cấu hình dưới đây là phác thảo, chưa chạy.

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

## Bài tập

### Bài 1: Review một client gọi nhà cung cấp SMS

Một service gửi OTP dùng `new RestTemplate()` không cấu hình; khi gọi lỗi thì vòng lặp `for` gửi lại tối đa 5 lần ngay lập tức; gateway phía trước cũng retry 3 lần; nhà cung cấp SMS không hỗ trợ idempotency key. Chỉ ra vấn đề và đề xuất sửa.

::::deep[Lời giải bài 1]
1. `RestTemplate` mặc định không có timeout: một lần nhà cung cấp treo là cạn thread. Đặt connect 1 giây, read theo p99 của họ (ví dụ 3 giây).
2. Retry ngay lập tức, không backoff, không jitter: dồn tải vào lúc họ đang yếu. Dùng backoff có giới hạn trên và jitter, tối đa 2–3 lần.
3. Retry ở hai tầng: 3 × 5 = 15 lời gọi cho một OTP. Bỏ retry ở gateway cho endpoint này.
4. Không có idempotency key nên lần timeout có thể đã gửi tin, người dùng nhận nhiều OTP. Với OTP, gửi trùng ít hại hơn không gửi, nhưng nên giới hạn và chỉ retry khi lỗi kết nối (chắc chắn chưa gửi), không retry khi read timeout.
5. Thêm circuit breaker với nhà cung cấp dự phòng làm fallback, bulkhead riêng cho SMS, và metric tỉ lệ gửi thành công.
::::

## Ghi nhớ

- [ ] Ba loại timeout, mỗi loại đặt theo gì; client mặc định của Java chờ vô hạn.
- [ ] Lỗi nào retry, lỗi nào không; POST chỉ gửi lại khi có idempotency key.
- [ ] Vì sao cần jitter; retry nhiều tầng gây retry storm.
- [ ] Ba trạng thái circuit breaker: CLOSED, OPEN, HALF_OPEN.
- [ ] Bulkhead vẫn cần khi có virtual thread.
- [ ] Fallback cho thanh toán, tỉ giá, SMS, xuất hoá đơn.

Đọc thêm cho thời AI: [Gọi LLM từ backend: timeout, retry, streaming và fallback](/posts/goi-llm-tu-backend), cùng cách bọc áp cho lời gọi LLM.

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
