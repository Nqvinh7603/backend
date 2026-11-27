---
title: "Một request HTTP đi qua đâu: DNS, TLS, method, status code, HTTP/2, HTTP/3 và CORS"
description: "Lần theo một request từ DNS, TCP, TLS tới HTTP để hiểu vì sao retry POST tạo đơn trùng, vì sao thiếu timeout làm sập service, chọn status code, HTTP/2 hay HTTP/3, và vì sao Postman gọi được mà trình duyệt báo lỗi CORS; kèm cách duyệt HTTP client do AI viết."
date: 2026-11-17
area: api-web
level: mid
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
Gõ URL thì trình duyệt hỏi **DNS** lấy IP, mở **TCP** (kết nối tin cậy), bắt tay **TLS** (mã hoá), rồi mới gửi HTTP request.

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

## 1. Vấn đề thật

App mobile gửi `POST /v1/orders` 1.250.000 đ. Server ghi đơn xong thì 4G rớt, app không nhận response và tự gửi lại: khách có hai đơn, bị trừ tiền hai lần. Cùng tuần, service thanh toán treo 40 giây; client gọi nó không có timeout, 200 thread Tomcat kẹt hết, cả API trả 503.

## 2. Vì sao request "đơn giản" vẫn hỏng

**Ý chính:** một request đi qua nhiều chặng, chặng nào cũng hỏng được, và khi không có response thì client **không biết** server đã xử lý hay chưa.

```mermaid
sequenceDiagram
  participant C as Client
  participant D as DNS
  participant S as Server
  C->>D: api.example.com là IP nào?
  D-->>C: 93.184.215.14
  C->>S: TCP handshake (hoặc QUIC với HTTP/3)
  C->>S: TLS handshake, kiểm certificate
  C->>S: POST /v1/orders
  S->>S: ghi đơn vào DB
  S--xC: response mất trên đường
  Note over C: Timeout: gửi lại hay không?
```

| Chặng | Hỏng thế nào | Client thấy |
| --- | --- | --- |
| DNS, TCP, TLS | sai IP, port đóng, certificate hết hạn | lỗi kết nối, **chắc chắn** chưa xử lý |
| Server xử lý | chậm, treo, lỗi | 5xx, hoặc chờ mãi nếu không có timeout |
| Response về | mất gói, mạng rớt | timeout, **không biết** đã xử lý chưa |

Đây không phải chuyện của Java: client Go, Node hay Python, gateway hay message queue đều gặp. Lời giải chung là **idempotency** (gửi lại không đổi kết quả) và **timeout** ở mọi lời gọi ra ngoài.

## 3. Mô hình tư duy

**Ý chính:** với mỗi lời gọi, trả lời ba câu: gửi lại có an toàn không (method), lỗi là của ai (status code), chờ tối đa bao lâu (timeout).

| Kỹ thuật | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Retry tự động có backoff | GET, PUT, DELETE; lỗi 502/503/504, 429, lỗi kết nối | POST, PATCH không có Idempotency-Key; lỗi 4xx khác |
| Idempotency-Key + UNIQUE | tạo đơn, chuyển tiền, mọi POST có tiền | GET, PUT vốn đã idempotent |
| HTTP/2 | nhiều request song song tới cùng host, gRPC | đoạn LB → app đã ổn với HTTP/1.1 |
| HTTP/3 (QUIC) | client di động, mạng hay mất gói, thường bật ở CDN | service nội bộ trong data center |
| Cấu hình CORS | trình duyệt ở origin khác gọi API | thay cho xác thực; client là server hay mobile app |

## 4. Trong Java

**Ý chính:** một client dùng chung cho cả ứng dụng, có connect timeout và request timeout; chỉ retry thứ idempotent.

```java
// Tạo một lần (bean), dùng chung: client giữ connection pool
HttpClient client = HttpClient.newBuilder()
        .version(HttpClient.Version.HTTP_2)      // tự hạ xuống HTTP/1.1 nếu server không hỗ trợ
        .connectTimeout(Duration.ofSeconds(2))   // tối đa để mở kết nối
        .build();

HttpRequest request = HttpRequest.newBuilder(URI.create("https://example.com/"))
        .timeout(Duration.ofSeconds(5))          // tối đa chờ response
        .header("Accept", "application/json")
        .GET()
        .build();

HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());
System.out.println(response.version() + " " + response.statusCode());   // HTTP_2 200
```

