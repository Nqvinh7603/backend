---
title: "Một request HTTP đi qua đâu: DNS, TLS, method, status code, HTTP/2, HTTP/3 và CORS"
description: "Lần theo một request từ DNS, TCP, TLS tới HTTP để hiểu vì sao retry POST tạo đơn trùng, vì sao thiếu timeout làm sập service, chọn status code, HTTP/2 hay HTTP/3, và vì sao Postman gọi được mà trình duyệt báo lỗi CORS; kèm cách duyệt HTTP client do AI viết."
date: 2026-11-17
area: api-web
level: mid
access: free
kind: concept
series: backend-fundamentals
tags: [http-methods, idempotency, status-codes, tls, http2, cors]
---

> Cụm bài **Web và REST API**: **1. Web và HTTP** · [2. Thiết kế REST API và Spring Boot](/posts/thiet-ke-rest-api-spring-boot)

:::summary
```mermaid
flowchart LR
  U["Client"] --> D["DNS"] --> T["TCP / QUIC"] --> S["TLS"] --> H["HTTP request"]
  H --> R{"Có response?"}
  R -->|"Có"| C["Đọc status code"]
  R -->|"Timeout"| Q["Không biết server<br/>đã xử lý chưa"]
```

- Một request đi qua DNS, TCP (hoặc QUIC), TLS rồi mới tới HTTP; chặng nào cũng có thể hỏng.
- Timeout không cho biết server đã làm hay chưa; chỉ retry an toàn khi thao tác idempotent.
- POST không idempotent: retry tạo trùng, trừ khi có Idempotency-Key và UNIQUE constraint.
- Status code là hợp đồng: 4xx thì sửa request, 502/503/504 thì retry có backoff, 429 theo `Retry-After`.
- HTTP client dùng chung và luôn có timeout; CORS do trình duyệt thực thi, không thay xác thực.

**Đọc tiếp nếu:** bạn từng thấy đơn trùng sau khi mạng chập chờn, hay bị hỏi "PATCH có idempotent không".
:::

::::sheet
### Một request đi qua đâu
Gõ URL thì trình duyệt hỏi **DNS** lấy IP, mở **TCP** (kết nối tin cậy), **TLS handshake** (mã hoá), rồi mới gửi HTTP request.

```mermaid
flowchart TD
  A["Gõ URL"] --> B["DNS: tên miền ra IP"]
  B --> C["TCP handshake, port 443"]
  C --> D["TLS handshake, kiểm certificate"]
  D --> E["HTTP request: GET /courses"]
  E --> F["200 OK + JSON"]
```

### HTTPS và mô hình Web API
**HTTPS** là HTTP chạy trên TLS: bảo mật, toàn vẹn, xác thực server bằng certificate do CA ký. **Web API** chỉ trả dữ liệu JSON, client tự vẽ giao diện.

- Chỉ bật TLS 1.2 và 1.3; SSL đã bị khai tử
- TLS thường terminate ở load balancer hoặc ingress
- App biết request gốc qua `X-Forwarded-Proto`
- Một backend phục vụ SPA, mobile app, service đối tác

### Safe và idempotent
**Safe**: không đổi trạng thái server. **Idempotent**: gọi một hay N lần, trạng thái cuối như nhau; quyết định retry có an toàn không.

| Method | Safe | Idempotent |
| --- | --- | --- |
| GET, HEAD, OPTIONS | Có | Có |
| PUT, DELETE | Không | Có |
| POST | Không | Không |
| PATCH | Không | Không đảm bảo |

### Status code và retry
Năm nhóm: 1xx thông tin, 2xx thành công, 3xx chuyển hướng, **4xx** lỗi client, **5xx** lỗi server. Monitoring, retry, cache đều dựa vào nó.

| Mã | Nghĩa | Retry? |
| --- | --- | --- |
| 401 / 403 | Chưa xác thực / không có quyền | Không |
| 409, 422 | Xung đột, vi phạm nghiệp vụ | Không |
| 429 | Bị rate limit | Có, theo `Retry-After` |
| 502, 503, 504 | Lỗi tạm thời ở server | Có, backoff |

### HTTP/2, HTTP/3 và HTTP client
**HTTP/2** ghép nhiều stream trên một TCP connection, còn nghẽn ở tầng TCP; **HTTP/3** dùng QUIC nên mất gói chỉ chậm đúng stream đó.

