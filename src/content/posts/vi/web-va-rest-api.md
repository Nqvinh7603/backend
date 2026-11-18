---
title: "Web và HTTP: Internet, HTTPS, method, status code và các phiên bản HTTP"
description: "Internet và web hoạt động ra sao, HTTPS và TLS, ngữ nghĩa HTTP method, idempotency, status code, HTTP/2, HTTP/3, timeout và CORS."
date: 2026-11-17
area: api-web
level: mid
kind: concept
series: backend-fundamentals
tags: [http-methods, idempotency, status-codes, tls, http2, cors]
---

> Cụm bài **Web và REST API**: **1. Web và HTTP** · [2. Thiết kế REST API và Spring Boot](/posts/thiet-ke-rest-api-spring-boot)

Backend developer gần như ngày nào cũng làm việc với HTTP, nhưng nhiều người chỉ dừng ở mức "GET để lấy, POST để tạo". Đến lúc phỏng vấn senior, câu hỏi sẽ là: *retry một request POST có an toàn không? Vì sao PUT idempotent còn PATCH thì không chắc? HTTP/2 khác gì HTTP/1.1? Vì sao Postman gọi được mà trình duyệt báo lỗi CORS?*

Phần 1 này đi từ nền tảng: Internet và web hoạt động thế nào, HTTP và HTTPS, ngữ nghĩa của method và status code, rồi tới những thứ hay gặp khi chạy thật (phiên bản HTTP, connection, timeout, CORS). [Phần 2](/posts/thiet-ke-rest-api-spring-boot) dùng nền tảng này để thiết kế REST API và dựng dự án Spring Boot.

Ví dụ xuyên suốt hai phần là **pet project của khoá học: một nền tảng khoá học online (E-Learning)** với giáo viên, khoá học, chương, bài học, học viên đăng ký, chấm điểm và theo dõi tiến độ; schema của nó ở [Bài tập SQL trên database E-Learning](/posts/bai-tap-sql-e-learning). Hệ thống **đặt phòng khách sạn** trong cụm [Thực hành backend](/posts/pet-project-thuc-hanh) là *ví dụ mẫu của giảng viên* để minh hoạ cách phân tích yêu cầu và thiết kế API, không phải pet project mình làm.

## 1. Internet hoạt động như thế nào

Internet là mạng của các mạng: hàng tỷ máy được nối với nhau qua router của các nhà mạng. Mỗi máy (chính xác hơn là mỗi network interface) có một **địa chỉ IP** để định danh, giống số nhà trong một thành phố.

Khi bạn gõ `https://example.com/courses` vào trình duyệt, đại khái chuyện sau xảy ra:

```mermaid
sequenceDiagram
  participant B as Trình duyệt
  participant D as DNS resolver
  participant S as Server (example.com)
  B->>D: example.com có IP là gì?
  D-->>B: 93.184.215.14
  B->>S: TCP handshake (SYN, SYN-ACK, ACK) tới port 443
  B->>S: TLS handshake (thoả thuận khoá, kiểm tra certificate)
  B->>S: HTTP request: GET /courses
  S-->>B: HTTP response: 200 OK + body
```

- **DNS** dịch tên miền (dễ nhớ cho người) thành IP (cho máy). Kết quả được cache ở nhiều tầng: trình duyệt, OS, resolver của nhà mạng, theo TTL.
- **IP** lo việc định tuyến gói tin từ máy này tới máy kia qua nhiều router. IP không đảm bảo gói tin tới nơi, cũng không đảm bảo thứ tự.
- **TCP** chạy trên IP, cung cấp kết nối tin cậy: đánh số thứ tự, gửi lại gói bị mất, kiểm soát luồng. **Port** xác định ứng dụng nào trên máy nhận gói tin (80 cho HTTP, 443 cho HTTPS, 8080 thường dùng khi dev).
- **HTTP** là giao thức tầng ứng dụng chạy trên TCP (HTTP/1.1, HTTP/2) hoặc trên QUIC/UDP (HTTP/3).