Với Spring, dùng `RestClient` (timeout đặt ở request factory); `RestTemplate` bị đánh dấu deprecated từ Spring Framework 7.1. Ngôn ngữ khác: Go đặt `http.Client{Timeout: ...}` vì mặc định không có timeout; Node.js dùng `AbortSignal.timeout(...)` với `fetch`; C# dùng chung một `HttpClient` (hoặc `IHttpClientFactory`).

::::deep[Internet hoạt động thế nào: IP, DNS, TCP, port, client và server]
Mỗi máy có một IP; trình duyệt hỏi DNS lấy IP, mở TCP, bắt tay TLS, rồi mới gửi HTTP.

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

| Thành phần | Vai trò |
| --- | --- |
| IP address | Định danh một network interface, như số nhà |
| DNS | Tên miền → IP, cache theo TTL ở trình duyệt, OS, resolver |
| IP | Định tuyến gói qua router, không đảm bảo tới nơi hay thứ tự |
| TCP | Kết nối tin cậy; **port** chọn ứng dụng (80 HTTP, 443 HTTPS, 8080 khi dev) |
| HTTP | Tầng ứng dụng, trên TCP (HTTP/1.1, HTTP/2) hoặc QUIC/UDP (HTTP/3) |

Client/server là **vai trò trong một lần giao tiếp**: service A gọi service B thì A là client, dù A là server với trình duyệt.

DNS cache theo TTL (thời gian sống của bản cache), cả ở resolver của nhà mạng. TCP đánh số thứ tự, gửi lại gói mất, kiểm soát luồng. *Client* là bên **chủ động gửi** request (trình duyệt, app điện thoại, service khác); *server* chạy liên tục, **chờ** request rồi trả lời, có địa chỉ cố định.

Mỗi server cung cấp một loại dịch vụ qua giao thức riêng: **web server** phục vụ trang web và API qua HTTP(S), **mail server** nhận và chuyển email qua SMTP (đọc thư bằng IMAP/POP3), **DNS server** trả lời câu hỏi tên miền. Mỗi máy có IP riêng (ví dụ PC của bạn `104.28.254.74`, mail server `172.33.17.88`, web server `138.98.66.90`), và tất cả nói chuyện với nhau qua chuỗi router, chính là Internet. Máy client thì bật tắt tuỳ ý; server cần IP tĩnh hoặc tên miền.

Chữ "server" có hai nghĩa, phỏng vấn hay lẫn: **máy** (vật lý, máy ảo, container) và **tiến trình server** đang lắng nghe trên một port, ví dụ Tomcat nhúng trong app Spring Boot nghe 8080. Một máy có thể chạy nhiều tiến trình server (web ở 443, database ở 3306).

Mô hình phân tầng đơn giản hoá:

| Tầng | Giao thức ví dụ | Nhiệm vụ |
| --- | --- | --- |
| Application | HTTP, DNS, SMTP | Ý nghĩa của dữ liệu |
| Transport | TCP, UDP, QUIC | Kết nối giữa hai tiến trình, tin cậy hay không |
| Network | IP | Định tuyến giữa các máy |
| Link | Ethernet, Wi-Fi | Truyền khung dữ liệu trong một mạng vật lý |
::::

::::deep[Web truyền thống (server-side rendering) và Web API]
Client gửi HTTP request, server trả HTML dựng sẵn hoặc chỉ dữ liệu JSON.

**Server-side rendering:** mỗi lần chuyển trang, server render HTML mới; SEO tốt nhưng khó dùng chung cho mobile app. Phía Spring, request đi qua `DispatcherServlet` tới controller, rồi `ViewResolver` biến tên view thành HTML: xem [bài Spring MVC](/posts/spring-mvc-dispatcherservlet-va-view).

Server-side rendering dùng JSP, Thymeleaf, PHP...; đơn giản, nhưng server gánh cả giao diện. Ba loại file, như một ngôi nhà:

- **HTML**: cấu trúc và nội dung (khung, tường).
- **CSS**: trình bày, màu, font, bố cục (sơn, nội thất).
- **JavaScript**: hành vi và tương tác (điện nước giúp nhà "hoạt động").

**Web API:** server chỉ trả **dữ liệu** (thường JSON); SPA, mobile app hay service khác tự vẽ giao diện. Bài này tập trung vào mô hình này.

```mermaid
flowchart LR
  W[Web SPA] -->|JSON qua HTTP| API[Backend API]
  M[Mobile app] -->|JSON qua HTTP| API
  P[Service đối tác] -->|JSON qua HTTP| API
  API --> DB[(Database)]
```
::::

::::deep[HTTP và HTTPS: TLS, forward secrecy, TLS termination]
HTTP không mã hoá, ai đứng giữa cũng đọc và sửa được; HTTPS là HTTP trên **TLS**.

| TLS cho | Nghĩa |
| --- | --- |
| Bảo mật (confidentiality) | Nội dung mã hoá đối xứng bằng khoá phiên |
| Toàn vẹn (integrity) | Dữ liệu bị sửa trên đường sẽ bị phát hiện |
| Xác thực server (authentication) | Certificate do CA ký chứng minh đúng `example.com` |

:::pitfall[SSL đã bị khai tử: chỉ bật TLS 1.2 và TLS 1.3]{level=junior}
SSL 3.0 dính lỗ hổng POODLE; "SSL" chỉ còn là cách gọi quen miệng. TLS 1.0 và 1.1 cũng đã bị IETF khai tử (RFC 8996).
:::

```mermaid
sequenceDiagram
  participant C as Client
  participant S as Server
  C->>S: ClientHello (cipher hỗ trợ, key share)
  S-->>C: ServerHello (key share) + Certificate + Finished
  Note over C: Kiểm tra certificate chain tới root CA tin cậy, tính khoá phiên
  C->>S: Finished + HTTP request đã mã hoá
```

TLS thường **terminate ở load balancer hoặc ingress**; app biết request gốc là HTTPS qua `X-Forwarded-Proto`.

- HTTP (HyperText Transfer Protocol) là giao thức request/response, dạng text (HTTP/1.1) hoặc binary frame (HTTP/2, HTTP/3). Ví dụ người đứng giữa: Wi-Fi quán cà phê, proxy. CA là tổ chức cấp chứng chỉ được trình duyệt tin.
- Khoá phiên tạo bằng trao đổi khoá tạm (ECDHE) nên có **forward secrecy**: lộ private key của server sau này cũng không giải mã được phiên cũ. Mã hoá bất đối xứng chỉ dùng lúc bắt tay; dữ liệu dùng mã hoá đối xứng (AES-GCM, ChaCha20) vì nhanh hơn nhiều.
- Terminate là giải mã xong ở LB (Nginx, ALB). Phía sau là HTTP thuần trong mạng nội bộ, hoặc mTLS nếu cần zero-trust. Spring Boot: `server.forward-headers-strategy=framework`; từ Spring Boot 4.2 property này deprecated, thay bằng `server.request.header.forwarded.strategy`.
::::

::::deep[HTTP method: safe, idempotent, Idempotency-Key và bảng CRUD]
Cần thuộc **safe** và **idempotent** của từng method; idempotency quyết định retry có an toàn không.

| Method | Dùng để | Safe | Idempotent | Có body |
| --- | --- | --- | --- | --- |
| GET | Đọc resource | Có | Có | Không nên |
| HEAD | Như GET nhưng chỉ lấy header | Có | Có | Không |
| OPTIONS | Hỏi server hỗ trợ gì (CORS preflight) | Có | Có | Không |
| POST | Tạo mới, hoặc hành động không khớp method nào | Không | **Không** | Có |
| PUT | Thay thế toàn bộ resource (hoặc tạo tại URL đã biết) | Không | Có | Có |
| PATCH | Sửa một phần | Không | Không đảm bảo | Có |
| DELETE | Xoá resource | Không | Có | Thường không |

Mạng có thể timeout *sau khi* server đã xử lý, rồi client retry: POST (tạo đơn, chuyển tiền) có thể tạo trùng. Cách chữa: **Idempotency-Key**, server lưu kết quả theo key và trả lại khi gặp key trùng.