```java
// Tạo một lần, dùng chung: client giữ connection pool
HttpClient client = HttpClient.newBuilder()
    .version(HttpClient.Version.HTTP_2)
    .connectTimeout(Duration.ofSeconds(2))
    .build();
// mỗi request: .timeout(Duration.ofSeconds(5))
```

### CORS
Trình duyệt áp **same-origin policy**; **CORS** là cách server báo origin nào được đọc response. Postman, curl không phải trình duyệt nên bỏ qua.

- Origin = scheme + host + port
- JSON, PUT/PATCH/DELETE, `Authorization`: gửi preflight `OPTIONS` trước
- Spring Security: bật `http.cors(...)` để preflight không bị chặn
- CORS bảo vệ người dùng, không thay xác thực

### Ghi nhớ
- GET không bao giờ được có side effect.
- Retry POST an toàn nhờ Idempotency-Key + UNIQUE constraint.
- DELETE lần hai trả 404 vẫn là idempotent.
- `HttpURLConnection` mặc định timeout 0, tức chờ vô hạn.
### Điểm phỏng vấn
- PUT khác PATCH? → PUT thay toàn bộ, idempotent; PATCH sửa một phần.
- 401 khác 403? → 401 chưa xác thực, 403 không có quyền.
- Postman gọi được, trình duyệt lỗi CORS? → CORS do trình duyệt thực thi.
### Lỗi thường gặp
- Trả 200 kèm `{"success": false}` cho mọi lỗi.
- Tạo HTTP client mới mỗi request, mất connection pool.
- Phản chiếu mọi `Origin` gửi lên để "sửa" lỗi CORS.
::::

## 1. Vấn đề

App mobile gửi `POST /v1/orders` 1.250.000 đ. Server ghi đơn xong thì 4G rớt, app tự gửi lại: khách có **hai đơn**. Cùng tuần, service thanh toán treo 40 giây; client không có timeout nên **200 thread Tomcat kẹt hết**.

## 2. Ý chính

Một request đi qua **DNS**, **TCP** (hoặc QUIC), **TLS** rồi mới tới HTTP. Chặng nào cũng hỏng được. Không có response thì client **không biết** server đã xử lý chưa. Mỗi lời gọi ra ngoài cần trả lời: gửi lại có an toàn không, lỗi của ai, chờ tối đa bao lâu.

### 2.1 Method nào gửi lại được?

**Safe**: không đổi trạng thái server. **Idempotent**: gọi một hay N lần, trạng thái cuối như nhau.

| Method | Safe | Idempotent |
| --- | --- | --- |
| GET, HEAD, OPTIONS | Có | Có |
| PUT, DELETE | Không | Có |
| POST | Không | **Không** |
| PATCH | Không | Không đảm bảo |

- `DELETE` lần hai trả 404 vẫn là idempotent.
- Retry POST chỉ an toàn khi có header **Idempotency-Key** và cột key có **UNIQUE constraint**.
- GET không được có side effect: crawler gọi GET tuỳ ý.

### 2.2 Status code nói gì?

- **4xx**: client sửa request, đừng retry. 401 chưa xác thực, 403 không có quyền, 409 xung đột.
- **429**: bị rate limit, retry theo header `Retry-After`.
- **502, 503, 504**: lỗi tạm, retry có backoff.
- Đừng trả `200` kèm `{"success": false}`: monitoring và retry dựa vào status code.

### 2.3 Dùng gì khi nào?

| Kỹ thuật | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Retry có backoff | GET, PUT, DELETE; lỗi 502/503/504, 429, lỗi kết nối | POST, PATCH không có Idempotency-Key |
| Idempotency-Key + UNIQUE | tạo đơn, chuyển tiền | GET, PUT vốn đã idempotent |
| HTTP/2 (nhiều request trên một connection) | nhiều request song song tới cùng host, gRPC | đoạn LB → app đã ổn với HTTP/1.1 |
| HTTP/3 (QUIC trên UDP) | client di động, mạng hay mất gói; thường bật ở CDN | service nội bộ |
| Cấu hình **CORS** | trình duyệt ở origin khác gọi API | thay cho xác thực |

**CORS** là cách server báo trình duyệt origin nào được đọc response. Postman, curl không phải trình duyệt nên bỏ qua nó.

## 3. Trong Java

Một client dùng chung, luôn có hai timeout.

