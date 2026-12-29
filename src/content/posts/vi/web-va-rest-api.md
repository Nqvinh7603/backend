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
Khi không nhận được câu trả lời, client không biết server đã làm việc đó hay chưa. GET, PUT, DELETE gửi lại được, còn POST thì phải kèm một mã chống trùng (Idempotency-Key). Lời gọi nào ra ngoài cũng cần timeout, và status code cho biết nên sửa request hay chờ rồi thử lại.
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

Khách bấm "Đặt hàng" trên điện thoại, đơn 1.250.000 đ. Server lưu đơn xong thì sóng 4G rớt, câu trả lời không về tới máy. App chờ mãi không thấy gì nên tự gửi lại. Sáng hôm sau shop gọi xác nhận hai đơn, khách ngạc nhiên vì chỉ bấm một lần.

App gửi lại như vậy cũng có lý do. Hãy xem request đó đi qua những bước nào để hiểu lúc ấy app biết gì và không biết gì.

## Request HTTP đi qua DNS, TCP và TLS

App muốn gửi `POST https://api.example.com/v1/orders`. Trước hết nó hỏi DNS, một kiểu danh bạ, xem tên `api.example.com` ứng với địa chỉ IP nào. Có địa chỉ rồi thì mở kết nối TCP: hai bên bắt tay (handshake), và từ đó gói tin nào mất sẽ được gửi lại. Tiếp theo là TLS, phần tạo ra chữ "s" trong https: server đưa chứng chỉ để chứng minh mình là ai, và dữ liệu từ đây được mã hoá.

Tới lúc này request HTTP mới đi. Nó gồm method (`POST`), đường dẫn, vài header và phần thân chứa đơn hàng. Server làm việc rồi trả về một status code cùng dữ liệu, thường là JSON.

```mermaid
flowchart LR
  U["Client"] --> D["DNS"] --> T["TCP / QUIC"] --> S["TLS"] --> H["HTTP request"]
  H --> R{"Có response?"}
  R -->|"Có"| C["Đọc status code"]
  R -->|"Timeout"| Q["Không biết server<br/>đã xử lý chưa"]
```

Chặng nào cũng có thể đứt. Đứt trước khi server nhận được thì chưa có đơn. Đứt lúc trả lời thì đơn đã có. Từ phía app, hai chuyện này trông y hệt nhau: chờ hết giờ mà không thấy gì.

## Gửi lại request an toàn với Idempotency-Key

Vì không biết server đã xử lý hay chưa, app chỉ được phép gửi lại khi gửi hai lần cũng như một. Tính chất đó gọi là idempotent.

`GET` chỉ đọc nên gửi bao nhiêu lần cũng được, miễn là bạn đừng viết một API `GET` có xoá hay sửa gì bên trong. `PUT` ghi đè cả bản ghi, làm hai lần kết quả vẫn thế. `DELETE` cũng vậy, lần hai có trả 404 thì dữ liệu đó vẫn là đã xoá. `PATCH` thì tuỳ: đặt tên mới thì được, "cộng thêm 1" thì không.

`POST` tạo thứ mới, gửi hai lần là hai đơn. Cách chữa là app sinh một mã cho mỗi lần bấm nút và gửi kèm trong header `Idempotency-Key`, gửi lại thì dùng đúng mã cũ. Server lưu mã đó vào một cột có ràng buộc `UNIQUE`, tức là database không cho trùng. Gặp lại mã cũ thì trả kết quả của lần trước.

## Status code 4xx, 5xx và khi nào nên retry

Khi có câu trả lời, hãy nhìn chữ số đầu của status code. 2xx là xong. 4xx là request có vấn đề, gửi lại y nguyên vẫn sai: 401 là chưa đăng nhập, 403 là đăng nhập rồi nhưng không có quyền, 409 là đụng với dữ liệu đang có. Riêng 429 nghĩa là bạn gọi nhiều quá, chờ theo header `Retry-After` rồi gọi tiếp.

5xx là lỗi phía server. Gặp 502, 503, 504 thì thử lại được, mỗi lần chờ lâu hơn lần trước (backoff) để server kịp hồi, và vẫn phải theo luật ở mục trên.

Khi tự viết API, đừng trả 200 kèm `{"success": false}`. Công cụ giám sát và thư viện thử lại chỉ nhìn status code, thấy 200 là chúng tưởng mọi thứ ổn.

## Đặt connect timeout và read timeout cho HTTP client

Cùng tuần đó, dịch vụ thanh toán bị treo, mỗi lời gọi đứng 40 giây. Server của shop có 200 thread, mỗi thread lo một khách. Lời gọi sang thanh toán không đặt giới hạn thời gian, nên lần lượt cả 200 thread đứng chờ, và trang xem hàng dù không liên quan tới thanh toán cũng không phản hồi được.

Lời gọi nào ra ngoài cũng cần hai con số: chờ tối đa bao lâu để mở kết nối, và bao lâu để có câu trả lời.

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

Client chỉ tạo một lần rồi dùng chung, vì nó giữ sẵn các kết nối đã mở. Tạo mới cho từng request là mỗi lần lại đi hết DNS, TCP, TLS từ đầu. `HTTP_2` cho phép nhiều request đi chung một kết nối. Còn HTTP/3 đỡ chậm khi mạng hay rớt gói, thường bật ở CDN chứ không phải trong code.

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

Làm trang web ở `https://app.example.com` gọi API ở `https://api.example.com`, bạn sẽ sớm gặp dòng lỗi đỏ có chữ CORS. Với trình duyệt, hai địa chỉ này là hai nguồn (origin) khác nhau, và nó không cho JavaScript của nguồn này đọc câu trả lời của nguồn kia. Nhờ vậy một trang lạ không đọc trộm được dữ liệu ở trang bạn đang đăng nhập.

CORS là cách server nói với trình duyệt rằng nguồn nào được phép đọc. Hãy ghi rõ từng nguồn, đừng cho phép tất cả chỉ để hết báo lỗi. Postman và curl không kiểm tra chuyện này, nên API vẫn phải tự kiểm tra đăng nhập.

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