:::pitfall[Idempotent không có nghĩa là response giống nhau]{level=mid}
`DELETE /users/34` lần đầu `204`, lần hai `404`: trạng thái vẫn như nhau nên vẫn idempotent.
:::

:::pitfall[GET có side effect sẽ bị crawler, prefetch và cache kích hoạt]{level=junior}
Link `GET /users/34/delete` có thể bị bot "click" và xoá dữ liệu thật.
:::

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

**CRUD tương ứng với method nào.** Đây là quy ước của REST, không phải luật của HTTP:

| Thao tác CRUD | HTTP method | Ví dụ |
| --- | --- | --- |
| Create | `POST` (vào collection) | `POST /api/v1/courses` |
| Read | `GET` | `GET /api/v1/courses/12` |
| Update | `PUT` (thay toàn bộ) hoặc `PATCH` (sửa một phần) | `PATCH /api/v1/courses/12` |
| Delete | `DELETE` | `DELETE /api/v1/courses/12` |

Nhiều bảng chỉ ghi Update → PUT, nhưng thực tế phần lớn thao tác sửa là PATCH. Hành động không khớp CRUD (huỷ đơn, đánh dấu bài học đã xong) thường là `POST` lên sub-resource, ví dụ `POST /orders/145/cancel` (xem [phần 2](/posts/thiet-ke-rest-api-spring-boot)).

**PUT idempotent** vì gửi cùng một bản thể đầy đủ bao nhiêu lần cũng ra bản thể đó. **PATCH** thì tuỳ: `{"age": 30}` idempotent, `{"op": "increment", "path": "/balance", "value": 10}` thì không.

Retry do client, proxy hay thư viện HTTP; GET/PUT/DELETE retry an toàn. Idempotency-Key: client sinh một UUID cho mỗi thao tác. **GET không được có side effect** vì crawler, prefetch của trình duyệt và cache đều coi GET là an toàn.
::::

::::deep[HTTP status code: bảng đầy đủ và mã nào nên retry]
`1xx` thông tin, `2xx` thành công, `3xx` chuyển hướng, `4xx` lỗi client, `5xx` lỗi server.

| Mã | Ý nghĩa | Khi nào dùng |
| --- | --- | --- |
| 200 OK | Thành công, có body | GET, PUT/PATCH trả về resource |
| 201 Created | Đã tạo resource | POST (hoặc PUT tạo mới); kèm header `Location` |
| 204 No Content | Thành công, không có body | DELETE, PUT không trả body |
| 400 Bad Request | Request sai cú pháp hoặc không hợp lệ | JSON hỏng, thiếu field |
| 401 Unauthorized | **Chưa xác thực** | Thiếu hoặc sai token |
| 403 Forbidden | Đã biết bạn là ai nhưng **không có quyền** | User thường gọi API admin |
| 404 Not Found | Không có resource | Id không tồn tại |
| 409 Conflict | Xung đột trạng thái | Email đã tồn tại, version lệch |
| 429 Too Many Requests | Bị rate limit | Kèm `Retry-After` |
| 500 Internal Server Error | Lỗi không lường trước | Bug, exception chưa bắt |
| 503 Service Unavailable | Tạm thời không phục vụ được | Quá tải, bảo trì; kèm `Retry-After` |

"401 Unauthorized" là tên lịch sử; nghĩa đúng là **unauthenticated**.

:::pitfall[Trả 200 cho mọi lỗi làm hỏng monitoring, retry và cache]{level=junior}
Đừng trả `200` kèm `{"success": false}`; 4xx thì client sửa request, 5xx thì retry với backoff.
:::

| Mã | Ý nghĩa | Khi nào dùng |
| --- | --- | --- |
| 202 Accepted | Đã nhận, xử lý sau | Job bất đồng bộ |
| 301 / 308 | Chuyển hướng vĩnh viễn | Đổi URL; 308 giữ nguyên method |
| 304 Not Modified | Dùng bản cache | Conditional GET với ETag |
| 405 Method Not Allowed | Method không được hỗ trợ trên URL | `DELETE /orders` khi chỉ có GET/POST |
| 422 Unprocessable Content | Cú pháp đúng nhưng vi phạm nghiệp vụ | Ngày kết thúc trước ngày bắt đầu |
| 502 Bad Gateway | Gateway nhận response lỗi từ upstream | Nginx gọi app đã chết |
| 504 Gateway Timeout | Upstream không trả lời kịp | App xử lý quá lâu |

