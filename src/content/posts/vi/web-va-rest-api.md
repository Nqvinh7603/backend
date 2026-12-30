---
title: "Một request HTTP đi qua đâu: DNS, TLS, method, status code, HTTP/2, HTTP/3 và CORS"
description: "Khách bấm đặt hàng một lần mà có hai đơn. Lần theo request từ điện thoại tới server để hiểu chuyện gì xảy ra khi mất mạng, khi nào gửi lại được, vì sao phải đặt timeout, và vì sao Postman gọi được mà trình duyệt báo lỗi CORS."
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
- Mất mạng giữa chừng thì client không biết server đã làm hay chưa.
- GET, PUT, DELETE gửi lại được. POST phải kèm `Idempotency-Key`.
- Lời gọi nào ra ngoài cũng cần timeout.
- 4xx thì sửa request, 502, 503, 504 thì chờ rồi thử lại.
:::

::::sheet
### Request HTTP đi qua DNS, TCP và TLS
Trình duyệt hỏi DNS để lấy IP, mở kết nối TCP, làm TLS handshake rồi mới gửi HTTP request.

```mermaid
flowchart TD
  A["Gõ URL"] --> B["DNS: tên miền ra IP"]
  B --> C["TCP handshake, port 443"]
  C --> D["TLS handshake, kiểm certificate"]
  D --> E["HTTP request: GET /courses"]
  E --> F["200 OK + JSON"]
```

### HTTPS và Web API trả JSON
HTTPS là HTTP chạy trên TLS, nên dữ liệu được mã hoá và server được xác thực bằng certificate. Web API trả JSON, còn client tự vẽ giao diện.

- Chỉ bật TLS 1.2 và 1.3, vì SSL không còn an toàn
- TLS thường được giải mã ở load balancer hoặc ingress
- App biết request gốc là http hay https qua `X-Forwarded-Proto`
- Một backend phục vụ được cả web, mobile app và đối tác

### HTTP method safe và idempotent
Method **safe** không làm đổi dữ liệu trên server. Method **idempotent** gọi một hay nhiều lần đều cho cùng trạng thái cuối, nên retry được.

| Method | Safe | Idempotent |
| --- | --- | --- |
| GET, HEAD, OPTIONS | Có | Có |
| PUT, DELETE | Không | Có |
| POST | Không | Không |
| PATCH | Không | Không đảm bảo |

### Status code 4xx, 5xx và khi nào nên retry
2xx là thành công, 3xx là chuyển hướng, 4xx là lỗi ở request và 5xx là lỗi ở server. Giám sát, retry và cache đều dựa vào mã này.

| Mã | Nghĩa | Retry? |
| --- | --- | --- |
| 401 / 403 | Chưa xác thực / không có quyền | Không |
| 409, 422 | Xung đột dữ liệu, vi phạm nghiệp vụ | Không |
| 429 | Gọi quá nhiều (rate limit) | Có, theo `Retry-After` |
| 502, 503, 504 | Lỗi tạm thời ở server | Có, backoff |

### HTTP/2, HTTP/3 và timeout cho HTTP client
HTTP/2 gửi nhiều request chung một kết nối TCP, nên mất một gói là mọi request phải chờ. HTTP/3 dùng QUIC nên chỉ request bị mất gói phải chờ.

```java
// Tạo một lần, dùng chung: client giữ connection pool
HttpClient client = HttpClient.newBuilder()
    .version(HttpClient.Version.HTTP_2)
    .connectTimeout(Duration.ofSeconds(2))
    .build();
// mỗi request: .timeout(Duration.ofSeconds(5))
```

### CORS và same-origin policy của trình duyệt
Theo **same-origin policy**, trình duyệt chặn JavaScript đọc response từ origin khác. **CORS** là cách server cho phép một origin được đọc.

- Origin gồm scheme, host và port
- Request có JSON, `Authorization` hoặc dùng PUT/PATCH/DELETE cần preflight `OPTIONS`
- Spring Security cần bật `http.cors(...)` để không chặn preflight
- CORS không thay được việc xác thực