**Client và server.** *Client* là bên **chủ động gửi** request: trình duyệt trên laptop, app trên điện thoại, hay một service khác. *Server* là máy chạy liên tục 24/7, **chờ** request tới rồi trả lời; nó phải luôn bật và có địa chỉ cố định (IP tĩnh hoặc tên miền), còn máy client thì bật tắt tuỳ ý. Mỗi server cung cấp một loại dịch vụ qua giao thức riêng: **web server** phục vụ trang web và API qua HTTP(S), **mail server** nhận và chuyển email qua SMTP (đọc thư bằng IMAP/POP3), **DNS server** trả lời câu hỏi tên miền. Mỗi máy có IP riêng (ví dụ PC của bạn `104.28.254.74`, mail server `172.33.17.88`, web server `138.98.66.90`), và tất cả nói chuyện với nhau qua chuỗi router, chính là Internet.

Chữ "server" có hai nghĩa, phỏng vấn hay lẫn: **máy** (vật lý hoặc máy ảo, container) và **tiến trình server** đang lắng nghe trên một port, ví dụ Tomcat nhúng trong app Spring Boot nghe port 8080. Một máy có thể chạy nhiều tiến trình server (web ở 443, database ở 3306), và "client/server" là **vai trò trong một lần giao tiếp**: service A gọi service B thì A là client, dù A cũng là server với trình duyệt.

Mô hình phân tầng đơn giản hoá:

| Tầng | Giao thức ví dụ | Nhiệm vụ |
| --- | --- | --- |
| Application | HTTP, DNS, SMTP | Ý nghĩa của dữ liệu |
| Transport | TCP, UDP, QUIC | Kết nối giữa hai tiến trình, tin cậy hay không |
| Network | IP | Định tuyến giữa các máy |
| Link | Ethernet, Wi-Fi | Truyền khung dữ liệu trong một mạng vật lý |

## 2. Web hoạt động như thế nào

Web là một ứng dụng chạy trên Internet: client (thường là trình duyệt) gửi HTTP request, server trả về HTTP response.

### 2.1. Mô hình web truyền thống (server-side rendering)

Server trả về ba loại file để trình duyệt dựng giao diện:

- **HTML**: cấu trúc và nội dung trang, như phần khung và tường của một ngôi nhà.
- **CSS**: trình bày (màu, font, bố cục), như sơn và nội thất.
- **JavaScript**: hành vi và tương tác, như hệ thống điện nước giúp ngôi nhà "hoạt động".

Mỗi lần chuyển trang, server render HTML mới (JSP, Thymeleaf, PHP...). Ưu điểm là đơn giản, SEO tốt; nhược điểm là server gánh cả phần giao diện, khó dùng chung cho mobile app.

### 2.2. Mô hình Web API

Server chỉ trả **dữ liệu** (thường là JSON), còn việc vẽ giao diện do client lo: SPA (React, Vue), mobile app, hay một service khác. Một backend có thể phục vụ nhiều loại client cùng lúc. Khoá học (và bài này) tập trung vào mô hình này.

```mermaid
flowchart LR
  W[Web SPA] -->|JSON qua HTTP| API[Backend API]
  M[Mobile app] -->|JSON qua HTTP| API
  P[Service đối tác] -->|JSON qua HTTP| API
  API --> DB[(Database)]
```

### 2.3. HTTP và HTTPS

**HTTP** (HyperText Transfer Protocol) là giao thức dạng request/response, dạng text (HTTP/1.1) hoặc binary frame (HTTP/2, HTTP/3). Bản thân HTTP **không mã hoá**: ai đứng giữa đường truyền (Wi-Fi quán cà phê, proxy) đều đọc và sửa được nội dung.

**HTTPS** là HTTP chạy trên **TLS**. TLS đem lại ba thứ:

1. **Bảo mật (confidentiality)**: nội dung được mã hoá đối xứng bằng khoá phiên.
2. **Toàn vẹn (integrity)**: dữ liệu bị sửa trên đường sẽ bị phát hiện.
3. **Xác thực server (authentication)**: certificate do CA ký chứng minh bạn đang nói chuyện với đúng `example.com`.

:::pitfall[SSL đã bị khai tử: chỉ bật TLS 1.2 và TLS 1.3]{level=junior}
Một chú ý: slide gọi là "SSL/TLS". SSL đã bị khai tử từ lâu (SSL 3.0 có lỗ hổng POODLE); ngày nay chỉ nên bật **TLS 1.2 và TLS 1.3**. Tên "SSL" chỉ còn sống trong cách gọi quen miệng.
:::