Lỗi phân quyền là 403. Monitoring, retry và cache đều dựa vào status code; 4xx không nên retry (trừ 408, 429), 502/503/504 retry với backoff.
::::

::::deep[HTTP/1.1, HTTP/2, HTTP/3, connection pool và timeout]
Với backend, quan trọng hơn cả phiên bản là dùng chung HTTP client và luôn đặt timeout.

| | HTTP/1.1 | HTTP/2 | HTTP/3 |
| --- | --- | --- | --- |
| Transport | TCP | TCP | QUIC trên UDP |
| Song song | ~6 connection mỗi host | **Multiplexing** trên một connection | Multiplexing, stream độc lập |
| Head-of-line blocking | Ở tầng HTTP | Còn ở tầng TCP | Hết |
| Thiết lập | ~2 RTT | Như HTTP/1.1 | 1 RTT, có thể 0-RTT |
| Định dạng | Text | Binary frame | Binary frame |
| Header | Gửi lặp lại nguyên văn mỗi request | Nén bằng HPACK | Nén bằng QPACK |

Mở TCP + TLS tốn handshake, nên tạo client (`HttpClient` của JDK, `RestClient`, `WebClient`) **một lần** rồi dùng chung để giữ **connection pool**.

:::pitfall[HTTP client không đặt timeout có thể treo thread vô thời hạn]{level=mid}
Service phía sau treo thì mỗi request giữ một thread Tomcat (mặc định 200); hết thread là cả service ngừng. Luôn đặt connect timeout (1–2 giây) và read timeout.
:::

```java
@Bean
RestClient paymentClient(RestClient.Builder builder) {
    var factory = new SimpleClientHttpRequestFactory();
    factory.setConnectTimeout(Duration.ofSeconds(2));
    factory.setReadTimeout(Duration.ofSeconds(5));
    return builder.baseUrl("https://payments.internal").requestFactory(factory).build();
}
```

- HTTP/1.1: một connection xử lý từng request một, request sau chờ request trước. HTTP/2 hết nghẽn ở tầng HTTP nhưng mất một gói thì mọi stream cùng chờ; HTTP/3 mất gói chỉ làm chậm đúng stream đó.
- Trình duyệt chỉ dùng HTTP/2 kèm TLS; TLS 1.3 nằm sẵn trong QUIC. Thiết lập ~2 RTT là TCP + TLS 1.3; 0-RTT là khi kết nối lại.
- *Head-of-line blocking* (nghẽn đầu hàng): một gói kẹt ở đầu làm mọi thứ phía sau chờ, như xe chết máy ở làn duy nhất. *RTT*: thời gian một vòng đi về.
- Connection pool là bể connection mở sẵn để dùng lại; handshake tốn vài round-trip và CPU. Client nên làm một bean; tạo mới mỗi request là bỏ pool và trả giá handshake mỗi lần.
- **Keep-alive.** HTTP/1.1 đã giữ connection lại sau response; pool của client dựa vào đó. Tạo client mới cho mỗi request còn có thể làm cạn port tạm (ephemeral port) vì quá nhiều connection nằm ở trạng thái `TIME_WAIT`. Số đo thật một connection mới (DNS + TCP + TLS 1.3, khoảng 166 ms so với 52 ms khi dùng lại) và TIME_WAIT nằm ở bên nào có ở [Mạng máy tính cho backend](/posts/mang-may-tinh-cho-backend-tcp-dns-tls).
- **HTTP/2 giữa các service.** gRPC chạy trên HTTP/2 nên hưởng multiplexing và streaming. Tomcat trong Spring Boot bật HTTP/2 bằng `server.http2.enabled=true`; nhưng nếu đã terminate TLS ở load balancer thì đoạn LB → app thường vẫn là HTTP/1.1, và vậy cũng ổn. Chọn REST hay gRPC giữa backend, và vì sao server push của HTTP/2 coi như đã bị bỏ, có ở [bài giao tiếp đồng bộ](/posts/giao-tiep-dong-bo-rest-grpc-http2).
- **HTTP/3** là chuẩn IETF từ tháng 6/2022 (RFC 9114, chạy trên QUIC RFC 9000), thường chỉ xuất hiện ở CDN hoặc load balancer phía trước. Ứng dụng Java phía sau hiếm khi phải tự nói QUIC. Từ JDK 26, `HttpClient` hỗ trợ HTTP/3 nhưng phải chủ động bật bằng `.version(HttpClient.Version.HTTP_3)`; mặc định vẫn là HTTP/2, server không hỗ trợ thì tự hạ xuống HTTP/2 hoặc HTTP/1.1 (JEP 517).
- **Timeout mặc định.** `HttpURLConnection` (và `SimpleClientHttpRequestFactory`, factory mặc định của `RestTemplate`) có connect timeout và read timeout mặc định bằng 0, tức **chờ vô hạn**; `HttpClient` của JDK cũng không có timeout cho request nếu bạn không đặt. Read timeout đặt theo SLA từng dependency, chỉ retry method idempotent (có backoff), thêm circuit breaker cho dependency hay chập chờn. Với Spring, timeout đặt ở request factory của `RestClient`. Chọn timeout, retry an toàn (backoff, jitter, idempotency key), circuit breaker và bulkhead có ở [Timeout, retry và circuit breaker](/posts/timeout-retry-va-circuit-breaker).
::::