### Ghi nhớ
- API GET không được sửa hay xoá dữ liệu.
- Retry POST an toàn nhờ Idempotency-Key và ràng buộc UNIQUE.
- DELETE lần hai trả 404 vẫn là idempotent.
- `HttpURLConnection` mặc định timeout 0, tức là chờ vô hạn.
### Điểm phỏng vấn
- PUT khác PATCH? → PUT thay cả bản ghi và idempotent, PATCH chỉ sửa một phần.
- 401 khác 403? → 401 là chưa xác thực, 403 là không có quyền.
- Postman gọi được, trình duyệt lỗi CORS? → Chỉ trình duyệt mới kiểm tra CORS.
### Lỗi thường gặp
- Trả 200 kèm `{"success": false}` cho mọi lỗi.
- Tạo HTTP client mới cho mỗi request nên không dùng lại được kết nối.
- Cho phép mọi `Origin` gửi lên để hết lỗi CORS.
::::

Khách bấm "Đặt hàng" trên điện thoại. Server lưu đơn xong thì sóng 4G rớt, câu trả lời không về tới máy. App tự gửi lại, và sáng hôm sau shop có hai đơn 1.250.000 đ.

## Request HTTP đi qua DNS, TCP và TLS

**Từ phía app, "server chưa nhận" và "server làm xong nhưng câu trả lời bị mất" trông giống hệt nhau.**

```mermaid
flowchart LR
  U["Client"] --> D["DNS"] --> T["TCP / QUIC"] --> S["TLS"] --> H["HTTP request"]
  H --> R{"Có response?"}
  R -->|"Có"| C["Đọc status code"]
  R -->|"Timeout"| Q["Không biết server<br/>đã xử lý chưa"]
```

| Bước | Việc nó làm |
| --- | --- |
| DNS | Đổi `api.example.com` thành địa chỉ IP |
| TCP | Mở kết nối, gói tin nào mất thì gửi lại |
| TLS | Server đưa chứng chỉ, dữ liệu từ đây được mã hoá |
| HTTP | Gửi method, đường dẫn, header, thân. Nhận status code và JSON |

## Gửi lại request an toàn với Idempotency-Key

**Chỉ gửi lại khi gửi hai lần cũng cho kết quả như một lần. Tính chất này gọi là idempotent.**

| Method | Gửi lại được không | Vì sao |
| --- | --- | --- |
| `GET` | Được | Chỉ đọc |
| `PUT` | Được | Ghi đè cả bản ghi |
| `DELETE` | Được | Lần hai trả 404, dữ liệu vẫn là đã xoá |
| `PATCH` | Tuỳ | Đặt tên mới thì được, "cộng thêm 1" thì không |
| `POST` | Không | Hai lần là hai đơn |

Để `POST` gửi lại được:

1. App sinh một mã cho mỗi lần bấm nút, gửi trong header `Idempotency-Key`. Gửi lại thì dùng đúng mã cũ.
2. Server lưu mã vào cột có ràng buộc `UNIQUE`, database không cho trùng.
3. Gặp mã cũ thì trả kết quả của lần trước.

## Status code 4xx, 5xx và khi nào nên retry

**4xx là request sai, gửi lại y nguyên vẫn sai, trừ 429. 5xx là lỗi phía server, có thể thử lại.**

| Mã | Nghĩa | Nên làm |
| --- | --- | --- |
| 401 | Chưa đăng nhập | Đăng nhập lại |
| 403 | Không có quyền | Dừng |
| 409 | Đụng với dữ liệu đang có | Đọc lại dữ liệu rồi sửa |
| 429 | Gọi quá nhiều | Chờ theo `Retry-After` |
| 502, 503, 504 | Server lỗi tạm thời | Thử lại, mỗi lần chờ lâu hơn (backoff) |

Khi tự viết API, đừng trả 200 kèm `{"success": false}`. Công cụ giám sát chỉ nhìn status code, thấy 200 là báo mọi thứ ổn.

## Đặt connect timeout và read timeout cho HTTP client

**Không đặt timeout thì một dịch vụ bị treo có thể làm treo cả trang của bạn.**

Dịch vụ thanh toán treo 40 giây mỗi lời gọi. Server có 200 thread, cả 200 lần lượt đứng chờ. Trang xem hàng không liên quan gì cũng ngừng phản hồi.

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

- `connectTimeout`: chờ tối đa bao lâu để mở kết nối.
- `timeout`: chờ tối đa bao lâu để có câu trả lời.
- Tạo client một lần rồi dùng chung, vì nó giữ sẵn các kết nối đã mở.

::::deep[Đặt timeout cho RestClient của Spring]
Trong Spring thì dùng `RestClient`. `RestTemplate` đã bị đánh dấu ngừng dùng từ Spring Framework 7.1. Nếu bạn chọn `SimpleClientHttpRequestFactory` thì nhớ đặt cả hai timeout, vì mặc định của nó là 0, nghĩa là chờ vô hạn.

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

