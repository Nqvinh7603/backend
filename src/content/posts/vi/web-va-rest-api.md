---
title: "Web, HTTP và REST API: từ gói tin đến thiết kế API cho production"
description: "Internet và web hoạt động ra sao, HTTP method, status code, HTTPS, nguyên tắc REST, quy ước thiết kế API và cấu trúc một dự án Spring Boot."
date: 2026-11-17
area: api-web
level: mid
kind: concept
series: backend-fundamentals
tags: [http-methods, idempotency, status-codes, rest-api, pagination, api-versioning]
---

Backend developer gần như ngày nào cũng làm việc với HTTP, nhưng nhiều người chỉ dừng ở mức "GET để lấy, POST để tạo". Đến lúc phỏng vấn senior, câu hỏi sẽ là: *retry một request POST có an toàn không? Vì sao PUT idempotent còn PATCH thì không chắc? Cache một response như thế nào? Phân trang offset có vấn đề gì?* Bài này đi từ nền tảng (Internet, web, HTTP) đến REST, quy ước thiết kế API, rồi đào sâu những chủ đề production mà slide chỉ chạm qua.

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

## 3. Giới thiệu Spring Boot

### 3.1. Library và framework

- **Library**: code đóng gói sẵn để tái sử dụng. Bạn chủ động gọi nó khi nào, ở đâu tuỳ bạn (Jackson, Guava, Apache Commons).
- **Framework**: bộ khung gồm thư viện cộng với quy tắc và khái niệm bạn phải theo. Điểm khác cốt lõi là **Inversion of Control**: framework gọi code của bạn, không phải ngược lại. Bạn viết `@GetMapping` và Spring quyết định khi nào gọi method đó. ("Don't call us, we'll call you.")

Xem thêm về IoC ở bài [IoC và Dependency Injection](/posts/ioc-va-dependency-injection).

### 3.2. Spring và Spring Boot

Spring là framework Java rất phổ biến (IoC container, AOP, transaction, web MVC, data, security...). Nhược điểm của Spring "cổ điển" là phải cấu hình nhiều: XML, tự khai báo DispatcherServlet, DataSource, deploy WAR lên Tomcat bên ngoài, tự chọn version các thư viện sao cho tương thích.

Spring Boot chạy Spring bên dưới và gỡ bỏ phần cực nhọc đó:

| Tính năng | Cơ chế thực sự |
| --- | --- |
| Cấu hình tự động | Các class `@AutoConfiguration` với `@ConditionalOnClass`, `@ConditionalOnMissingBean`... Có thư viện trên classpath và bạn chưa tự khai báo bean thì Boot tạo giúp |
| Giải quyết xung đột dependency | **Starter** gom dependency theo mục đích, và **BOM** (`spring-boot-dependencies`) chốt version của hàng trăm thư viện đã được test cùng nhau |
| Nhúng web server | Tomcat (mặc định), Jetty hoặc Undertow chạy bên trong một file JAR thực thi; `java -jar app.jar` là chạy |
| Production-ready | Actuator: health check, metrics, info |

Mẹo debug: chạy với `--debug` để xem *condition evaluation report*, biết auto-config nào được bật và vì sao.

## 4. REST

### 4.1. API là gì

**API** (Application Programming Interface) là hợp đồng giữa hai phần mềm: gọi thế nào (giao thức, địa chỉ), gửi gì (input), nhận gì (output), lỗi ra sao. Ví dụ đời thường: cái điều khiển TV (bạn bấm nút, không cần biết mạch bên trong), hay thủ thư (bạn đưa yêu cầu, thủ thư tìm sách trong kho và đưa lại).

### 4.2. REST là gì

**REST** (Representational State Transfer) là một **phong cách kiến trúc** do Roy Fielding mô tả năm 2000, không phải giao thức hay chuẩn. Ý tưởng: hệ thống được mô hình hoá thành các **resource** (dữ liệu hoặc chức năng) có định danh (URL); client thao tác resource bằng cách trao đổi các **representation** (JSON, XML...) qua một tập thao tác chuẩn. Mục tiêu là đơn giản, nhẹ, dễ mở rộng.

### 4.3. Sáu ràng buộc của REST

