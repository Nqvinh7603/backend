---
title: "Timeout, retry, circuit breaker và bulkhead khi gọi bên thứ ba"
description: "Giữ cho một bên thứ ba chậm hoặc chết không kéo sập hệ thống: ba loại timeout, retry an toàn với idempotency key, backoff và jitter, retry storm, circuit breaker, bulkhead, fallback theo nghiệp vụ và Resilience4j trong Spring Boot 3."
date: 2026-11-18
area: system-design
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [timeout, retry-backoff, circuit-breaker, bulkhead, resilience4j]
---

> Cụm bài **Tích hợp bên thứ ba**: [1. Chọn nhà cung cấp, webhook và anti-corruption layer](/posts/tich-hop-api-ben-thu-ba) · **2. Timeout, retry, circuit breaker và bulkhead**

Một bên thứ ba chậm đi mười lần giờ cao điểm là đủ sập hệ thống không phòng bị: thread bị giữ, retry ở mọi tầng nhân tải lên. Bài này là phần "phòng thủ" khi gọi ra ngoài: timeout, retry, circuit breaker, bulkhead, fallback và cấu hình trong Spring Boot 3. Chọn nhà cung cấp và webhook ở [phần 1](/posts/tich-hop-api-ben-thu-ba).

:::summary
```mermaid
stateDiagram-v2
    [*] --> CLOSED
    CLOSED --> OPEN: tỉ lệ lỗi vượt ngưỡng
    OPEN --> HALF_OPEN: hết thời gian chờ
    HALF_OPEN --> CLOSED: gọi thử thành công
    HALF_OPEN --> OPEN: gọi thử thất bại
```

- Ba timeout: **connect** (1–2 giây), **read** (theo p99 bên kia), **deadline** tổng gồm cả retry.
- Client HTTP mặc định của Java (`HttpURLConnection`, `RestTemplate` không cấu hình) **chờ vô hạn**.
- Chỉ retry lỗi thoáng qua (timeout, 429, 502–504); thao tác ghi cần **idempotency key**; backoff có jitter.
- Retry nhiều tầng nhân tải (3 × 3 × 3 = 27): chỉ retry ở **một** tầng.
- **Circuit breaker** từ chối ngay khi lỗi vượt ngưỡng; **bulkhead** giới hạn lời gọi đồng thời mỗi bên.

**Đọc tiếp nếu:** service của bạn từng "treo theo" khi API ngoài chậm.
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

## 1. Vấn đề

Nhà cung cấp SMS treo 2 phút. `RestTemplate` không cấu hình timeout nên 200/200 thread Tomcat lần lượt bị giữ. Cả service ngừng phục vụ, kể cả **API thanh toán không liên quan gì tới SMS**.

## 2. Ý chính

Như cầu dao điện: mỗi phòng có cầu dao riêng (bulkhead), một phòng chập không làm cả nhà mất điện.

| Timeout | Đo cái gì | Giá trị gợi ý |
| --- | --- | --- |
| **Connect** | kết nối TCP và handshake TLS | 1–2 giây |
| **Read** | chờ phản hồi | p99 thực tế của bên kia + biên độ, không phải "30 giây cho chắc" |
| **Deadline** | mọi lần gọi, gồm retry | trong cam kết API của mình, ví dụ 3 giây |

### 2.1 Retry khi nào?

| Câu hỏi | Trả lời |
| --- | --- |
| Lỗi có đáng retry? | có: timeout, lỗi kết nối, 429, 502, 503, 504; không: 400, 401, 403, 404, 422 |
| Gửi lại có an toàn? | GET an toàn; POST chỉ khi có idempotency key; không có key thì hỏi trạng thái trước |
| Chờ bao lâu? | exponential backoff có giới hạn trên + jitter; 429 thì theo `Retry-After` |

Thêm **retry budget** (~10% số request) để retry không thành bão.

### 2.2 Fallback theo nghiệp vụ

| Fallback | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Trả lỗi nhanh (503 rõ ràng) | thanh toán | |
| Dữ liệu cũ từ cache | tỉ giá, phí ship ước tính | số liệu phải đúng tới từng đồng |
| Nhà cung cấp dự phòng | SMS, email | hai bên khác hành vi mà chưa test |

