---
title: "Timeout, retry, circuit breaker và bulkhead khi gọi bên thứ ba"
description: "Nhà cung cấp SMS treo hai phút, và API thanh toán của bạn cũng chết theo dù không gửi tin nào. Bài này đi từ timeout, thử lại cho an toàn, tới lúc nên ngừng gọi hẳn và trả gì cho khách, dùng Java và Resilience4j."
date: 2026-11-18
area: system-design
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [timeout, retry-backoff, circuit-breaker, bulkhead, resilience4j]
---

> Cụm bài **Tích hợp bên thứ ba**: [1. Chọn nhà cung cấp, webhook và anti-corruption layer](/posts/tich-hop-api-ben-thu-ba) · **2. Timeout, retry, circuit breaker và bulkhead**

:::summary
Lời gọi ra ngoài nào cũng phải có giới hạn chờ, vì client HTTP của Java mặc định chờ mãi. Chỉ thử lại những lỗi thoáng qua, ở một tầng duy nhất, và lệnh ghi thì phải kèm idempotency key. Khi bên kia lỗi liên tục thì ngừng gọi một lúc, và giới hạn số lời gọi cho từng đối tác để một bên chậm không chiếm hết thread.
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

Nhà cung cấp SMS bị treo, mỗi lời gọi mất hai phút mới lỗi. Code gửi OTP dùng một `RestTemplate` tạo bằng `new`, không đặt timeout. Mỗi khách đăng nhập giữ một thread của Tomcat đứng chờ, và chỉ vài phút sau, cả 200 thread đều đang chờ SMS. Lúc này API thanh toán cũng không trả lời được nữa, dù nó chẳng gửi tin nhắn nào.

## Không chờ mãi

Client HTTP có sẵn của Java không đặt giới hạn nào cho bạn. `RestTemplate` cũ hay `RestClient` mới cũng vậy nếu bạn không cấu hình. Có ba con số cần tự đặt.

Thời gian kết nối thì ngắn, 1 tới 2 giây, vì máy còn sống sẽ nhận kết nối rất nhanh. Thời gian chờ trả lời thì lấy theo p99 đo được của bên kia, cộng thêm một ít. Đừng đặt 30 giây cho chắc, vì đó chính là 30 giây mỗi thread bị giữ. Con số thứ ba hay bị quên nhất: tổng thời gian cho cả việc, tính luôn những lần thử lại. API của bạn hứa trả lời trong 3 giây thì mọi thứ bên trong phải vừa trong 3 giây đó.

```java
HttpClient http = HttpClient.newBuilder()
        .connectTimeout(Duration.ofSeconds(1))
        .build();
HttpRequest req = HttpRequest.newBuilder(URI.create(url))
        .timeout(Duration.ofSeconds(3))                    // read timeout: thiếu là chờ vô hạn
        .header("Idempotency-Key", key)                    // cùng key cho mọi lần thử
        .POST(body).build();

long sleep = ThreadLocalRandom.current().nextLong(         // full jitter
        Math.min(capMs, baseMs << attempt));
// server giả lập trả 503 hai lần: lần 1 ngủ 60 ms, lần 2 ngủ 133 ms, lần 3 thành công,
// server nhận đúng một idempotency key cho cả ba lần
```

Trên Java 25, `timeout` của `HttpRequest` chỉ tính tới lúc nhận xong header. Bên kia gửi header rồi nhỏ giọt phần body thì nó không cắt, từ Java 26 mới tính cả body. Nhiều SDK của đối tác giấu client ở trong và cũng không đặt timeout, nên khi tích hợp hãy tìm xem chỗ chỉnh nằm ở đâu.

## Thử lại mà không làm bên kia gục hẳn

Hết giờ, mất kết nối, 429, 502, 503, 504 là những lỗi lát nữa có thể hết, đáng thử lại. Còn 400, 401, 404, 422 thì gửi bao nhiêu lần cũng ra kết quả cũ.

Với lệnh ghi thì khó hơn. Hết giờ chờ không cho bạn biết bên kia đã làm xong hay chưa, gửi lại có thể thành trừ tiền hai lần. Vì vậy đoạn code trên gửi cùng một `Idempotency-Key` cho mọi lần thử, để bên nhận nhận ra và trả lại kết quả cũ. Đối tác không hỗ trợ key thì hỏi trạng thái giao dịch trước, rồi mới quyết định gửi tiếp.

Giữa các lần thử, chờ lâu dần và cộng yếu tố ngẫu nhiên. Đối tác vừa sống lại mà một nghìn client cùng thử lại đúng giây thứ hai thì họ lại chết.