1. **Client-Server**: tách giao diện khỏi lưu trữ và xử lý. Hai bên phát triển độc lập.
2. **Stateless**: mỗi request mang đủ thông tin để server xử lý (token, tham số), server không giữ session của client giữa các request. Nhờ vậy có thể thêm instance phía sau load balancer mà không cần sticky session. Trạng thái nghiệp vụ vẫn nằm trong database; "stateless" nói về trạng thái *hội thoại*.
3. **Cacheable**: response phải tự nói nó có cache được không và bao lâu, ví dụ `Cache-Control: max-age=3600`.
4. **Uniform Interface**: mọi resource được truy cập theo cùng một kiểu: định danh bằng URI, thao tác qua representation, message tự mô tả (method, content type, status), và HATEOAS (response chứa link tới thao tác tiếp theo).
5. **Layered System**: client không biết mình nói chuyện trực tiếp với server hay qua CDN, load balancer, API gateway.
6. **Code on Demand** (tuỳ chọn, ràng buộc duy nhất không bắt buộc): server có thể gửi code cho client chạy, ví dụ JavaScript.

Thực tế, phần lớn API gọi là "REST" chỉ đạt mức 2 trong **Richardson Maturity Model** (resource + HTTP method + status code), rất ít API làm HATEOAS. Trong phỏng vấn, nói rõ điều này cho thấy bạn hiểu bản chất chứ không chỉ thuộc định nghĩa.

| Level | Đặc điểm |
| --- | --- |
| 0 | Một endpoint, mọi thứ qua POST (kiểu RPC/SOAP) |
| 1 | Có nhiều resource (URL riêng) |
| 2 | Dùng đúng HTTP method và status code |
| 3 | Hypermedia (HATEOAS) |

### 4.4. REST API và cấu trúc URL

REST API là một API cụ thể áp dụng các nguyên tắc REST trên HTTP: một tập endpoint (URL) để các ứng dụng tương tác.

```
https://api.example.com:8443/api/v1/courses?category=java&page=0&size=20#reviews
\___/   \_____________/ \__/\_____________/ \___________________________/ \_____/
scheme      domain      port      path               query                fragment
```

- **Scheme**: giao thức, với web là `http` hoặc `https`.
- **Domain (host)**: tên thay cho IP, DNS sẽ phân giải.
- **Port**: cổng nhận request; bỏ trống thì mặc định 80 (http) hoặc 443 (https).
- **Path**: đường dẫn tới resource.
- **Query parameter**: thông tin bổ sung, không bắt buộc (lọc, sắp xếp, phân trang).

:::til[Fragment của URL không bao giờ được gửi lên server]{level=junior}
Fragment (anchor, phần sau dấu `#` trong URL) chỉ tới một phần trong resource. **Fragment không bao giờ được gửi lên server**, trình duyệt tự xử lý.
:::

### 4.5. JSON

JSON là định dạng text để biểu diễn dữ liệu có cấu trúc (object, array, string, number, boolean, null), dùng để lưu trữ và truyền dữ liệu. Các lựa chọn khác: XML, YAML, hoặc dạng binary như Protobuf, Avro. REST API thường dùng JSON cho cả request body và response body, khai báo qua header `Content-Type: application/json` và `Accept: application/json`.

:::pitfall[Id kiểu long lớn hơn 2^53 bị làm tròn ở JavaScript]{level=mid}
JSON number trong JavaScript là double 64-bit, nên id kiểu `long` lớn hơn 2^53 sẽ bị làm tròn ở frontend. Với id kiểu Snowflake, hãy serialize thành string. Tiền tệ nên dùng `BigDecimal` hoặc số nguyên đơn vị nhỏ nhất (đồng, cent), không dùng `double`.
:::

### 4.6. Quy ước đặt URL

Các quy ước slide đưa ra, kèm lý do:

- **Danh từ, không dùng động từ**: method HTTP đã là động từ. `POST /orders`, không phải `POST /createOrder`.
- **Danh từ số nhiều**: `/users`, `/users/34`. Collection và phần tử dùng chung một gốc.
- **Có version**: `/api/v1/...` (xem mục versioning bên dưới).
- **kebab-case trên path** (slide gọi là "slug-case"): `/course-categories`. URL có thể phân biệt hoa thường, nên chữ thường và gạch nối là an toàn nhất.
- **snake_case cho JSON body**: đây là *quy ước của khoá học*, không phải chuẩn REST. Google và nhiều API Java dùng camelCase, Stripe và GitHub dùng snake_case. Điều quan trọng là **nhất quán trong toàn hệ thống**. Với Jackson, bật bằng `spring.jackson.property-naming-strategy=SNAKE_CASE`.

Ví dụ:

| Hành động | Request |
| --- | --- |
| Tạo đơn hàng | `POST /order-service/v1/orders` |
| Xem chi tiết đơn 145 | `GET /order-service/v1/orders/145` |
| Chỉ sửa tuổi của user 34 | `PATCH /user-service/v1/users/34` |
| Vô hiệu hoá user 34 | `DELETE /user-service/v1/users/34` |
| Danh sách khoá học của giảng viên 7 | `GET /v1/teachers/7/courses` |
| Hành động không phải CRUD | `POST /v1/orders/145/cancel` hoặc `POST /v1/orders/145/cancellation` |