Tóm tắt TLS 1.3 handshake:

```mermaid
sequenceDiagram
  participant C as Client
  participant S as Server
  C->>S: ClientHello (cipher hỗ trợ, key share)
  S-->>C: ServerHello (key share) + Certificate + Finished
  Note over C: Kiểm tra certificate chain tới root CA tin cậy, tính khoá phiên
  C->>S: Finished + HTTP request đã mã hoá
```

Ý chính: khoá phiên được tạo bằng trao đổi khoá (ECDHE) nên có **forward secrecy**, tức là lộ private key của server sau này cũng không giải mã được phiên cũ. Mã hoá bất đối xứng chỉ dùng lúc bắt tay, phần dữ liệu dùng mã hoá đối xứng (AES-GCM, ChaCha20) vì nhanh hơn nhiều.

Trong hệ thống thật, TLS thường được **terminate ở load balancer hoặc ingress** (Nginx, ALB). Phía sau có thể là HTTP thuần trong mạng nội bộ, hoặc mTLS nếu yêu cầu zero-trust. Khi đó app nhận biết request gốc là HTTPS qua header `X-Forwarded-Proto` (Spring Boot: `server.forward-headers-strategy=framework`).

### 2.4. HTTP method và ngữ nghĩa

Slide liệt kê năm method chính. Ở mức senior, cần thuộc thêm hai thuộc tính: **safe** (không làm thay đổi trạng thái server) và **idempotent** (gọi một lần hay N lần thì trạng thái server cuối cùng như nhau).

| Method | Dùng để | Safe | Idempotent | Có body |
| --- | --- | --- | --- | --- |
| GET | Đọc resource | Có | Có | Không nên |
| HEAD | Như GET nhưng chỉ lấy header | Có | Có | Không |
| OPTIONS | Hỏi server hỗ trợ gì (CORS preflight) | Có | Có | Không |
| POST | Tạo mới, hoặc hành động không khớp method nào | Không | **Không** | Có |
| PUT | Thay thế toàn bộ resource (hoặc tạo tại URL đã biết) | Không | Có | Có |
| PATCH | Sửa một phần | Không | Không đảm bảo | Có |
| DELETE | Xoá resource | Không | Có | Thường không |

**CRUD tương ứng với method nào.** Đây là quy ước của REST, không phải luật của HTTP:

| Thao tác CRUD | HTTP method | Ví dụ |
| --- | --- | --- |
| Create | `POST` (vào collection) | `POST /api/v1/courses` |
| Read | `GET` | `GET /api/v1/courses/12` |
| Update | `PUT` (thay toàn bộ) hoặc `PATCH` (sửa một phần) | `PATCH /api/v1/courses/12` |
| Delete | `DELETE` | `DELETE /api/v1/courses/12` |

Slide chỉ ghi Update → PUT, nhưng trong thực tế phần lớn thao tác sửa là PATCH. Hành động không khớp CRUD (huỷ đơn, đánh dấu bài học đã xong) thường là `POST` lên một sub-resource, ví dụ `POST /orders/145/cancel` (xem [phần 2](/posts/thiet-ke-rest-api-spring-boot)).

Vài điểm hay bị hỏi:

:::pitfall[Idempotent không có nghĩa là response giống nhau]{level=mid}
**Idempotent không có nghĩa là response giống nhau.** `DELETE /users/34` lần đầu trả `204`, lần hai có thể trả `404`, nhưng trạng thái server như nhau (user 34 không còn), nên vẫn idempotent.
:::

- **PUT idempotent** vì gửi cùng một bản thể đầy đủ bao nhiêu lần thì kết quả vẫn là bản thể đó. **PATCH** thì tuỳ: `{"age": 30}` thì idempotent, còn `{"op": "increment", "path": "/balance", "value": 10}` thì không.
- **Vì sao idempotency quan trọng?** Mạng có thể timeout sau khi server đã xử lý xong. Client, proxy hoặc thư viện HTTP sẽ retry. Với GET/PUT/DELETE, retry an toàn. Với POST (ví dụ tạo đơn hàng, chuyển tiền), retry có thể tạo bản ghi trùng. Giải pháp phổ biến là **Idempotency-Key**: client sinh một UUID cho mỗi thao tác, server lưu kết quả theo key đó và trả lại kết quả cũ nếu gặp key trùng.