Cuối cùng, chỉ một tầng được thử lại. Client, gateway và service mỗi nơi thử 3 lần thì một cú bấm thành 27 lời gọi, đúng lúc bên kia đang yếu nhất. Mình để việc này ở service gọi trực tiếp, vì chỉ nó biết lệnh nào gửi lại được.

## Khi biết chắc là sẽ lỗi

Đối tác đã chết mười phút mà mỗi request vẫn chờ đủ 3 giây rồi mới báo lỗi thì phí cả hai bên. Circuit breaker đếm tỉ lệ lỗi gần đây, quá ngưỡng thì từ chối ngay mà không gọi nữa. Sau một khoảng nghỉ nó cho vài lời gọi đi thử, ổn thì mở lại bình thường.

```mermaid
stateDiagram-v2
    [*] --> CLOSED
    CLOSED --> OPEN: tỉ lệ lỗi vượt ngưỡng
    OPEN --> HALF_OPEN: hết thời gian chờ
    HALF_OPEN --> CLOSED: gọi thử thành công
    HALF_OPEN --> OPEN: gọi thử thất bại
```

Breaker chỉ có tác dụng sau khi đã thấy đủ lỗi. Trong lúc đó, thứ giữ cho API thanh toán còn sống là bulkhead: mỗi đối tác chỉ được chiếm một số lời gọi cùng lúc, ví dụ 20 cho SMS. SMS treo thì 20 thread đứng chờ, 180 thread còn lại vẫn phục vụ.

Trên Spring Boot 4, thêm `resilience4j-spring-boot4` rồi gắn `@CircuitBreaker`, `@Retry`, `@Bulkhead`. Mặc định `@Retry` bọc ngoài cùng nên lần thử nào cũng đi qua breaker. Spring Framework 7 đã có sẵn `@Retryable` và `@ConcurrencyLimit`, nếu bạn chỉ cần thử lại và giới hạn số lời gọi thì chưa phải thêm thư viện. Breaker thì nó chưa có.

## Khách thấy gì lúc đó

Phần này nên hỏi người làm nghiệp vụ. SMS và email có thể chuyển sang nhà cung cấp dự phòng, với điều kiện đường dự phòng đó đã được chạy thử. Tỉ giá hay phí ship ước tính thì hiện số cũ trong cache kèm giờ cập nhật.

Thanh toán thì báo lỗi rõ ràng, hoặc "đang xử lý" nếu chưa biết kết quả. Đừng bao giờ báo thành công khi cổng hết giờ trả lời, vì bạn sẽ giao hàng cho một đơn chưa ai trả tiền.

## Bài tập

### Bài 1: Client gửi OTP

Service OTP dùng `new RestTemplate()`. Lỗi thì một vòng `for` gửi lại ngay, tối đa 5 lần. Gateway phía trước cũng thử lại 3 lần. Nhà cung cấp không hỗ trợ idempotency key. Bạn sửa những gì?

::::deep[Lời giải Bài 1]
1. Đặt timeout: kết nối 1 giây, chờ trả lời theo p99 của họ.
2. Bỏ thử lại ở gateway cho endpoint này. Hiện giờ một OTP có thể thành 3 × 5 = 15 lời gọi.
3. Chỉ thử lại khi không kết nối được, vì lúc đó chắc chắn tin chưa gửi. Hết giờ chờ trả lời thì tin có thể đã đi rồi, gửi lại là khách nhận hai mã.
4. Chờ giữa các lần, có yếu tố ngẫu nhiên, và giảm xuống 2 tới 3 lần.
5. Thêm circuit breaker chuyển sang nhà cung cấp dự phòng, và bulkhead riêng cho SMS.
::::

### Bài 2: Breaker cứ mở lại

Cổng thanh toán đã hồi phục mà circuit breaker vẫn mở, thử một lần rồi lại mở. Cấu hình: ngưỡng 50% trên 10 lời gọi gần nhất, nghỉ 60 giây, cho 1 lời gọi đi thử, chờ trả lời tối đa 500 ms. p99 của cổng là 900 ms. Vì sao?

::::deep[Lời giải Bài 2]
Giới hạn 500 ms thấp hơn p99 900 ms, nên ngay lúc bình thường đã có hơn 1% lời gọi bị cắt. Sau sự cố cổng còn hơi chậm, phần lớn sẽ bị cắt. Chỉ có một lời gọi đi thử, nó rơi đúng vào nhóm chậm là breaker mở thêm 60 giây nữa.

Sửa: chờ trả lời khoảng 1,5 giây, cho 5 lời gọi đi thử, và xét trên nhiều lời gọi hơn để vài lỗi lẻ không lật trạng thái. Đo tỉ lệ hết giờ trước và sau khi sửa.
::::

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