:::tradeoff[Soft delete bằng DELETE hay PATCH trạng thái]{level=mid}
Dùng `DELETE /users/34` để *vô hiệu hoá* user (soft delete) chấp nhận được nếu với client, resource "biến mất" (GET sau đó trả 404). Nếu user bị khoá vẫn phải đọc được, mô hình hoá rõ hơn bằng `PATCH /users/34` với `{"status": "DISABLED"}`.
:::

:::pitfall[Dấu + trong query string bị giải mã thành khoảng trắng]{level=mid}
**Một lỗi trong ví dụ của slide**: `?sort=+price,-name`. Trong query string, dấu `+` được giải mã thành **khoảng trắng** (quy ước form encoding), nên server nhận `" price"`. Muốn dùng `+` phải encode thành `%2B`. Cách an toàn hơn: `sort=price,-name`, `sort=price:asc,name:desc` (cách còn lại trong slide), hoặc kiểu Spring Data `sort=price,asc&sort=name,desc`.
:::

### 4.7. Phân trang

:::tradeoff[Offset hay cursor (keyset) pagination]{level=senior}
Slide đưa hai kiểu: `page/size` và `offset/limit`. Cả hai đều là **offset pagination**, dịch ra SQL là `LIMIT 10 OFFSET 1000`. Vấn đề:

- Database vẫn phải đọc và bỏ qua 1000 dòng đầu, trang càng sâu càng chậm.
- Dữ liệu chèn hoặc xoá giữa hai lần gọi làm phần tử bị lặp hoặc bị nhảy.

**Cursor (keyset) pagination** khắc phục bằng cách nhớ vị trí cuối cùng:

```sql
-- Trang tiếp theo sau phần tử cuối có (created_at, id) = ('2026-11-01 10:00', 981)
SELECT id, title, created_at
FROM courses
WHERE (created_at, id) < ('2026-11-01 10:00', 981)
ORDER BY created_at DESC, id DESC
LIMIT 20;
```

Có index trên `(created_at, id)` thì mọi trang đều nhanh như nhau. Đổi lại, không nhảy thẳng tới "trang 37" được. Response trả `next_cursor` (thường base64 của các giá trị cuối) để client gửi lại.

| | Offset | Cursor/keyset |
| --- | --- | --- |
| Nhảy tới trang bất kỳ | Được | Không |
| Hiệu năng trang sâu | Giảm dần | Ổn định |
| Ổn định khi dữ liệu thay đổi | Lặp/nhảy phần tử | Ổn định |
| Phù hợp | Bảng quản trị nhỏ | Feed, infinite scroll, API công khai |

Luôn **giới hạn `size` tối đa** (ví dụ 100) để client không kéo cả bảng trong một request.
:::

### 4.8. Versioning

:::tradeoff[Versioning API: URI, header, media type hay query]{level=senior}
| Cách | Ví dụ | Ưu | Nhược |
| --- | --- | --- | --- |
| URI | `/api/v1/users` | Rõ ràng, dễ route, dễ cache | "Không thuần REST" vì cùng resource có hai URI |
| Header tuỳ chỉnh | `X-API-Version: 2` | URL sạch | Khó test bằng trình duyệt, dễ quên |
| Media type | `Accept: application/vnd.example.v2+json` | Đúng tinh thần HTTP nhất | Phức tạp, ít người dùng |
| Query | `?version=2` | Đơn giản | Dễ lẫn với tham số lọc |

URI versioning là lựa chọn phổ biến nhất và là lựa chọn của khoá học. Quan trọng hơn cách đặt version là **chính sách tương thích**: thêm field hoặc endpoint mới là thay đổi tương thích (client phải bỏ qua field lạ); đổi tên, xoá field, đổi kiểu, đổi ý nghĩa là breaking change và cần version mới. Khi khai tử version cũ, báo trước bằng header `Deprecation` và `Sunset`.
:::

:::til[Spring Framework 7 có sẵn API versioning]{level=mid}
Spring Framework 7 / Spring Boot 4 bổ sung hỗ trợ versioning có sẵn (`@GetMapping(version = "1.1")` cùng cấu hình chiến lược path/header/media type), trước đó phải tự làm bằng path prefix.
:::

### 4.9. Định dạng lỗi thống nhất

Đừng để mỗi controller trả lỗi một kiểu. Chuẩn **RFC 9457 Problem Details** (thay thế RFC 7807) định nghĩa body lỗi với `Content-Type: application/problem+json`:

```json
{
  "type": "https://api.example.com/problems/course-full",
  "title": "Course is full",
  "status": 409,
  "detail": "Course 42 has reached its maximum of 100 students",
  "instance": "/v1/courses/42/enrollments",
  "trace_id": "a1b2c3d4"
}
```

Spring 6+ có sẵn `ProblemDetail` và `ErrorResponseException`:

```java
@RestControllerAdvice
public class ApiExceptionHandler {

    @ExceptionHandler(CourseFullException.class)
    ProblemDetail handleCourseFull(CourseFullException ex) {
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, ex.getMessage());
        pd.setTitle("Course is full");
        pd.setType(URI.create("https://api.example.com/problems/course-full"));
        return pd;
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    ProblemDetail handleValidation(MethodArgumentNotValidException ex) {
        ProblemDetail pd = ProblemDetail.forStatus(HttpStatus.BAD_REQUEST);
        pd.setTitle("Validation failed");
        pd.setProperty("errors", ex.getFieldErrors().stream()
                .map(e -> Map.of("field", e.getField(), "message", e.getDefaultMessage()))
                .toList());
        return pd;
    }
}
```

Không bao giờ trả stack trace hay câu SQL trong response: đó là lộ thông tin cho kẻ tấn công. Log chi tiết ở server, trả `trace_id` để tra cứu.

### 4.10. Caching với HTTP header

REST yêu cầu response tự khai báo khả năng cache. Các header cần biết:

- `Cache-Control: max-age=3600`: cache được trong 3600 giây.
- `Cache-Control: no-cache`: được lưu nhưng **phải hỏi lại server** trước khi dùng. Khác với `no-store`: **không được lưu** (dữ liệu nhạy cảm).
- `private` (chỉ cache ở trình duyệt) và `public` (CDN, proxy cũng được cache). Response có dữ liệu riêng của user thì phải `private` hoặc `no-store`.
- **ETag + If-None-Match**: server trả `ETag: "v7"`. Lần sau client gửi `If-None-Match: "v7"`; nếu chưa đổi, server trả `304 Not Modified` không body, tiết kiệm băng thông.
- **ETag + If-Match** cho ghi: client gửi `PUT` kèm `If-Match: "v7"`; nếu resource đã bị người khác sửa thành v8, server trả `412 Precondition Failed`. Đây là **optimistic locking trên HTTP**, khớp với `@Version` trong JPA (xem [ORM và JPA](/posts/orm-va-jpa)).

```java
@GetMapping("/v1/courses/{id}")
ResponseEntity<CourseResponse> get(@PathVariable long id) {
    CourseResponse course = courseService.get(id);
    return ResponseEntity.ok()
            .eTag(String.valueOf(course.version()))
            .cacheControl(CacheControl.maxAge(Duration.ofMinutes(5)).cachePrivate())
            .body(course);
}
```

:::pitfall[ShallowEtagHeaderFilter không tiết kiệm CPU hay truy vấn DB]{level=senior}
Spring cũng có `ShallowEtagHeaderFilter` tính ETag từ hash của body. Nó tiết kiệm băng thông nhưng **không** tiết kiệm CPU hay truy vấn DB, vì server vẫn phải dựng xong response mới hash được.
:::

## 5. REST so với SOAP, gRPC, GraphQL

Thư mục bài học có nhắc SOAP, nên đây là bảng so sánh các kiểu API phổ biến:

| | REST | SOAP | gRPC | GraphQL |
| --- | --- | --- | --- | --- |
| Bản chất | Phong cách kiến trúc trên HTTP | Giao thức message XML, có chuẩn chặt (WSDL, WS-Security) | RPC trên HTTP/2, Protobuf | Ngôn ngữ truy vấn, một endpoint |
| Định dạng | JSON (thường) | XML | Binary (Protobuf) | JSON |
| Hợp đồng | OpenAPI (tuỳ chọn) | WSDL (bắt buộc) | File `.proto` (bắt buộc), sinh code | Schema có kiểu (bắt buộc) |
| Hiệu năng | Tốt | Nặng (XML verbose) | Rất tốt, hỗ trợ streaming hai chiều | Tốt, nhưng query phức tạp có thể tốn |
| Cache HTTP | Dễ (GET + URL) | Khó (mọi thứ là POST) | Khó | Khó (thường POST một endpoint) |
| Trình duyệt gọi trực tiếp | Có | Có nhưng cồng kềnh | Cần gRPC-Web/proxy | Có |
| Điểm mạnh | Đơn giản, phổ biến, công cụ nhiều | Giao dịch doanh nghiệp, ngân hàng, hệ thống cũ | Giao tiếp service-to-service nội bộ, latency thấp | Client tự chọn field, gom nhiều resource một lần, tránh over/under-fetching |
| Điểm yếu | Over-fetching, nhiều round-trip | Phức tạp, nặng | Khó debug bằng mắt, phụ thuộc HTTP/2 | N+1 ở resolver, khó rate limit và cache, bảo mật query (độ sâu, độ phức tạp) |