:::pitfall[GET có side effect sẽ bị crawler, prefetch và cache kích hoạt]{level=junior}
**GET không được có side effect.** Crawler, prefetch của trình duyệt, cache đều coi GET là an toàn. Một link `GET /users/34/delete` có thể bị bot "click" và xoá dữ liệu thật.
:::

Ví dụ Idempotency-Key gọn trong Spring:

```java
@PostMapping("/v1/orders")
public ResponseEntity<OrderResponse> create(
        @RequestHeader("Idempotency-Key") String key,
        @Valid @RequestBody CreateOrderRequest request) {
    // findOrCreate: nếu key đã có, trả lại kết quả cũ; nếu chưa, tạo đơn và lưu key
    // trong cùng transaction, cột key có UNIQUE constraint để chặn hai request đồng thời
    OrderResponse response = orderService.createOnce(key, request);
    return ResponseEntity
            .created(URI.create("/v1/orders/" + response.id()))
            .body(response);
}
```

### 2.5. HTTP status code

Status code chia thành năm nhóm: `1xx` thông tin, `2xx` thành công, `3xx` chuyển hướng, `4xx` lỗi do client, `5xx` lỗi do server. Bảng dưới gồm các mã slide nêu và vài mã quan trọng khác:

| Mã | Ý nghĩa | Khi nào dùng |
| --- | --- | --- |
| 200 OK | Thành công, có body | GET, PUT/PATCH trả về resource |
| 201 Created | Đã tạo resource | POST (hoặc PUT tạo mới); kèm header `Location` |
| 202 Accepted | Đã nhận, xử lý sau | Job bất đồng bộ |
| 204 No Content | Thành công, không có body | DELETE, PUT không trả body |
| 301 / 308 | Chuyển hướng vĩnh viễn | Đổi URL; 308 giữ nguyên method |
| 304 Not Modified | Dùng bản cache | Conditional GET với ETag |
| 400 Bad Request | Request sai cú pháp hoặc không hợp lệ | JSON hỏng, thiếu field |
| 401 Unauthorized | **Chưa xác thực** | Thiếu hoặc sai token |
| 403 Forbidden | Đã biết bạn là ai nhưng **không có quyền** | User thường gọi API admin |
| 404 Not Found | Không có resource | Id không tồn tại |
| 405 Method Not Allowed | Method không được hỗ trợ trên URL | `DELETE /orders` khi chỉ có GET/POST |
| 409 Conflict | Xung đột trạng thái | Email đã tồn tại, version lệch |
| 422 Unprocessable Content | Cú pháp đúng nhưng vi phạm nghiệp vụ | Ngày kết thúc trước ngày bắt đầu |
| 429 Too Many Requests | Bị rate limit | Kèm `Retry-After` |
| 500 Internal Server Error | Lỗi không lường trước | Bug, exception chưa bắt |
| 502 Bad Gateway | Gateway nhận response lỗi từ upstream | Nginx gọi app đã chết |
| 503 Service Unavailable | Tạm thời không phục vụ được | Quá tải, bảo trì; kèm `Retry-After` |
| 504 Gateway Timeout | Upstream không trả lời kịp | App xử lý quá lâu |

Hai lưu ý:

- Tên "401 Unauthorized" là di sản lịch sử; nghĩa đúng là **unauthenticated**. Lỗi phân quyền là 403.

:::pitfall[Trả 200 cho mọi lỗi làm hỏng monitoring, retry và cache]{level=junior}
Đừng trả `200` kèm `{"success": false}` cho mọi lỗi. Monitoring, retry policy, cache và client đều dựa vào status code. Phân biệt rõ 4xx (client sửa request, không nên retry) và 5xx (có thể retry với backoff).
:::

### 2.6. HTTP/1.1, HTTP/2, HTTP/3 và chuyện connection

Slide chỉ nói "HTTP chạy trên TCP". Phỏng vấn hay hỏi tiếp: các phiên bản HTTP khác nhau ở đâu, và điều đó ảnh hưởng gì tới code backend.