Fallback sai còn tệ hơn không có: báo "thanh toán thành công" khi cổng timeout.

## 3. Trong Java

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

Trong Spring Boot dùng Resilience4j: `@CircuitBreaker(name = "sms", fallbackMethod = "sendViaBackup")`, `@Retry`, `@Bulkhead`. Mặc định Retry bọc ngoài cùng nên mỗi lần thử đều qua circuit breaker.

::::deep[Timeout ở chỗ khác]
- `orTimeout` trên `CompletableFuture` chỉ hoàn thành future; lời gọi bên dưới vẫn chạy. Timeout thật đặt ở client.
- Nhiều SDK của nhà cung cấp bọc client mặc định và không đặt timeout: review timeout như một phần của tích hợp.
- gRPC có deadline lan truyền qua từng hop, nên service phía sau biết còn bao nhiêu thời gian.
- Với `RestClient` của Spring: `JdkClientHttpRequestFactory` từ một `HttpClient` có connect timeout, rồi `setReadTimeout`.
::::

## 4. Làm việc với AI

**Giao cho AI:** cấu hình client với timeout, server giả lập chậm và lỗi cho test, cấu hình Resilience4j.

**Tự kiểm trong code AI viết:**

- [ ] Mọi client gọi ra ngoài có connect và read timeout rõ ràng; có test với server chậm.
- [ ] Retry chỉ cho lỗi thoáng qua, có backoff và jitter, tối đa 2–3 lần.
- [ ] POST retry có idempotency key; không retry ở hai tầng cho cùng lời gọi.
- [ ] Fallback khớp nghiệp vụ; thanh toán không "giả thành công".

## 5. Bài tập

### Bài 1: Client SMS

Service OTP dùng `new RestTemplate()`; lỗi thì vòng `for` gửi lại tối đa 5 lần ngay lập tức; gateway phía trước cũng retry 3 lần; nhà cung cấp không hỗ trợ idempotency key. Chỉ ra vấn đề và sửa.

::::deep[Lời giải Bài 1]
1. Không timeout: nhà cung cấp treo là cạn thread. Connect 1 giây, read theo p99 của họ.
2. Retry ngay, không backoff, không jitter: dồn tải lúc họ đang yếu.
3. Retry hai tầng: 3 × 5 = 15 lời gọi cho một OTP. Bỏ retry ở gateway cho endpoint này.
4. Không có idempotency key: read timeout có thể đã gửi tin. Chỉ retry khi lỗi kết nối (chắc chắn chưa gửi), không retry read timeout.
5. Circuit breaker với nhà cung cấp dự phòng làm fallback, bulkhead riêng cho SMS.
::::

### Bài 2: Breaker mở mãi

Circuit breaker của cổng thanh toán cứ mở rồi lại mở dù cổng đã hồi phục. Cấu hình: ngưỡng 50% trên cửa sổ 10 lời gọi, `waitDurationInOpenState` 60 giây, half-open cho 1 lời gọi thử, read timeout 500 ms trong khi p99 của cổng là 900 ms. Chẩn đoán.

::::deep[Lời giải Bài 2]
Read timeout 500 ms thấp hơn p99 900 ms: lúc bình thường đã có hơn 1% lời gọi timeout, lúc cổng hơi chậm sau sự cố thì phần lớn timeout. Lời gọi thử duy nhất ở half-open rất dễ rơi vào nhóm chậm, breaker mở lại thêm 60 giây.

Sửa: read timeout theo p99 + biên độ (ví dụ 1,5 giây), cho half-open vài lời gọi thử (ví dụ 5), cửa sổ lớn hơn để một vài lỗi không lật trạng thái. Đo tỉ lệ timeout trước và sau.
::::

## Tóm tắt

- Mọi lời gọi ra ngoài có connect, read timeout và deadline tổng.
- Retry lỗi thoáng qua, có backoff và jitter; POST cần idempotency key.
- Chỉ retry ở một tầng.
- Circuit breaker fail fast; bulkhead cô lập từng bên.
- Fallback theo nghiệp vụ, không "giả thành công".

Đọc thêm: [Gọi LLM từ backend](/posts/goi-llm-tu-backend).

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