:::tradeoff[Khi nào chọn REST, gRPC, GraphQL hay SOAP]{level=senior}
Quy tắc chọn trong thực tế: **REST cho API công khai và frontend**, **gRPC cho service nội bộ cần hiệu năng**, **GraphQL khi có nhiều loại client cần dữ liệu khác nhau** (thường làm Backend-for-Frontend), **SOAP khi bắt buộc phải tích hợp hệ thống có sẵn**.
:::

## 6. Cấu trúc dự án Spring Boot

### 6.1. Các tầng

```mermaid
flowchart LR
  C[Client] -->|HTTP + JSON| CT[Controller]
  CT -->|DTO| SV[Service]
  SV -->|Entity| RP[Repository]
  RP -->|SQL| DB[(Database)]
```

- **Controller**: nhận request, map endpoint, validate input, gọi service, chuyển kết quả thành response. Không chứa logic nghiệp vụ.
- **DTO** (Data Transfer Object): object chuyển dữ liệu giữa các tầng và ra ngoài. Không trả thẳng entity vì: lộ field nhạy cảm (password hash), dính lazy loading và vòng lặp khi serialize quan hệ hai chiều, và làm API phụ thuộc vào schema DB. Java 17+ dùng `record` cho DTO rất gọn.
- **Service**: logic nghiệp vụ, ranh giới transaction (`@Transactional`), gọi repository.
- **Repository**: truy vấn và thao tác dữ liệu.
- **Entity**: class ánh xạ với bảng trong database.

### 6.2. Các package phụ trợ

| Package | Chứa gì |
| --- | --- |
| `model` | Class nghiệp vụ không phải entity, không phải DTO: kết quả tính toán, tham số đầu vào cho service |
| `util` | Hàm tiện ích không trạng thái (xử lý ngày, chuỗi...) |
| `constant` | Enum, hằng số |
| `exception` | Exception tuỳ chỉnh và `@RestControllerAdvice` xử lý lỗi tập trung |
| `config` | Các `@Configuration` và bean không thuộc tầng nào (Jackson, CORS, security, client HTTP) |
| `filter` | Servlet filter: logging request, gắn trace id, xác thực |

:::tradeoff[Package-by-layer hay package-by-feature]{level=mid}
Đây là cách tổ chức **theo tầng (package-by-layer)**. Khi dự án lớn dần, nhiều đội chuyển sang **theo tính năng (package-by-feature)**: `course/`, `enrollment/`, `payment/`, mỗi package có controller, service, repository riêng. Cách này giữ code liên quan gần nhau và cho phép dùng `package-private` để che bớt chi tiết. Có thể ép quy tắc phụ thuộc giữa các tầng (controller không gọi thẳng repository) bằng ArchUnit hoặc Spring Modulith thay vì chỉ review bằng mắt.
:::

## Bài tập

Các bài tập trong hai buổi này đều xoay quanh pet project của khoá học: một hệ thống **khoá học online (E-Learning)** có giảng viên, khoá học, học viên, đăng ký học. Yêu cầu chi tiết của pet project và lời giải tổng thể nằm ở bài [Pet project thực hành](/posts/pet-project-thuc-hanh). Dưới đây là lời giải của mình cho từng bài.

### Bài 1: Khởi tạo project Spring Boot và API "Hello"

**Yêu cầu (diễn đạt lại):** tạo một project Spring Boot cho pet project, đẩy lên Git, và viết một endpoint trả về một chuỗi chào mừng của dự án khoá học online.

Tạo project bằng Spring Initializr (Java 21, dependency Spring Web):

```bash
curl https://start.spring.io/starter.zip \
  -d type=maven-project -d javaVersion=21 \
  -d groupId=com.vinhnq -d artifactId=elearning \
  -d dependencies=web,validation,actuator \
  -o elearning.zip && unzip elearning.zip -d elearning
```

```java
package com.vinhnq.elearning.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
public class HelloController {

    @GetMapping("/hello")
    public String hello() {
        return "Hello from the e-learning project";
    }
}
```

```bash
./mvnw spring-boot:run
curl -i http://localhost:8080/api/v1/hello

git init && git add . && git commit -m "Bootstrap the e-learning service"
git remote add origin git@github.com:<user>/elearning.git
git push -u origin main
```