| | HTTP/1.1 | HTTP/2 | HTTP/3 |
| --- | --- | --- | --- |
| Định dạng | Text | Binary frame | Binary frame |
| Transport | TCP | TCP (trình duyệt chỉ dùng HTTP/2 kèm TLS) | QUIC trên UDP, TLS 1.3 nằm sẵn trong QUIC |
| Nhiều request song song | Một connection xử lý từng request một; trình duyệt mở khoảng 6 connection mỗi host | **Multiplexing**: nhiều stream trên một connection | Multiplexing, các stream độc lập nhau |
| Head-of-line blocking | Có ở tầng HTTP: request sau chờ request trước | Hết ở tầng HTTP nhưng còn ở tầng TCP: mất một gói thì mọi stream cùng chờ | Hết: mất gói chỉ làm chậm đúng stream đó |
| Header | Gửi lặp lại nguyên văn mỗi request | Nén bằng HPACK | Nén bằng QPACK |
| Thiết lập kết nối | TCP + TLS 1.3: khoảng 2 RTT | Như HTTP/1.1 | 1 RTT, kết nối lại có thể 0-RTT |

Hệ quả cho người viết backend:

- **Dùng lại connection.** Mỗi lần mở TCP + TLS mất vài round-trip và CPU cho handshake. HTTP/1.1 đã có *keep-alive* (connection được giữ lại sau response), và mọi HTTP client tử tế đều có **connection pool**. Vì vậy client HTTP (`HttpClient` của JDK, `RestClient`, `WebClient`) nên được tạo **một lần** rồi dùng chung, ví dụ làm một bean. Tạo client mới cho mỗi request là bỏ pool đi, trả giá handshake mỗi lần và có thể làm cạn port tạm (ephemeral port) vì quá nhiều connection nằm ở trạng thái `TIME_WAIT`.
- **HTTP/2 giữa các service.** gRPC chạy trên HTTP/2 nên hưởng multiplexing và streaming. Tomcat trong Spring Boot bật HTTP/2 bằng `server.http2.enabled=true`; nhưng nếu đã terminate TLS ở load balancer thì đoạn LB → app thường vẫn là HTTP/1.1, và vậy cũng ổn.
- **HTTP/3** thường chỉ xuất hiện ở CDN hoặc load balancer phía trước. Ứng dụng Java phía sau hiếm khi phải tự nói QUIC.

```java
// Tạo một lần, dùng chung cho cả ứng dụng: client tự giữ connection pool
HttpClient client = HttpClient.newBuilder()
        .version(HttpClient.Version.HTTP_2)          // tự hạ xuống HTTP/1.1 nếu server không hỗ trợ
        .connectTimeout(Duration.ofSeconds(2))       // thời gian tối đa để mở kết nối
        .build();

HttpRequest request = HttpRequest.newBuilder(URI.create("https://example.com/"))
        .timeout(Duration.ofSeconds(5))              // thời gian tối đa chờ response
        .header("Accept", "application/json")
        .GET()
        .build();

HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());
System.out.println(response.version() + " " + response.statusCode());   // HTTP_2 200
```

:::pitfall[HTTP client không đặt timeout có thể treo thread vô thời hạn]{level=mid}
`HttpURLConnection` (và `SimpleClientHttpRequestFactory`, factory mặc định của `RestTemplate`) có connect timeout và read timeout mặc định bằng 0, nghĩa là **chờ vô hạn**; `HttpClient` của JDK cũng không có timeout cho request nếu bạn không đặt. Khi một service phía sau bị treo, mỗi request gọi sang nó giữ một thread của Tomcat (mặc định 200 thread). Thread hết thì toàn bộ service của bạn ngừng phục vụ, kể cả những API không liên quan. Luôn đặt connect timeout (1–2 giây) và read timeout theo SLA của từng dependency, chỉ retry với method idempotent (có backoff), và thêm circuit breaker cho dependency hay chập chờn.
:::

Với Spring, timeout đặt ở request factory của `RestClient`:

```java
@Bean
RestClient paymentClient(RestClient.Builder builder) {
    var factory = new SimpleClientHttpRequestFactory();
    factory.setConnectTimeout(Duration.ofSeconds(2));
    factory.setReadTimeout(Duration.ofSeconds(5));
    return builder.baseUrl("https://payments.internal").requestFactory(factory).build();
}
```

### 2.7. CORS: vì sao Postman gọi được còn trình duyệt thì không