```java
// Tạo một lần (bean), dùng chung: client giữ connection pool
HttpClient client = HttpClient.newBuilder()
        .version(HttpClient.Version.HTTP_2)      // server không hỗ trợ thì tự hạ xuống HTTP/1.1
        .connectTimeout(Duration.ofSeconds(2))   // tối đa để mở kết nối
        .build();

HttpRequest request = HttpRequest.newBuilder(URI.create("https://example.com/"))
        .timeout(Duration.ofSeconds(5))          // tối đa chờ response; không đặt là chờ mãi
        .GET()
        .build();

HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());
System.out.println(response.version() + " " + response.statusCode());   // HTTP_2 200
```

Spring: dùng `RestClient`; `RestTemplate` deprecated từ Spring Framework 7.1. Ngôn ngữ khác: Go cần `http.Client{Timeout: ...}` vì mặc định không có timeout; Node.js dùng `AbortSignal.timeout(...)`.

::::deep[Timeout mặc định, connection pool và TLS]
- `HttpURLConnection` và `SimpleClientHttpRequestFactory` có connect timeout và read timeout mặc định bằng 0, tức **chờ vô hạn**.
- Tạo client mới mỗi request là bỏ connection pool, trả giá DNS + TCP + TLS mỗi lần, và có thể cạn port tạm vì quá nhiều connection ở `TIME_WAIT`.
- HTTP/2 hết nghẽn ở tầng HTTP nhưng mất một gói TCP thì mọi stream cùng chờ (**head-of-line blocking**); HTTP/3 chạy trên QUIC nên chỉ chậm đúng stream đó.
- TLS thường **terminate** (giải mã) ở load balancer; app biết request gốc là HTTPS qua `X-Forwarded-Proto`. Chỉ bật TLS 1.2 và 1.3.

```java
@Bean
RestClient paymentClient(RestClient.Builder builder) {
    var factory = new SimpleClientHttpRequestFactory();
    factory.setConnectTimeout(Duration.ofSeconds(2));
    factory.setReadTimeout(Duration.ofSeconds(5));
    return builder.baseUrl("https://payments.internal").requestFactory(factory).build();
}
```
::::

::::deep[CORS: preflight và cấu hình Spring]
- *Origin* = scheme + host + port: `https://app.example.com` và `https://api.example.com` là hai origin.
- Request dùng JSON, PUT/PATCH/DELETE hoặc header `Authorization` thì trình duyệt gửi **preflight** `OPTIONS` trước, được phép mới gửi request thật.
- Liệt kê origin cụ thể. `*` không dùng được khi có credentials; phản chiếu mọi `Origin` thì trang độc nào cũng đọc được dữ liệu người dùng đang đăng nhập.
- Có Spring Security thì bật thêm `http.cors(Customizer.withDefaults())`. Nếu không, filter bảo mật chặn preflight (không có token) bằng 401/403 và trình duyệt vẫn báo "lỗi CORS".

```java
registry.addMapping("/api/**")
        .allowedOrigins("https://app.example.com")
        .allowedMethods("GET", "POST", "PUT", "PATCH", "DELETE")
        .allowedHeaders("Authorization", "Content-Type", "Idempotency-Key")
        .allowCredentials(true)
        .maxAge(3600);   // trình duyệt cache kết quả preflight 1 giờ
```
::::

## 4. Làm việc với AI

**Giao cho AI:** sinh client từ OpenAPI, test WireMock cho timeout và 503.

**Tự kiểm trong code AI viết:**

- [ ] Client là bean dùng chung, không tạo mới trong method.
- [ ] Có connect timeout và read timeout: tìm `setReadTimeout`, `.timeout(`.
- [ ] Chỉ retry method idempotent hoặc request có Idempotency-Key; không retry 4xx (trừ 408, 429).
- [ ] Idempotency-Key có UNIQUE constraint, không chỉ `findByKey` rồi `save`.
- [ ] CORS liệt kê origin cụ thể, không `*` hay phản chiếu `Origin`.

## 5. Bài tập

### Bài 1: Duyệt Idempotency-Key "đã chống trùng"

AI ghi trong PR: "đã chống trùng bằng Idempotency-Key". Tìm lỗi, nêu test chứng minh, sửa.