Giải thích: `@RestController` = `@Controller` + `@ResponseBody`, nên giá trị trả về được ghi thẳng vào response body (String thì `text/plain`, object thì Jackson chuyển thành JSON). Nhớ kiểm tra `.gitignore` đã loại `target/` và file cấu hình chứa mật khẩu.

### Bài 2: Định nghĩa toàn bộ URL của pet project và "echo" input

**Yêu cầu (diễn đạt lại):** dựa trên các chức năng của pet project, định nghĩa đủ các endpoint REST. Chưa cần logic thật: mỗi endpoint trả lại chính body hoặc tham số nó nhận được, không có gì thì trả `null`. Mục đích là chốt hợp đồng API trước khi code nghiệp vụ.

Thiết kế endpoint cho phần khoá học (các resource khác như teacher, student, enrollment làm tương tự):

| Chức năng | Endpoint |
| --- | --- |
| Tìm kiếm, lọc, phân trang khoá học | `GET /api/v1/courses?keyword=&category_id=&page=0&size=20&sort=created_at:desc` |
| Xem chi tiết | `GET /api/v1/courses/{course_id}` |
| Tạo khoá học | `POST /api/v1/courses` |
| Cập nhật toàn bộ | `PUT /api/v1/courses/{course_id}` |
| Cập nhật một phần | `PATCH /api/v1/courses/{course_id}` |
| Xoá | `DELETE /api/v1/courses/{course_id}` |
| Khoá học của một giảng viên | `GET /api/v1/teachers/{teacher_id}/courses` |
| Học viên đăng ký khoá học | `POST /api/v1/courses/{course_id}/enrollments` |

```java
public record CourseRequest(
        @NotBlank String title,
        String description,
        @NotNull @PositiveOrZero BigDecimal price,
        @NotNull Long teacherId) {}

public record CourseSearchParams(String keyword, Long categoryId,
                                 Integer page, Integer size, String sort) {}

@RestController
@RequestMapping("/api/v1/courses")
public class CourseController {

    @GetMapping
    public CourseSearchParams search(CourseSearchParams params) {
        return params; // Spring bind query param vào record
    }

    @GetMapping("/{courseId}")
    public Map<String, Object> detail(@PathVariable long courseId) {
        return Map.of("course_id", courseId);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public CourseRequest create(@Valid @RequestBody CourseRequest body) {
        return body;
    }

    @PutMapping("/{courseId}")
    public CourseRequest replace(@PathVariable long courseId, @Valid @RequestBody CourseRequest body) {
        return body;
    }

    @PatchMapping("/{courseId}")
    public Map<String, Object> patch(@PathVariable long courseId, @RequestBody Map<String, Object> changes) {
        return changes;
    }

    @DeleteMapping("/{courseId}")
    public Object delete(@PathVariable long courseId) {
        return null; // không có body: Spring trả 200 rỗng; bản thật nên trả 204
    }
}
```

:::pitfall[Naming strategy của Jackson không áp dụng cho query param]{level=mid}
Với `spring.jackson.property-naming-strategy=SNAKE_CASE`, field `teacherId` sẽ ra vào JSON là `teacher_id`. Lưu ý query param không đi qua Jackson, nên `category_id` trên URL không tự map vào `categoryId`; hoặc đặt tên query param camelCase, hoặc khai báo `@RequestParam("category_id")`. Với PATCH, nhận `Map` hoặc `JsonNode` để phân biệt "không gửi field" với "gửi `null`", điều mà record không phân biệt được.
:::

### Bài 3: Đẩy cấu trúc thư mục rỗng lên Git bằng `.gitkeep`

**Yêu cầu (diễn đạt lại):** tạo sẵn các package của dự án (controller, dto, service, repository, entity, config...) và đẩy lên Git dù chưa có code.

:::til[.gitkeep là quy ước, không phải tính năng của Git]{level=junior}
Git chỉ theo dõi **file**, không theo dõi thư mục, nên thư mục rỗng sẽ không được commit. `.gitkeep` chỉ là một file rỗng theo quy ước (không phải tính năng của Git) để giữ thư mục lại.
:::

```bash
BASE=src/main/java/com/vinhnq/elearning
for p in controller dto service repository entity model util constant exception config filter; do
  mkdir -p "$BASE/$p" && touch "$BASE/$p/.gitkeep"
done
git add . && git commit -m "Add the package skeleton" && git push
```

Khi package đã có file Java thật, xoá `.gitkeep` đi.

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

:::interview[Vì sao không nên trả entity trực tiếp ra API?]{level=junior}