## Lỗi CORS khi trình duyệt gọi API khác origin

**Trình duyệt chặn JavaScript đọc câu trả lời từ origin khác, trừ khi server cho phép. CORS là cách server cho phép.**

| Gọi từ `https://app.example.com` | Có lỗi CORS không |
| --- | --- |
| Trình duyệt gọi `https://api.example.com` | Có, nếu server chưa cho phép |
| Postman hoặc curl gọi | Không, vì chúng không kiểm tra |

Hãy ghi rõ từng origin được phép. API vẫn phải tự kiểm tra đăng nhập, vì CORS không làm việc đó.

::::deep[Cấu hình CORS trong Spring]
Với request có JSON, có header `Authorization`, hoặc dùng `PUT`, `PATCH`, `DELETE`, trình duyệt gửi trước một request `OPTIONS` để hỏi, gọi là preflight. Được phép thì nó mới gửi request thật.

```java
registry.addMapping("/api/**")
        .allowedOrigins("https://app.example.com")
        .allowedMethods("GET", "POST", "PUT", "PATCH", "DELETE")
        .allowedHeaders("Authorization", "Content-Type", "Idempotency-Key")
        .allowCredentials(true)
        .maxAge(3600);   // trình duyệt cache kết quả preflight 1 giờ
```

Có Spring Security thì bật thêm `http.cors(Customizer.withDefaults())`. Preflight không mang theo token, thiếu dòng này thì nó bị chặn bằng 401 hoặc 403, và trình duyệt vẫn báo lỗi CORS.

Khi có `allowCredentials(true)` thì không dùng được `*`. Có người lách bằng cách trả lại đúng `Origin` nào gửi tới, như vậy trang nào cũng đọc được dữ liệu của người đang đăng nhập.
::::

[Bài 2](https://steelreed.com/posts/thiet-ke-rest-api-spring-boot/) tự thiết kế một API bằng Spring Boot.

## Bài tập

### Bài 1: Tìm lỗi trong code chống trùng bằng Idempotency-Key

AI viết đoạn này. Hai request giống nhau gửi cách nhau một giây thì đúng là chỉ có một đơn. Tìm trường hợp vẫn ra hai đơn, viết test cho nó, rồi sửa.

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
Hai request cùng mã tới cùng một lúc. Cả hai tìm mã, cả hai đều không thấy, và cả hai tạo đơn. `@Transactional` không ngăn được, vì ở mức mặc định (Read Committed của PostgreSQL) transaction này không thấy những gì transaction kia chưa commit.

Test: cho hai thread cùng gọi `createOnce("k1", req)`, dùng `CountDownLatch` để chúng xuất phát cùng lúc, chạy trên database thật bằng Testcontainers. Đếm số đơn sẽ ra 2.

Sửa: đặt `UNIQUE` cho cột `key`, và thêm dòng chứa mã trước khi tạo đơn, trong cùng transaction. Request thứ hai thêm mã sẽ phải chờ request đầu xong, rồi nhận lỗi trùng. Bắt lỗi đó ở ngoài transaction, đọc lại kết quả đã lưu trong một transaction mới, và trả về cho client.
::::

### Bài 2: Tìm nguyên nhân /checkout chậm từ 300 ms lên 30 giây

`/checkout` bình thường mất 300 ms, giờ mất 30 giây. `tomcat.threads.busy` báo 200/200. Thread dump (bản ghi mỗi thread đang đứng ở đâu) cho thấy 190 thread dừng ở `SocketInputStream.read`, đều đang gọi `payments.internal`. Chuyện gì xảy ra, 15 phút đầu làm gì, và sửa gốc ở đâu?

::::deep[Lời giải Bài 2]
Dịch vụ thanh toán treo, lời gọi sang đó không có timeout khi chờ đọc, nên mỗi khách giữ một thread cho tới khi hết sạch.

Trước mắt, tắt tạm chức năng thanh toán hoặc cho `/checkout` trả ngay 503, để các trang khác hoạt động lại, và báo đội thanh toán. Khởi động lại server không giúp gì khi bên kia vẫn treo.

Về lâu dài, đặt timeout đọc, ví dụ 5 giây. Thêm circuit breaker, bộ phận tự ngừng gọi khi thấy bên kia lỗi liên tục, và báo động khi số thread bận lên cao. Cách làm có ở [Timeout, retry và circuit breaker](https://steelreed.com/posts/timeout-retry-va-circuit-breaker/).
::::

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