Trình duyệt áp **same-origin policy**: JavaScript của trang `https://app.example.com` không được đọc response từ một *origin* khác (khác scheme, host hoặc port), ví dụ `https://api.example.com`. **CORS** (Cross-Origin Resource Sharing) là cách server báo cho trình duyệt biết origin nào được phép.

- Request "đơn giản" (GET, hoặc POST với content type của form, không có header tuỳ chỉnh): trình duyệt gửi luôn kèm header `Origin`. Nếu response không có `Access-Control-Allow-Origin` khớp, trình duyệt **không cho JavaScript đọc** response. Lưu ý là request vẫn đã tới server và đã được xử lý.
- Các request còn lại (PUT, PATCH, DELETE, `Content-Type: application/json`, header `Authorization`...): trình duyệt gửi trước một request **preflight** `OPTIONS` để hỏi quyền, được phép rồi mới gửi request thật.

```mermaid
sequenceDiagram
  participant B as Trình duyệt (app.example.com)
  participant A as API (api.example.com)
  B->>A: OPTIONS /api/v1/orders/7 (Origin, Access-Control-Request-Method: PATCH)
  A-->>B: 204 + Access-Control-Allow-Origin: https://app.example.com, Allow-Methods, Allow-Headers, Max-Age
  B->>A: PATCH /api/v1/orders/7 (Origin, Authorization)
  A-->>B: 200 + Access-Control-Allow-Origin: https://app.example.com
```

Cấu hình trong Spring MVC:

```java
@Configuration
class CorsConfig implements WebMvcConfigurer {
    @Override
    public void addCorsMappings(CorsRegistry registry) {
        registry.addMapping("/api/**")
                .allowedOrigins("https://app.example.com")        // liệt kê cụ thể, không dùng "*"
                .allowedMethods("GET", "POST", "PUT", "PATCH", "DELETE")
                .allowedHeaders("Authorization", "Content-Type", "Idempotency-Key")
                .allowCredentials(true)
                .maxAge(3600);                                     // trình duyệt cache kết quả preflight 1 giờ
    }
}
```

Nếu dùng Spring Security, phải bật thêm `http.cors(Customizer.withDefaults())`; nếu không, filter bảo mật chạy trước Spring MVC sẽ chặn preflight (không có token) bằng 401/403 và trình duyệt báo "lỗi CORS" dù cấu hình ở trên đúng.

:::pitfall[CORS không bảo vệ API khỏi client tuỳ ý]{level=mid}
CORS do **trình duyệt** thực thi. curl, Postman hay một server khác bỏ qua nó hoàn toàn, nên đó là lý do Postman gọi được còn trình duyệt thì không. CORS bảo vệ *người dùng* khỏi một trang độc hại đọc dữ liệu bằng phiên đăng nhập của họ, chứ không bảo vệ API: xác thực và phân quyền vẫn phải làm ở server. Hai lỗi cấu hình hay gặp: `Access-Control-Allow-Origin: *` không dùng chung được với credentials, và "sửa" bằng cách phản chiếu mọi `Origin` gửi lên, khiến trang web bất kỳ cũng đọc được dữ liệu của người dùng đang đăng nhập.
:::

## Câu hỏi phỏng vấn

### Junior

:::interview[Khác nhau giữa HTTP và HTTPS?]{level=junior}

HTTPS là HTTP chạy trên TLS. TLS mã hoá dữ liệu, đảm bảo dữ liệu không bị sửa trên đường truyền, và xác thực server bằng certificate do CA ký. HTTP thuần gửi plaintext, ai đứng giữa cũng đọc và sửa được. Mặc định HTTP dùng port 80, HTTPS dùng 443.
:::

:::interview[PUT và PATCH khác nhau thế nào?]{level=junior}

PUT thay thế toàn bộ resource bằng bản thể client gửi lên; field nào không gửi coi như bị xoá hoặc về mặc định. PUT idempotent. PATCH chỉ sửa những phần được gửi; có idempotent hay không tuỳ cách định nghĩa thao tác (gán giá trị thì có, tăng giảm thì không).
:::

:::interview[401 và 403 khác nhau ra sao?]{level=junior}

401 nghĩa là chưa xác thực: thiếu token hoặc token sai/hết hạn, client cần đăng nhập lại. 403 nghĩa là server biết bạn là ai nhưng bạn không có quyền với resource đó; đăng nhập lại cũng không giúp gì.
:::