::::deep[CORS: vì sao Postman gọi được còn trình duyệt thì không]
Trình duyệt áp **same-origin policy**; **CORS** là cách server báo origin nào được đọc response. Postman và curl không phải trình duyệt nên bỏ qua.

*Origin* = scheme + host + port: `https://app.example.com` và `https://api.example.com` là hai origin.

| Loại request | Trình duyệt làm gì |
| --- | --- |
| "Đơn giản" (GET, POST form, không header tuỳ chỉnh) | Gửi luôn kèm `Origin`; thiếu `Access-Control-Allow-Origin` khớp thì **không cho JavaScript đọc** response, dù server đã xử lý |
| Còn lại (PUT, PATCH, DELETE, `Content-Type: application/json`, `Authorization`...) | Gửi **preflight** `OPTIONS` trước, được phép mới gửi request thật |

```mermaid
sequenceDiagram
  participant B as Trình duyệt (app.example.com)
  participant A as API (api.example.com)
  B->>A: OPTIONS /api/v1/orders/7 (Origin, Access-Control-Request-Method: PATCH)
  A-->>B: 204 + Access-Control-Allow-Origin: https://app.example.com, Allow-Methods, Allow-Headers, Max-Age
  B->>A: PATCH /api/v1/orders/7 (Origin, Authorization)
  A-->>B: 200 + Access-Control-Allow-Origin: https://app.example.com
```

:::pitfall[CORS không bảo vệ API khỏi client tuỳ ý]{level=mid}
CORS bảo vệ *người dùng*, không bảo vệ API: xác thực và phân quyền vẫn làm ở server. Đừng phản chiếu mọi `Origin` gửi lên.
:::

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

Nếu dùng Spring Security, phải bật thêm `http.cors(Customizer.withDefaults())`. Nếu không, filter bảo mật chạy trước Spring MVC sẽ chặn preflight (không có token) bằng 401/403, và trình duyệt báo "lỗi CORS" dù cấu hình ở trên đúng.

CORS là cách server báo trình duyệt (CORS = Cross-Origin Resource Sharing); same-origin policy: script của một origin không được đọc response từ origin khác. CORS bảo vệ người dùng khỏi trang độc hại đọc dữ liệu bằng phiên đăng nhập của họ. Hai lỗi cấu hình hay gặp: `Access-Control-Allow-Origin: *` không dùng chung được với credentials, và phản chiếu mọi `Origin` khiến trang bất kỳ cũng đọc được dữ liệu của người dùng đang đăng nhập.