```java
@Transactional
public OrderResponse createOnce(String key, CreateOrderRequest req) {
    return keys.findByKey(key)
            .map(k -> k.response())
            .orElseGet(() -> {
                OrderResponse r = orders.create(req);
                keys.save(new IdempotencyRecord(key, r));
                return r;
            });
}
```

::::deep[Lời giải Bài 1]
Đây là check-then-act: hai request cùng key đến song song đều thấy `findByKey` rỗng và cùng tạo đơn. `@Transactional` ở READ COMMITTED không chặn được.

Test: hai thread cùng gọi `createOnce("k1", req)` qua `CountDownLatch` trên DB thật (Testcontainers), đếm số đơn: ra 2.

Sửa: cột `key` có UNIQUE constraint; `INSERT` bản ghi key **trước** (trạng thái `IN_PROGRESS`), rồi mới tạo đơn, cùng transaction. Request thứ hai vi phạm UNIQUE, bắt lỗi rồi đọc lại kết quả, hoặc trả 409 nếu bản đầu chưa xong.
::::

### Bài 2: Đọc sự cố

p99 của `/checkout` từ 300 ms lên 30 s; `tomcat.threads.busy` 200/200. Thread dump: 190 thread đứng ở `SocketInputStream.read`, cùng gọi `payments.internal`. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- **Chẩn đoán:** payment service treo; client gọi nó không có read timeout, nên mỗi request giữ một thread Tomcat tới khi hết 200 thread.
- **15 phút:** tắt thanh toán bằng feature flag hoặc trả 503 nhanh cho `/checkout`; restart không chữa nếu payment vẫn treo. Báo đội payment.
- **Sửa gốc:** read timeout theo SLA (ví dụ 5 s), circuit breaker và pool riêng cho payment, alert theo `tomcat.threads.busy`. Xem [Timeout, retry và circuit breaker](/posts/timeout-retry-va-circuit-breaker).
::::

## Tóm tắt

- Timeout không cho biết server đã làm hay chưa; chỉ retry thứ idempotent.
- Retry POST an toàn nhờ Idempotency-Key + UNIQUE constraint.
- 4xx sửa request; 502/503/504 retry có backoff.
- HTTP client dùng chung, luôn có connect timeout và read timeout.
- CORS do trình duyệt thực thi, không thay xác thực.

Đọc tiếp: [Phần 2: Thiết kế REST API và Spring Boot](/posts/thiet-ke-rest-api-spring-boot).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| idempotent | /ˌaɪ.dəmˈpoʊ.tənt/ | gọi nhiều lần cho cùng kết quả trạng thái | "PUT is idempotent, so the client can safely retry it after a timeout." |
| safe method | /seɪf ˈmeθ.əd/ | method không thay đổi trạng thái | "GET is a safe method, so it must never have side effects." |
| status code | /ˈsteɪ.təs koʊd/ | mã trạng thái HTTP | "We return 409 when the email is already taken." |
| handshake | /ˈhænd.ʃeɪk/ | bắt tay (thiết lập kết nối) | "TLS 1.3 completes the handshake in one round trip." |
| terminate (TLS) | /ˈtɜːr.mɪ.neɪt/ | kết thúc mã hoá tại một điểm | "We terminate TLS at the load balancer." |
| retry | /ˌriːˈtraɪ/ | thử lại | "Clients should retry 503 responses with exponential backoff." |
| multiplexing | /ˈmʌl.tɪ.plek.sɪŋ/ | ghép nhiều luồng trên một kết nối | "HTTP/2 multiplexes many requests over a single TCP connection." |
| head-of-line blocking | /hed əv laɪn ˈblɑː.kɪŋ/ | nghẽn đầu hàng | "One lost packet causes head-of-line blocking for every HTTP/2 stream on that connection." |
| same-origin policy | /seɪm ˈɔːr.ɪ.dʒɪn ˈpɑː.lə.si/ | chính sách cùng nguồn | "The same-origin policy stops scripts from reading responses from other origins." |
| preflight request | /ˈpriː.flaɪt rɪˈkwest/ | request thăm dò trước (CORS) | "The browser sends a preflight request before a cross-origin PATCH." |
| connection pool | /kəˈnek.ʃən puːl/ | bể kết nối dùng lại | "We share one HTTP client so its connection pool is reused." |
| timeout | /ˈtaɪm.aʊt/ | thời gian chờ tối đa | "Every outbound call has a connect timeout and a read timeout." |