Lộ field nhạy cảm, dính lỗi lazy loading hoặc vòng lặp vô hạn khi Jackson serialize quan hệ hai chiều, và mọi thay đổi schema DB đều thành breaking change cho client. DTO tách hợp đồng API khỏi mô hình lưu trữ.
:::

### Mid

:::interview[Safe và idempotent là gì? Cho ví dụ.]{level=mid}

Safe: không làm thay đổi trạng thái server (GET, HEAD, OPTIONS). Idempotent: gọi một hay nhiều lần thì trạng thái cuối như nhau (mọi method safe, cộng PUT và DELETE). POST không idempotent. Response có thể khác nhau (DELETE lần hai trả 404) mà vẫn idempotent vì ta xét trạng thái server.
:::

:::interview[Làm sao để client retry POST tạo đơn hàng mà không tạo trùng?]{level=mid}

Dùng Idempotency-Key: client sinh một UUID cho mỗi thao tác và gửi trong header. Server lưu key cùng kết quả trong cùng transaction với việc tạo đơn, cột key có unique constraint để chặn hai request song song. Gặp lại key thì trả kết quả đã lưu. Key có thời hạn (ví dụ 24 giờ).
:::

:::interview["Stateless" trong REST nghĩa là gì? App có database thì còn stateless không?]{level=mid}

Stateless nói về trạng thái hội thoại: server không giữ session của client giữa các request, mỗi request tự mang đủ thông tin (ví dụ JWT). Trạng thái nghiệp vụ vẫn nằm trong database. Lợi ích là scale ngang dễ, request nào tới instance nào cũng được, không cần sticky session.
:::

:::interview[Offset pagination có vấn đề gì và giải pháp?]{level=mid}

`OFFSET n` buộc DB đọc rồi bỏ n dòng nên trang sâu rất chậm, và dữ liệu thay đổi giữa hai lần gọi gây lặp hoặc mất phần tử. Keyset/cursor pagination lọc theo giá trị cuối của trang trước (`WHERE (created_at, id) < (?, ?)`) với index phù hợp, hiệu năng ổn định, nhưng không nhảy được tới trang bất kỳ.
:::

:::interview[no-cache và no-store khác nhau thế nào? ETag dùng để làm gì?]{level=mid}

`no-cache` cho phép lưu nhưng phải xác nhận lại với server trước khi dùng; `no-store` cấm lưu. ETag là phiên bản của representation: dùng với `If-None-Match` để server trả 304 khi chưa đổi, và với `If-Match` để làm optimistic concurrency control (412 nếu đã bị người khác sửa).
:::

### Senior

:::interview[Bạn sẽ versioning API thế nào và quản lý breaking change ra sao?]{level=senior}

Mặc định dùng URI version (`/v1`) vì rõ ràng, dễ route và cache. Quan trọng hơn là quy tắc: thay đổi cộng thêm (field, endpoint mới) không tăng version, client phải bỏ qua field lạ; đổi tên, xoá, đổi kiểu hoặc ý nghĩa là breaking và cần version mới. Chạy song song hai version một thời gian, báo bằng header `Deprecation`/`Sunset`, theo dõi traffic của version cũ trước khi tắt. Có contract test (OpenAPI diff, consumer-driven contract) trong CI để bắt breaking change sớm.
:::

:::interview[Khi nào chọn gRPC hoặc GraphQL thay vì REST?]{level=senior}

gRPC cho giao tiếp nội bộ giữa service cần latency thấp, payload nhỏ, hợp đồng chặt và streaming; đổi lại khó debug và trình duyệt không gọi trực tiếp. GraphQL khi nhiều loại client cần các tập dữ liệu khác nhau và muốn giảm round-trip; đổi lại khó cache HTTP, phải chống N+1 ở resolver (DataLoader) và giới hạn độ sâu/độ phức tạp của query. REST vẫn là mặc định cho API công khai vì đơn giản, cache tốt, công cụ phong phú.
:::

:::interview[TLS terminate ở load balancer thì ảnh hưởng gì tới ứng dụng?]{level=senior}

App nhận HTTP thuần nên phải tin vào header `X-Forwarded-Proto/For/Host` (hoặc `Forwarded`) để biết scheme, IP client thật và sinh redirect/link đúng; chỉ tin các header này khi đến từ proxy tin cậy. Đoạn LB tới app không mã hoá, nên với dữ liệu nhạy cảm hoặc yêu cầu compliance thì dùng mã hoá lại hoặc mTLS trong service mesh. Việc xoay vòng certificate tập trung ở LB.
:::

:::interview[Thiết kế format lỗi cho một hệ thống nhiều service như thế nào?]{level=senior}