:::interview[Mã 4xx và 5xx khác nhau thế nào? Client nên retry loại nào?]{level=junior}
4xx là lỗi phía client: request sai, thiếu xác thực, không có quyền, xung đột trạng thái. Gửi lại y nguyên vẫn lỗi, nên không retry, trừ 429 (đợi theo `Retry-After`) và 408. 5xx là lỗi phía server hoặc upstream; 502, 503, 504 thường là tạm thời nên có thể retry với exponential backoff kèm jitter và giới hạn số lần. 500 do bug thì retry hiếm khi giúp. Retry tự động chỉ an toàn với method idempotent hoặc request có Idempotency-Key.
:::

:::interview[Client và server khác nhau thế nào? "Server" là cái máy hay là chương trình?]{level=junior}
Client là bên chủ động gửi request, server là bên chạy liên tục để chờ và trả lời request. "Server" có thể là máy (vật lý, VM, container) hoặc tiến trình đang lắng nghe trên một port, như Tomcat nhúng nghe 8080. Đó là vai trò trong một lần giao tiếp: một service vừa là server với trình duyệt vừa là client khi gọi database hay service khác.
:::

### Mid

:::interview[Safe và idempotent là gì? Cho ví dụ.]{level=mid}

Safe: không làm thay đổi trạng thái server (GET, HEAD, OPTIONS). Idempotent: gọi một hay nhiều lần thì trạng thái cuối như nhau (mọi method safe, cộng PUT và DELETE). POST không idempotent. Response có thể khác nhau (DELETE lần hai trả 404) mà vẫn idempotent vì ta xét trạng thái server.
:::

:::interview[Làm sao để client retry POST tạo đơn hàng mà không tạo trùng?]{level=mid}

Dùng Idempotency-Key: client sinh một UUID cho mỗi thao tác và gửi trong header. Server lưu key cùng kết quả trong cùng transaction với việc tạo đơn, cột key có unique constraint để chặn hai request song song. Gặp lại key thì trả kết quả đã lưu. Key có thời hạn (ví dụ 24 giờ).
:::

:::interview[HTTP/2 cải thiện gì so với HTTP/1.1, và HTTP/3 giải quyết thêm vấn đề gì?]{level=mid}
HTTP/2 dùng binary frame, ghép nhiều stream trên một connection (multiplexing) nên hết cảnh request sau chờ request trước ở tầng HTTP, và nén header bằng HPACK. Nhưng nó vẫn chạy trên TCP: mất một gói thì mọi stream trên connection đó cùng chờ (head-of-line blocking ở tầng TCP). HTTP/3 chạy trên QUIC (UDP), mỗi stream được truyền độc lập nên mất gói chỉ ảnh hưởng stream đó; TLS 1.3 nằm sẵn trong QUIC nên bắt tay 1 RTT, kết nối lại có thể 0-RTT, và connection sống sót khi client đổi mạng (Wi-Fi sang 4G).
:::

:::interview[CORS là gì? Vì sao Postman gọi API được mà trình duyệt lại báo lỗi CORS?]{level=mid}
Trình duyệt áp same-origin policy: script của origin A không được đọc response từ origin B, trừ khi B trả header `Access-Control-Allow-Origin` cho phép A. Với request không "đơn giản" (JSON, PUT/PATCH/DELETE, header Authorization), trình duyệt gửi preflight `OPTIONS` trước. Postman và curl không phải trình duyệt nên không áp chính sách này. Sửa đúng là cấu hình CORS ở server với danh sách origin cụ thể (và bật CORS trong Spring Security để preflight không bị chặn), không phải tắt kiểm tra ở client. CORS không thay thế xác thực.
:::

### Senior

:::interview[TLS terminate ở load balancer thì ảnh hưởng gì tới ứng dụng?]{level=senior}

App nhận HTTP thuần nên phải tin vào header `X-Forwarded-Proto/For/Host` (hoặc `Forwarded`) để biết scheme, IP client thật và sinh redirect/link đúng; chỉ tin các header này khi đến từ proxy tin cậy. Đoạn LB tới app không mã hoá, nên với dữ liệu nhạy cảm hoặc yêu cầu compliance thì dùng mã hoá lại hoặc mTLS trong service mesh. Việc xoay vòng certificate tập trung ở LB.
:::