Xác thực ở server làm bằng gì (session cookie với cờ bảo mật, hay JWT và refresh token) có ở [Xác thực: session cookie và JWT](/posts/xac-thuc-session-cookie-va-jwt). CORS cũng không chặn được CSRF, vì trình duyệt vẫn *gửi* request kèm cookie, chỉ không cho script đọc response; CSRF, XSS và cấu hình Spring Security 6 nằm ở [Tấn công web và OWASP Top 10](/posts/tan-cong-web-va-owasp-top-10).
::::

::::deep[Tham khảo]
Kiểm tháng 11/2026:

- [RFC 9110 HTTP Semantics](https://www.rfc-editor.org/rfc/rfc9110): định nghĩa safe, idempotent; tên mới "422 Unprocessable Content".
- [RFC 9114 HTTP/3](https://www.rfc-editor.org/rfc/rfc9114) (6/2022) và [RFC 9000 QUIC](https://www.rfc-editor.org/rfc/rfc9000).
- [RFC 8996](https://www.rfc-editor.org/rfc/rfc8996): khai tử TLS 1.0 và 1.1.
- [Spring Boot 4.2 Release Notes](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.2-Release-Notes): `server.forward-headers-strategy` deprecated, thay bằng `server.request.header.forwarded.strategy`.
- [JEP 517: HTTP/3 for the HTTP Client API](https://openjdk.org/jeps/517): JDK 26, phải opt-in, mặc định vẫn HTTP/2.
- [Spring Framework 7.1 deprecated list](https://docs.spring.io/spring-framework/docs/7.1.x/javadoc-api/deprecated-list.html): `RestTemplate` deprecated từ 7.1, dự kiến gỡ ở 8.0, thay bằng `RestClient`.
::::

**Đọc tiếp:** [Phần 2: Thiết kế REST API và Spring Boot](/posts/thiet-ke-rest-api-spring-boot) (URL, phân trang, format lỗi), rồi [REST API nâng cao](/posts/thiet-ke-rest-api-nang-cao) (định nghĩa chặt của safe/idempotent, API gateway, cursor pagination, sắp xếp an toàn ở quy mô lớn). Ví dụ xuyên suốt cụm bài là pet project **E-Learning** (schema ở [Bài tập SQL trên database E-Learning](/posts/bai-tap-sql-e-learning)); hệ thống đặt phòng khách sạn ở [Thực hành backend](/posts/pet-project-thuc-hanh) là ví dụ mẫu khác.

## 5. Làm việc với AI

**Ý chính:** AI viết HTTP client và cấu hình retry rất nhanh, nhưng hay bỏ timeout, retry cả POST, và "sửa" CORS bằng cách mở toang.

**Giao cho AI:** sinh client từ OpenAPI, viết bean `RestClient` theo quy ước repo, liệt kê status code mỗi endpoint trả, viết test WireMock cho timeout và 503.

**Tự kiểm trong code AI viết:**

- [ ] Client là bean dùng chung, không `HttpClient.newHttpClient()` hay `new RestTemplate()` trong method.
- [ ] Có connect timeout và read/request timeout; tìm `setReadTimeout`, `.timeout(`.
- [ ] Retry chỉ cho method idempotent hoặc request có Idempotency-Key; không retry 4xx (trừ 408, 429).
- [ ] Idempotency-Key được chặn bằng UNIQUE constraint, không chỉ `findByKey` rồi `save`.
- [ ] Lỗi trả đúng status code, không `200` kèm `{"success": false}`.
- [ ] CORS liệt kê origin cụ thể; không `*` hay phản chiếu `Origin` khi có credentials.

**Prompt mẫu:**

```text
Viết bean RestClient gọi payment service (Spring Boot 4, Java 21).
Yêu cầu: connect timeout 2s, read timeout 5s; retry tối đa 3 lần có backoff + jitter
CHỈ cho GET và cho POST có header Idempotency-Key; chỉ retry lỗi kết nối, 502, 503, 504, 429.
Viết kèm test WireMock: server treo 10s thì client fail trong ~5s; POST không có key thì không retry.
Liệt kê mọi giả định về hành vi khi timeout.
```

## 6. Bài tập thời AI

**Ý chính:** luyện phán đoán: duyệt code chống trùng, chọn cấu hình CORS, đọc sự cố treo thread.

### Bài 1: Duyệt Idempotency-Key "đã chống trùng"

AI viết `createOnce` và ghi trong PR: "đã chống trùng bằng Idempotency-Key". Tìm lỗi, nêu test chứng minh, sửa.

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
Đây là check-then-act: hai request cùng key đến song song (app retry khi request đầu còn đang chạy) đều thấy `findByKey` rỗng và cùng tạo đơn. `@Transactional` ở mức READ COMMITTED không chặn được.

Test: hai thread cùng gọi `createOnce("k1", req)` qua `CountDownLatch` trên DB thật (Testcontainers), rồi đếm số đơn: ra 2.

Sửa: cột `key` có UNIQUE constraint; `INSERT` bản ghi key **trước** (trạng thái `IN_PROGRESS`) rồi mới tạo đơn, cùng transaction. Request thứ hai vi phạm UNIQUE, bắt lỗi rồi đọc lại kết quả (hoặc trả 409 nếu bản đầu chưa xong). Lưu thêm hash của body để từ chối cùng key nhưng khác nội dung. Chi tiết ở [Idempotency phần 1](/posts/idempotency-trong-he-thong-phan-tan).
::::

### Bài 2: Chọn trong ba cấu hình CORS

Frontend ở `https://app.example.com` gửi cookie đăng nhập. AI đề xuất: (A) `allowedOrigins("*")` + `allowCredentials(true)`; (B) đọc header `Origin` rồi trả lại nguyên văn; (C) `allowedOrigins("https://app.example.com")` + `allowCredentials(true)` + `http.cors(...)` trong Spring Security. Chọn và loại có lý do.

::::deep[Lời giải Bài 2]
Chọn **C**. (A) không chạy: trình duyệt từ chối `*` khi có credentials, và Spring báo lỗi khi gặp cấu hình này. (B) chạy được nhưng nguy hiểm: trang độc bất kỳ đọc được dữ liệu của người đang đăng nhập. (C) phải kèm `http.cors(...)`, nếu không filter Security chặn preflight `OPTIONS` (không có token) bằng 401/403 và trình duyệt vẫn báo "lỗi CORS". Nhiều môi trường thì dùng `allowedOriginPatterns("https://*.example.com")`, vẫn là danh sách có kiểm soát.
::::

### Bài 3: Đọc sự cố

Dashboard 10:02: p99 của `/checkout` từ 300 ms lên 30 s; `tomcat.threads.busy` 200/200; tỉ lệ 503 ở gateway 40%. Thread dump: 190 thread đứng ở `SocketInputStream.read`, cùng gọi `payments.internal`. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 3]
**Chẩn đoán:** payment service treo; client gọi nó không có read timeout (factory mặc định timeout 0), nên mỗi request giữ một thread Tomcat tới khi hết 200 thread. Lỗi lan từ một dependency sang cả API.

**15 phút:** tắt tính năng thanh toán bằng feature flag hoặc trả 503 nhanh cho `/checkout`; restart không chữa nếu payment vẫn treo. Báo đội payment.

**Sửa gốc:** read timeout theo SLA (ví dụ 5 s), circuit breaker cho payment, bulkhead (pool riêng) để dependency chậm không ăn hết thread, alert theo `tomcat.threads.busy`. Retry chỉ khi POST có Idempotency-Key. Xem [Timeout, retry và circuit breaker](/posts/timeout-retry-va-circuit-breaker).
::::

## Ghi nhớ

- [ ] Kể được các bước từ gõ URL tới nhận response: DNS, TCP, TLS, HTTP.
- [ ] Phân biệt safe và idempotent; biết vì sao PATCH không đảm bảo idempotent.
- [ ] Retry POST không tạo trùng bằng Idempotency-Key + UNIQUE constraint.
- [ ] Chọn đúng 401/403, 400/409/422, và biết mã nào nên retry.
- [ ] HTTP client dùng chung và luôn có timeout; dependency chậm có thể kéo sập cả service.
- [ ] Biết vì sao Postman gọi được mà trình duyệt lỗi CORS, và CORS không thay xác thực.
- [ ] Duyệt client AI viết: tìm timeout, retry POST, check-then-act ở Idempotency-Key, CORS `*`.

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