Dùng chung một chuẩn, ví dụ RFC 9457 Problem Details: `type` (URI định danh loại lỗi, ổn định để client switch), `title`, `status`, `detail`, `instance`, cộng các field mở rộng như `errors` cho validation và `trace_id` để tra log. Status code phải đúng ngữ nghĩa để retry và monitoring hoạt động. Không lộ stack trace, SQL, tên class nội bộ. Đặt trong một thư viện dùng chung hoặc ở API gateway để mọi service nhất quán.
:::

:::interview[Một API GET bị gọi rất nhiều và chậm. Bạn tối ưu theo những hướng nào?]{level=senior}

Đo trước (APM, slow query log). Sau đó: tối ưu query và index, tránh N+1; cache HTTP (`Cache-Control`, ETag/304, CDN nếu là dữ liệu công khai); cache ứng dụng (Caffeine, Redis) với chiến lược invalidation rõ ràng; giảm payload (phân trang, chọn field, nén gzip/br); bật HTTP/2 keep-alive. Giới hạn tác động bằng rate limit và timeout. Mỗi lớp cache phải trả lời được câu hỏi "dữ liệu cũ tối đa bao lâu thì chấp nhận được".
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu dùng trong phỏng vấn |
| --- | --- | --- | --- |
| idempotent | /ˌaɪ.dəmˈpoʊ.tənt/ | gọi nhiều lần cho cùng kết quả trạng thái | "PUT is idempotent, so the client can safely retry it after a timeout." |
| safe method | /seɪf ˈmeθ.əd/ | method không thay đổi trạng thái | "GET is a safe method, so it must never have side effects." |
| status code | /ˈsteɪ.təs koʊd/ | mã trạng thái HTTP | "We return 409 when the email is already taken." |
| stateless | /ˈsteɪt.ləs/ | không lưu trạng thái phiên | "Because the API is stateless, we can add instances behind the load balancer." |
| resource | /ˈriː.sɔːrs/ | tài nguyên | "Each resource is identified by a URI." |
| representation | /ˌrep.rɪ.zenˈteɪ.ʃən/ | bản thể, cách biểu diễn | "The client exchanges JSON representations of the resource." |
| endpoint | /ˈend.pɔɪnt/ | điểm cuối API | "We expose one endpoint per resource collection." |
| payload | /ˈpeɪ.loʊd/ | dữ liệu mang theo | "The payload is validated before it reaches the service layer." |
| backward compatible | /ˈbæk.wərd kəmˈpæt.ə.bəl/ | tương thích ngược | "Adding an optional field is a backward-compatible change." |
| breaking change | /ˈbreɪ.kɪŋ tʃeɪndʒ/ | thay đổi phá vỡ client | "Renaming a field is a breaking change, so it needs a new version." |
| pagination | /ˌpædʒ.əˈneɪ.ʃən/ | phân trang | "We switched to cursor pagination because deep offsets were slow." |
| handshake | /ˈhænd.ʃeɪk/ | bắt tay (thiết lập kết nối) | "TLS 1.3 completes the handshake in one round trip." |
| certificate | /sərˈtɪf.ɪ.kət/ | chứng chỉ số | "The browser verifies the certificate chain up to a trusted root CA." |
| terminate (TLS) | /ˈtɜːr.mɪ.neɪt/ | kết thúc mã hoá tại một điểm | "We terminate TLS at the load balancer." |
| over-fetching | /ˌoʊ.vərˈfetʃ.ɪŋ/ | lấy thừa dữ liệu | "GraphQL helps avoid over-fetching on mobile clients." |
| retry | /ˌriːˈtraɪ/ | thử lại | "Clients should retry 503 responses with exponential backoff." |
| conditional request | /kənˈdɪʃ.ən.əl rɪˈkwest/ | request có điều kiện | "A conditional request with If-None-Match can return 304." |
| contract | /ˈkɑːn.trækt/ | hợp đồng API | "We agree on the API contract before writing business logic." |

## Tổng kết

- Máy tính trên Internet định danh bằng IP; DNS dịch tên miền sang IP; TCP/TLS/HTTP xếp chồng lên nhau để chuyển request.
- Web truyền thống trả HTML/CSS/JS; mô hình Web API trả dữ liệu JSON cho nhiều loại client.
- Hiểu ngữ nghĩa HTTP (safe, idempotent, status code) quan trọng hơn thuộc lòng danh sách method.
- REST là phong cách kiến trúc với sáu ràng buộc; thiết kế API tốt còn cần versioning, phân trang, format lỗi và cache nhất quán.
- Spring Boot = Spring + auto-configuration + starter/BOM + server nhúng.

---

Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