:::interview[Một API bên thứ ba bị chậm làm sập cả service của bạn. Vì sao, và bạn phòng thế nào?]{level=senior}
Mỗi request gọi sang dependency chậm giữ một thread của server (Tomcat mặc định 200 thread). Không có timeout thì thread chờ mãi, pool cạn, và mọi API khác cũng không được phục vụ: lỗi lan từ một dependency ra cả hệ thống. Phòng: connect và read timeout cho mọi lời gọi ra ngoài; retry có giới hạn, có backoff, chỉ với thao tác idempotent; circuit breaker (Resilience4j) để ngắt nhanh khi dependency đang lỗi; bulkhead (pool hoặc semaphore riêng cho từng dependency) để một dependency không ăn hết tài nguyên; fallback hoặc trả 503 sớm. Kèm metric về latency và tỉ lệ lỗi của từng dependency để biết khi nào nó xuống cấp.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| idempotent | /ˌaɪ.dəmˈpoʊ.tənt/ | gọi nhiều lần cho cùng kết quả trạng thái | "PUT is idempotent, so the client can safely retry it after a timeout." |
| safe method | /seɪf ˈmeθ.əd/ | method không thay đổi trạng thái | "GET is a safe method, so it must never have side effects." |
| status code | /ˈsteɪ.təs koʊd/ | mã trạng thái HTTP | "We return 409 when the email is already taken." |
| handshake | /ˈhænd.ʃeɪk/ | bắt tay (thiết lập kết nối) | "TLS 1.3 completes the handshake in one round trip." |
| certificate | /sərˈtɪf.ɪ.kət/ | chứng chỉ số | "The browser verifies the certificate chain up to a trusted root CA." |
| terminate (TLS) | /ˈtɜːr.mɪ.neɪt/ | kết thúc mã hoá tại một điểm | "We terminate TLS at the load balancer." |
| retry | /ˌriːˈtraɪ/ | thử lại | "Clients should retry 503 responses with exponential backoff." |
| multiplexing | /ˈmʌl.tɪ.plek.sɪŋ/ | ghép nhiều luồng trên một kết nối | "HTTP/2 multiplexes many requests over a single TCP connection." |
| head-of-line blocking | /hed əv laɪn ˈblɑː.kɪŋ/ | nghẽn đầu hàng | "One lost packet causes head-of-line blocking for every HTTP/2 stream on that connection." |
| same-origin policy | /seɪm ˈɔːr.ɪ.dʒɪn ˈpɑː.lə.si/ | chính sách cùng nguồn | "The same-origin policy stops scripts from reading responses from other origins." |
| preflight request | /ˈpriː.flaɪt rɪˈkwest/ | request thăm dò trước (CORS) | "The browser sends a preflight request before a cross-origin PATCH." |
| connection pool | /kəˈnek.ʃən puːl/ | bể kết nối dùng lại | "We share one HTTP client so its connection pool is reused." |
| timeout | /ˈtaɪm.aʊt/ | thời gian chờ tối đa | "Every outbound call has a connect timeout and a read timeout." |

## Tổng kết

- Máy tính trên Internet định danh bằng IP; DNS dịch tên miền sang IP; TCP/TLS/HTTP xếp chồng lên nhau để chuyển request.
- Web truyền thống trả HTML/CSS/JS; mô hình Web API trả dữ liệu JSON cho nhiều loại client.
- Hiểu ngữ nghĩa HTTP (safe, idempotent, status code) quan trọng hơn thuộc lòng danh sách method.
- HTTP/2 ghép nhiều request trên một connection, HTTP/3 chuyển sang QUIC để hết head-of-line blocking. Client HTTP phải được dùng chung (connection pool) và luôn có timeout.
- CORS là cơ chế của trình duyệt để bảo vệ người dùng, không thay thế được xác thực ở server.

**Đọc tiếp:** [Phần 2: Thiết kế REST API và Spring Boot](/posts/thiet-ke-rest-api-spring-boot) dùng các ngữ nghĩa trên để đặt URL, phân trang và thiết kế format lỗi. Sau đó, [REST API nâng cao](/posts/thiet-ke-rest-api-nang-cao) đi sâu hơn: định nghĩa chặt của safe và idempotent, URL khi đi qua API gateway, cursor pagination và sắp xếp an toàn ở quy mô lớn.

---

Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
