---
title: "Thiết kế REST API để client không vỡ: URL, phân trang, versioning, lỗi, cache và cấu trúc Spring Boot"
description: "API là hợp đồng với những client bạn không kiểm soát. Sáu ràng buộc REST, quy ước URL, offset hay cursor, chính sách tương thích và versioning (có sẵn trong Spring Framework 7), lỗi theo RFC 9457, ETag, chọn REST, gRPC hay GraphQL, chia tầng Spring Boot và cách duyệt API do AI sinh."
date: 2026-11-17
area: api-web
level: mid
kind: concept
series: backend-fundamentals
tags: [rest-api, pagination, api-versioning, problem-details, http-caching, layered-architecture]
---

> Cụm bài **Web và REST API**: [1. Web và HTTP](/posts/web-va-rest-api) · **2. Thiết kế REST API và Spring Boot**

:::summary
```mermaid
flowchart LR
  S["Server deploy bản mới"] --> H{"Hợp đồng<br/>còn giữ?"}
  H -->|"Thêm field"| OK["App cũ vẫn chạy"]
  H -->|"Đổi tên, đổi kiểu"| X["App cũ vỡ"]
  X --> V["Cần version mới<br/>+ Deprecation, Sunset"]
```

- API là hợp đồng với client bạn không kiểm soát: app mobile cũ, đối tác; họ không deploy cùng bạn.
- URL là danh từ số nhiều, method là động từ; chỉ đưa DTO ra ngoài, không đưa entity.
- Offset chậm ở trang sâu và lặp phần tử khi dữ liệu đổi; cursor ổn định nhưng không nhảy trang.
- Chính sách tương thích quan trọng hơn chỗ đặt version: đổi tên, xoá, đổi kiểu là breaking.
- Lỗi theo RFC 9457 Problem Details; ETag + `If-Match` là optimistic locking trên HTTP.

**Đọc tiếp nếu:** bạn sắp mở API cho mobile hay đối tác, hoặc từng làm app cũ crash vì "chỉ đổi một field".
:::

::::sheet
### Spring Boot và REST
Spring Boot = Spring + **auto-configuration** + starter/BOM + server nhúng, chạy bằng `java -jar`. **REST** là phong cách kiến trúc: resource có URL, trao đổi JSON qua method HTTP chuẩn.

- Mặc định nào cũng override được
- Sáu ràng buộc REST, có stateless
- Phần lớn API chỉ đạt level 2 Richardson
- Gần như không ai làm HATEOAS

### Quy ước đặt URL
Method HTTP đã là động từ, nên URL là **danh từ số nhiều**, kebab-case, có version. Naming JSON chỉ cần **nhất quán**.

| Hành động | Request |
| --- | --- |
| Tạo đơn | `POST /v1/orders` |
| Sửa một phần | `PATCH /v1/users/34` |
| Không phải CRUD | `POST /v1/orders/145/cancel` |

### Offset hay cursor
`LIMIT 10 OFFSET 1000` vẫn đọc rồi bỏ 1000 dòng, và lặp/nhảy phần tử khi dữ liệu đổi. **Cursor (keyset)** nhớ vị trí cuối trang trước.

```sql
SELECT id, title, created_at FROM courses
WHERE (created_at, id) < (:lastAt, :lastId)
ORDER BY created_at DESC, id DESC
LIMIT 20;
```

### Versioning và lỗi thống nhất
Đặt version ở đâu không quan trọng bằng **chính sách tương thích**. Lỗi trả theo **RFC 9457 Problem Details**, có `trace_id`, không lộ stack trace.

| Thay đổi | Loại |
| --- | --- |
| Thêm field, thêm endpoint | Tương thích |
| Đổi tên, xoá, đổi kiểu | Breaking, cần version mới |
| Khai tử bản cũ | Báo bằng `Deprecation`, `Sunset` |

### Cache và ETag
`no-cache` vẫn lưu nhưng phải hỏi lại server; `no-store` không lưu. **ETag** là số phiên bản của response.

```mermaid
sequenceDiagram
  participant C as Client
  participant S as Server
  C->>S: GET kèm If-None-Match v7
  S-->>C: 304 Not Modified, không body
  C->>S: PUT kèm If-Match v7
  S-->>C: 412 nếu đã thành v8
```

### Tầng và DTO
Chia controller → service → repository, mỗi tầng một việc, và chỉ đưa **DTO** ra ngoài. Dự án lớn thì cân nhắc package theo tính năng.

```mermaid
flowchart TD
  C["Controller: nhận DTO"] --> S["Service: nghiệp vụ"]
  S --> R["Repository: entity"]
```

### Ghi nhớ
- URL: danh từ số nhiều, kebab-case, có `/v1`.
- Cursor ổn định nhưng không nhảy thẳng tới trang 37.
- Luôn giới hạn `size` tối đa, ví dụ 100.
- `If-Match` là optimistic locking trên HTTP.
### Điểm phỏng vấn
- Vì sao không trả entity ra API? → Lộ field, lazy loading, schema DB thành hợp đồng.
- Offset pagination có vấn đề gì? → Trang sâu chậm, lặp hoặc nhảy phần tử.
- Khi nào chọn gRPC thay REST? → Service nội bộ cần nhanh.
### Lỗi thường gặp
- `?sort=+price`: dấu `+` bị giải mã thành khoảng trắng.
- Id long lớn hơn 2^53 bị JavaScript làm tròn.
- Tưởng `ShallowEtagHeaderFilter` tiết kiệm CPU hay truy vấn DB.
::::

::::lab
**Nhiệm vụ:** Viết ba API bộ khung MiniWallet còn trả `501` (Phase 1, `wallet-service`): mở tài khoản, số dư, lịch sử phân trang bằng cursor; lỗi là ProblemDetail theo `docs/api.md`.

**Tự viết:** `AccountService`, `AccountController`, handler `ACCOUNT_NOT_FOUND`, test trong `ApiContractTest` · **Được nhờ agent:** method repository, dữ liệu test.

1. Viết `POST /accounts` trả `201`, `Location` và body; thêm `GET /accounts/{id}` cho `Location` trỏ tới.
2. Viết `GET /accounts/{id}/balance`; account không có thì ném exception domain, handler đổi thành `404` kèm `code: ACCOUNT_NOT_FOUND`.
3. Viết lịch sử: lấy `limit + 1` dòng có `id < before`; còn trang sau thì trả header `Link: <…?before=…>; rel="next"`.
4. Thay ba test `…IsWaitingForLab3` của mở tài khoản, số dư, lịch sử bằng test hành vi; để nguyên test chuyển tiền.
5. Chạy test, in status, `Location`, body khi mở tài khoản và khi đọc số dư account 99.

### Kết quả phải thấy
```text
201 CREATED Location: http://localhost:51475/accounts/1 {"id":1,"owner":"An","balance":1000.00}
404 NOT_FOUND application/problem+json {"detail":"account 99 does not exist","instance":"/accounts/99/balance","status":404,"title":"Not Found","code":"ACCOUNT_NOT_FOUND"}
cursor  page1=[5, 4] page2=[3, 2]  next=/accounts/1/transactions?limit=2&before=7
[INFO] Tests run: 7, Failures: 0, Errors: 0, Skipped: 0, Time elapsed: 0.291 s -- in miniwallet.service.ApiContractTest
```

### Thử phá
Đổi sang `offset`: lấy trang 1 (`limit=2&offset=0`), chèn một transfer, lấy trang 2 (`offset=2`). Mình thấy `page1=[5, 4] page2=[4, 3]`: transfer 4 hiện hai lần. Cursor `before=7` vẫn cho `[3, 2]`.

### Agent hỏi lại bạn
- Vì sao cursor là id chứ không phải `createdAt`?
- Offset ở trang 1000 tốn gì, dù có index?
- Trả `200` kèm `{"error": ...}` thì hỏng gì?
::::

## 1. Vấn đề thật

Team đổi `price` từ số `250000` thành object `{"amount": 250000, "currency": "VND"}` cho "chuẩn hơn" và deploy. 30% người dùng còn app mobile bản cũ; app parse lỗi và crash ở màn giỏ hàng. Cùng tuần, đối tác báo danh sách đơn trang 2 lặp đơn của trang 1.

## 2. Vì sao API khó đổi

**Ý chính:** server đổi được trong một lần deploy, client thì không; mỗi quyết định về URL, kiểu dữ liệu, phân trang và lỗi là cam kết sống nhiều năm.

```mermaid
sequenceDiagram
  participant A as App mobile bản cũ
  participant N as App bản mới
  participant S as API (đã deploy bản mới)
  N->>S: GET /v1/cart
  S-->>N: price là object, parse đúng
  A->>S: GET /v1/cart
  S-->>A: price là object
  Note over A: App chờ số: crash
```

| Quyết định | Sai thì trả giá |
| --- | --- |
| Trả entity thay DTO | lộ field nhạy cảm, schema DB thành hợp đồng |
| Offset pagination cho feed | trang sâu chậm, lặp hoặc nhảy phần tử |
| Không có chính sách tương thích | mỗi đổi field là một lần app cũ vỡ |
| Lỗi mỗi chỗ một kiểu, trả 200 | client không phân biệt sửa request hay retry |
| Id `long` ra JSON dạng số | JavaScript làm tròn id lớn hơn 2^53 |

Không riêng REST: gRPC (đổi số field trong `.proto`), GraphQL (xoá field khỏi schema) hay event Kafka (đổi schema message) đều có cùng bài toán tương thích.

## 3. Mô hình tư duy

**Ý chính:** thiết kế cho client cũ nhất còn đang chạy; mặc định là thêm, không sửa.

| Kỹ thuật | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Cursor (keyset) pagination | feed, infinite scroll, API công khai, bảng lớn | bảng quản trị nhỏ cần nhảy tới trang 37 |
| URI versioning (`/v1`) | API công khai, cần route và cache dễ | thay đổi tương thích (thêm field): không cần version mới |
| ETag + `If-Match` | nhiều người sửa cùng resource | resource chỉ ghi một lần |
| `ShallowEtagHeaderFilter` | tiết kiệm băng thông | muốn giảm CPU hay truy vấn DB |
| gRPC | service nội bộ, latency thấp, streaming | trình duyệt gọi trực tiếp |
| GraphQL | nhiều loại client cần dữ liệu khác nhau | cần cache HTTP đơn giản, đội nhỏ |
| Package theo tính năng | dự án lớn, nhiều domain | service nhỏ vài endpoint |

## 4. Trong Java

**Ý chính:** controller nhận và trả DTO (`record`), service giữ nghiệp vụ và transaction, lỗi gom về một `@RestControllerAdvice` trả `ProblemDetail`.

```java
public record CourseResponse(String id, String title, long version) {}   // id là string: an toàn với JS

@RestController
@RequestMapping("/v1/courses")
class CourseController {
    private final CourseService courses;
    CourseController(CourseService courses) { this.courses = courses; }

    @PostMapping
    ResponseEntity<CourseResponse> create(@Valid @RequestBody CreateCourseRequest req) {
        CourseResponse c = courses.create(req);
        return ResponseEntity.created(URI.create("/v1/courses/" + c.id())).body(c);   // 201 + Location
    }
}

@RestControllerAdvice
class ApiErrors {
    @ExceptionHandler(CourseFullException.class)
    ProblemDetail courseFull(CourseFullException ex) {                      // application/problem+json
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, ex.getMessage());
        pd.setType(URI.create("https://api.example.com/problems/course-full"));
        return pd;
    }
}
```

Spring Framework 7 (Spring Boot 4) có sẵn API versioning: `@GetMapping(version = "1.1")`. Ngôn ngữ khác: Go thường dùng `chi` hay `net/http` với struct riêng cho response; NestJS dùng DTO class và exception filter; ASP.NET Core có `ProblemDetails` sẵn.

::::deep[Giới thiệu Spring Boot: library, framework và Boot thêm gì]
Spring Boot chạy Spring bên dưới, tự cấu hình theo classpath, chốt version và nhúng web server.

Bạn gọi **library** (Jackson, Guava, Apache Commons); **framework** gọi code của bạn (**Inversion of Control**): viết `@GetMapping`, Spring quyết định khi nào gọi. Xem [IoC và Dependency Injection](/posts/ioc-va-dependency-injection).

Spring "cổ điển" cần XML, tự khai báo DispatcherServlet và DataSource, deploy WAR lên Tomcat ngoài, tự chọn version thư viện cho tương thích. Boot thêm cấu hình tự động, starter/BOM chốt version, server nhúng (`java -jar app.jar`), Actuator.

| Tính năng | Cơ chế thực sự |
| --- | --- |
| Cấu hình tự động | Các class `@AutoConfiguration` với `@ConditionalOnClass`, `@ConditionalOnMissingBean`... Có thư viện trên classpath và bạn chưa tự khai báo bean thì Boot tạo giúp |
| Giải quyết xung đột dependency | **Starter** gom dependency theo mục đích, và **BOM** (Bill of Materials, `spring-boot-dependencies`) chốt version của hàng trăm thư viện đã được test cùng nhau |
| Nhúng web server | Tomcat (mặc định) hoặc Jetty chạy bên trong một file JAR thực thi. Undertow từng được hỗ trợ tới Spring Boot 3; Spring Boot 4 bỏ vì Undertow chưa hỗ trợ Servlet 6.1 |
| Production-ready | Actuator: health check, metrics, info |

Mẹo debug: chạy với `--debug` để xem *condition evaluation report*, biết auto-config nào được bật và vì sao. Auto-configuration được tìm và bật thế nào, cùng vòng đời khởi động: [Spring Boot từ bên trong](/posts/spring-boot-auto-configuration-va-vong-doi).

- Library là code đóng gói sẵn để tái sử dụng, bạn chủ động gọi. Framework là thư viện cộng với quy tắc bạn phải theo; khác biệt cốt lõi là IoC ("Don't call us, we'll call you").
::::

::::deep[REST: API, sáu ràng buộc, stateless và Richardson]
REST không phải giao thức: resource có URL, client trao đổi representation (JSON) qua method HTTP chuẩn. **API** là hợp đồng giữa hai phần mềm: gọi thế nào, gửi gì, nhận gì, lỗi ra sao. **REST** là phong cách kiến trúc do Roy Fielding mô tả năm 2000.

Sáu ràng buộc: **Client-Server**, **Stateless** (mỗi request mang đủ thông tin), **Cacheable**, **Uniform Interface**, **Layered System**, và **Code on Demand** (duy nhất không bắt buộc). Phần lớn API "REST" chỉ đạt level 2 **Richardson Maturity Model** (đúng method và status code), rất ít làm HATEOAS.

- API giống cái điều khiển TV: bấm nút, không cần biết mạch bên trong. REST (Representational State Transfer) mô hình hoá hệ thống thành **resource** (dữ liệu hoặc chức năng) có định danh là URL; client trao đổi **representation** (JSON, XML...) qua tập thao tác chuẩn. Mục tiêu: đơn giản, nhẹ, dễ mở rộng.
- Client-Server: tách giao diện khỏi lưu trữ và xử lý, hai bên phát triển độc lập. Stateless: token, tham số đi trong request, server không giữ session của client giữa các request, nên thêm instance sau load balancer mà không cần sticky session (ghim một client vào một instance). Cacheable: response tự nói nó cache được không và bao lâu, ví dụ `Cache-Control: max-age=3600`. Uniform Interface: mọi resource truy cập cùng một kiểu, định danh bằng URI, thao tác qua representation; message tự mô tả gồm method, content type, status; HATEOAS là response chứa link tới thao tác tiếp theo. Layered System: client không biết mình nói chuyện trực tiếp với server hay qua CDN, load balancer, API gateway. Code on Demand: server gửi code cho client chạy, ví dụ JavaScript.
- "Stateless" nói về trạng thái *hội thoại*; trạng thái nghiệp vụ vẫn nằm trong database. Stateless không bắt buộc JWT: session ở Redis vẫn scale ngang được. So sánh và bẫy của JWT (thu hồi token, refresh token) ở [Xác thực: session cookie và JWT](/posts/xac-thuc-session-cookie-va-jwt). Nói rõ chuyện level 2 khi phỏng vấn.

| Level | Đặc điểm |
| --- | --- |
| 0 | Một endpoint, mọi thứ qua POST (kiểu RPC/SOAP) |
| 1 | Có nhiều resource (URL riêng) |
| 2 | Dùng đúng HTTP method và status code |
| 3 | Hypermedia (HATEOAS) |
::::

::::deep[Cấu trúc URL và JSON: fragment, ngày giờ, id lớn]
```
https://api.example.com:8443/api/v1/courses?category=java&page=0&size=20#reviews
\___/   \_____________/ \__/\_____________/ \___________________________/ \_____/
scheme      domain      port      path               query                fragment
```

:::til[Fragment của URL không bao giờ được gửi lên server]{level=junior}
Phần sau dấu `#` chỉ tới một phần trong resource; trình duyệt tự xử lý, **không bao giờ gửi lên server**.
:::

Thời điểm là chuỗi RFC 3339 ở UTC, ngày thuần là `"2023-10-01"`.

:::pitfall[Id kiểu long lớn hơn 2^53 bị làm tròn ở JavaScript]{level=mid}
Number của JavaScript là double 64-bit: id `long` kiểu Snowflake hãy serialize thành string. Tiền dùng `BigDecimal` hoặc số nguyên đơn vị nhỏ nhất, không `double`.
:::

- REST API là một tập endpoint (URL) áp dụng REST trên HTTP. Scheme là `http` hoặc `https`; domain (host) là tên thay cho IP, DNS phân giải; port bỏ trống thì mặc định 80 (http) hoặc 443 (https); path là đường dẫn tới resource; query parameter là thông tin bổ sung, không bắt buộc (lọc, sắp xếp, phân trang).
- JSON là định dạng text cho object, array, string, number, boolean, null. Lựa chọn khác: XML, YAML, hoặc binary như Protobuf, Avro. REST API khai báo JSON qua `Content-Type: application/json` và `Accept: application/json`. Tiền tính bằng đồng, cent.
- Ngày giờ: ví dụ `"2023-09-25T09:20:52.342Z"`; đừng để Jackson trả `LocalDate` thành mảng `[2023,10,1]`. Kết quả chạy thật của Jackson với từng cấu hình và bẫy khi đọc `OffsetDateTime` ở bài [Lưu ngày giờ trong PostgreSQL, MySQL và JSON](/posts/luu-ngay-gio-trong-database-va-json).
::::

::::deep[Quy ước đặt URL, soft delete và hai lỗi hay gặp trong ví dụ sort]
Danh từ số nhiều (`POST /orders`, không `POST /createOrder`; `/users/34`), có `/api/v1/...`, kebab-case trên path (`/course-categories`), JSON nhất quán (bài này snake_case). Hành động không phải CRUD thành resource con: `POST /v1/orders/145/cancel`. Sort dùng `sort=price,-name`, không `+price`.

:::tradeoff[Soft delete bằng DELETE hay PATCH trạng thái]{level=mid}
`DELETE /users/34` nếu resource "biến mất" với client (GET sau đó 404); user bị khoá vẫn đọc được thì `PATCH /users/34` với `{"status": "DISABLED"}`.
:::

- Method HTTP đã là động từ. Collection và phần tử chung một gốc (`/users`). kebab-case còn gọi là "slug-case"; URL có thể phân biệt hoa thường, nên chữ thường và gạch nối an toàn nhất.
- snake_case cho JSON body là *quy ước của bài này*, không phải chuẩn REST. Google và nhiều API Java dùng camelCase, Stripe và GitHub dùng snake_case. Jackson: `spring.jackson.property-naming-strategy=SNAKE_CASE`.

| Hành động | Request |
| --- | --- |
| Tạo đơn hàng | `POST /order-service/v1/orders` |
| Xem chi tiết đơn 145 | `GET /order-service/v1/orders/145` |
| Chỉ sửa tuổi của user 34 | `PATCH /user-service/v1/users/34` |
| Vô hiệu hoá user 34 | `DELETE /user-service/v1/users/34` |
| Danh sách khoá học của giảng viên 7 | `GET /v1/teachers/7/courses` |
| Hành động không phải CRUD | `POST /v1/orders/145/cancel` hoặc `POST /v1/orders/145/cancellation` |

:::pitfall[Dấu + trong query string bị giải mã thành khoảng trắng]{level=mid}
**Lỗi hay gặp trong ví dụ sort**: `?sort=+price,-name`. Trong query string, `+` được giải mã thành **khoảng trắng** (quy ước form encoding), nên server nhận `" price"`. Muốn dùng `+` phải encode thành `%2B`. An toàn hơn: `sort=price,-name`, `sort=price:asc,name:desc`, hoặc kiểu Spring Data `sort=price,asc&sort=name,desc`.

Lỗi thứ hai: `/users?sort=+price,-name?offset=0&limit=10` có **hai dấu `?`**. Chỉ dấu đầu mở query string, tham số sau phải nối bằng `&` (`?sort=price,-name&offset=0&limit=10`). Nếu không, server nhận `sort` = `" price,-name?offset=0"` và không có `offset`.
:::
::::

::::deep[Phân trang: offset hay cursor, SQL keyset]
:::tradeoff[Offset hay cursor (keyset) pagination]{level=senior}
| | Offset (`LIMIT 10 OFFSET 1000`) | Cursor/keyset |
| --- | --- | --- |
| Nhảy tới trang bất kỳ | Được | Không |
| Hiệu năng trang sâu | Giảm dần | Ổn định |
| Ổn định khi dữ liệu thay đổi | Lặp/nhảy phần tử | Ổn định |
| Phù hợp | Bảng quản trị nhỏ | Feed, infinite scroll, API công khai |

```sql
-- Trang tiếp theo sau phần tử cuối có (created_at, id) = ('2026-11-01 10:00', 981)
SELECT id, title, created_at
FROM courses
WHERE (created_at, id) < ('2026-11-01 10:00', 981)
ORDER BY created_at DESC, id DESC
LIMIT 20;
```

Luôn **giới hạn `size` tối đa** (ví dụ 100).
:::

- `page/size` và `offset/limit` đều là **offset pagination**: DB vẫn đọc rồi bỏ 1000 dòng đầu; dữ liệu chèn hoặc xoá giữa hai lần gọi làm phần tử bị lặp hoặc bị nhảy.
- Cursor nhớ vị trí cuối cùng của trang trước. Có index trên `(created_at, id)` thì mọi trang nhanh như nhau. Response trả `next_cursor` (thường base64 của các giá trị cuối) để client gửi lại. Giới hạn `size` để client không kéo cả bảng.
- Bài [REST API nâng cao](/posts/thiet-ke-rest-api-nang-cao) đi tiếp ở quy mô lớn: điều kiện để cursor đúng và không bị client sửa, deferred join khi buộc dùng `OFFSET`, whitelist field sort, và định nghĩa chặt safe/idempotent cho từng method.
::::

::::deep[Versioning: bốn cách, chính sách tương thích, Spring Framework 7]
:::tradeoff[Versioning API: URI, header, media type hay query]{level=senior}
URI (`/api/v1/users`) phổ biến nhất: rõ, dễ route, dễ cache. Quan trọng hơn là **chính sách tương thích**: thêm field/endpoint thì tương thích; đổi tên, xoá, đổi kiểu, đổi ý nghĩa là breaking; khai tử bằng header `Deprecation` và `Sunset`.
:::

:::til[Spring Framework 7 có sẵn API versioning]{level=mid}
Spring Framework 7 / Spring Boot 4 hỗ trợ versioning có sẵn (`@GetMapping(version = "1.1")` cùng chiến lược path/header/query/media type). Version không được hỗ trợ trả 400; `StandardApiVersionDeprecationHandler` gửi được header `Deprecation`, `Sunset` và `Link`. Trước đó phải tự làm bằng path prefix.
:::

| Cách | Ví dụ | Ưu | Nhược |
| --- | --- | --- | --- |
| URI | `/api/v1/users` | Rõ ràng, dễ route, dễ cache | "Không thuần REST" vì cùng resource có hai URI |
| Header tuỳ chỉnh | `X-API-Version: 2` | URL sạch | Khó test bằng trình duyệt, dễ quên |
| Media type | `Accept: application/vnd.example.v2+json` | Đúng tinh thần HTTP nhất | Phức tạp, ít người dùng |
| Query | `?version=2` | Đơn giản | Dễ lẫn với tham số lọc |

URI versioning là lựa chọn của bài này. Thêm field thì client phải bỏ qua field lạ; breaking change cần version mới. Header `Deprecation` được chuẩn hoá ở RFC 9745 (3/2025), `Sunset` ở RFC 8594.
::::

::::deep[Định dạng lỗi thống nhất: RFC 9457 Problem Details]
**RFC 9457 Problem Details** (thay RFC 7807), `Content-Type: application/problem+json`:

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

Log chi tiết ở server, response chỉ trả `trace_id`. Không bao giờ trả stack trace hay câu SQL trong response. Đừng để mỗi controller trả lỗi một kiểu. Spring 6+ có sẵn `ProblemDetail` và `ErrorResponseException`. Stack trace hay SQL trong response là lộ thông tin cho kẻ tấn công.
::::

::::deep[Caching với HTTP header và ETag]
| Header | Nghĩa |
| --- | --- |
| `no-cache` / `no-store` | Lưu nhưng **phải hỏi lại** / **không được lưu** |
| `private` / `public` | Chỉ trình duyệt / cả CDN |
| ETag + `If-None-Match` | Chưa đổi thì `304 Not Modified` |
| ETag + `If-Match` khi ghi | Đã bị sửa thì `412 Precondition Failed`: **optimistic locking trên HTTP** |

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
Nó hash body sau khi dựng xong response: tiết kiệm băng thông, **không** tiết kiệm CPU hay truy vấn DB.
:::

- Dữ liệu riêng của user phải `private` hoặc `no-store`. `Cache-Control: max-age=3600`: cache được 3600 giây. `no-store` cho dữ liệu nhạy cảm. `public` là CDN, proxy cũng được.
- ETag là "số phiên bản" của response: server trả `ETag: "v7"`, lần sau client gửi `If-None-Match: "v7"`; chưa đổi thì 304 không body.
- Khi ghi: client `PUT` kèm `If-Match: "v7"`; người khác đã sửa thành v8 thì 412. Khớp với `@Version` trong JPA (xem [ORM và JPA](/posts/orm-va-jpa)).
- `ShallowEtagHeaderFilter` của Spring tính ETag từ hash của body.
::::

::::deep[REST so với SOAP, gRPC, GraphQL]
REST cho API công khai và frontend; gRPC cho service nội bộ cần nhanh; GraphQL khi nhiều loại client cần dữ liệu khác nhau; SOAP khi buộc tích hợp hệ thống cũ.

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
SOAP nặng và khó cache vì mọi thứ là POST; gRPC (HTTP/2 + Protobuf) cần gRPC-Web/proxy cho trình duyệt; GraphQL tránh over/under-fetching (lấy thừa/thiếu dữ liệu) nhưng khó cache, dễ N+1 ở resolver, thường làm Backend-for-Frontend.
:::
::::

::::deep[Cấu trúc dự án Spring Boot: tầng, package phụ trợ, theo tính năng]
controller → service → repository, mỗi tầng một việc, chỉ đưa DTO ra ngoài.

```mermaid
flowchart LR
  C[Client] -->|HTTP + JSON| CT[Controller]
  CT -->|DTO| SV[Service]
  SV -->|Entity| RP[Repository]
  RP -->|SQL| DB[(Database)]
```

DTO (Java 17+ dùng `record`) là thứ duy nhất ra ngoài; service giữ `@Transactional`. Không trả thẳng entity: lộ field nhạy cảm (password hash), dính lazy loading và vòng lặp khi serialize quan hệ hai chiều, API bị trói vào schema DB.

| Thành phần | Việc |
| --- | --- |
| Controller | Nhận request, validate input, gọi service, trả response; không chứa logic nghiệp vụ |
| DTO | Object chở dữ liệu giữa các tầng và ra ngoài |
| Service | Logic nghiệp vụ, ranh giới transaction |
| Repository | Truy vấn và thao tác dữ liệu |
| Entity | Class ánh xạ với bảng |

Ngoài các tầng chính còn `model`, `util`, `constant`, `exception`, `config`, `filter`.

| Package | Chứa gì |
| --- | --- |
| `model` | Class nghiệp vụ không phải entity, không phải DTO: kết quả tính toán, tham số đầu vào cho service |
| `util` | Hàm tiện ích không trạng thái (xử lý ngày, chuỗi...) |
| `constant` | Enum, hằng số |
| `exception` | Exception tuỳ chỉnh và `@RestControllerAdvice` xử lý lỗi tập trung |
| `config` | Các `@Configuration` và bean không thuộc tầng nào (Jackson, CORS, security, client HTTP) |
| `filter` | Servlet filter: logging request, gắn trace id, xác thực |

:::tradeoff[Package-by-layer hay package-by-feature]{level=mid}
Dự án lớn thường chuyển từ theo tầng sang **theo tính năng** (`course/`, `enrollment/`, `payment/`), mỗi package có controller, service, repository riêng: code liên quan nằm gần, `package-private` che chi tiết. Ép quy tắc phụ thuộc (controller không gọi thẳng repository) bằng ArchUnit hoặc Spring Modulith thay vì review bằng mắt.
:::
::::

::::deep[Dựng khung pet project E-Learning (1): khởi tạo project và API "Hello"]
Pet project là nền tảng **khoá học online (E-Learning)**: học viên (`user`), giáo viên và admin (hai bảng riêng), khoá học → chương → bài học (loại VIDEO/PDF/DOCX/SLIDE, có thứ tự), lượt đăng ký kèm rating/review, và tiến độ từng bài (START/PROCESSING/DONE). Schema đầy đủ và các truy vấn ở [Bài tập SQL trên database E-Learning](/posts/bai-tap-sql-e-learning). Đừng nhầm: cụm [Thực hành backend](/posts/pet-project-thuc-hanh) phân tích hệ thống **đặt phòng khách sạn**, là *ví dụ mẫu* về cách đi từ yêu cầu đến thiết kế dữ liệu và API; ở đây áp dụng phương pháp đó cho E-Learning.

**Yêu cầu:** tạo project Spring Boot cho pet project, đẩy lên Git, và viết một endpoint trả về chuỗi chào mừng của dự án khoá học online.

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

`@RestController` = `@Controller` + `@ResponseBody`, nên giá trị trả về được ghi thẳng vào response body (String thì `text/plain`, object thì Jackson chuyển thành JSON). Nhớ kiểm tra `.gitignore` đã loại `target/` và file cấu hình chứa mật khẩu.
::::

::::deep[Dựng khung pet project E-Learning (2): toàn bộ URL và controller "echo"]
**Yêu cầu:** định nghĩa đủ các endpoint REST theo chức năng của pet project. Chưa cần logic: mỗi endpoint trả lại chính body hoặc tham số nhận được, không có thì trả `null`. Mục đích là chốt hợp đồng API trước khi code nghiệp vụ.

Hai quyết định đáng nhớ: tiến độ và review dùng `PUT` (idempotent, retry không tạo bản trùng), và các route `/me/...` lấy học viên từ token thay vì nhận `user_id` trên URL.

Endpoint bám theo các bảng của schema (giáo viên, khoá học, chương, bài học, đăng ký, tiến độ, đánh giá):

| Chức năng | Endpoint |
| --- | --- |
| Tìm kiếm, lọc, phân trang khoá học | `GET /api/v1/courses?keyword=&teacher_id=&status=ACTIVE&page=0&size=20&sort=created_date:desc` |
| Xem chi tiết | `GET /api/v1/courses/{course_id}` |
| Tạo khoá học | `POST /api/v1/courses` |
| Cập nhật toàn bộ | `PUT /api/v1/courses/{course_id}` |
| Cập nhật một phần | `PATCH /api/v1/courses/{course_id}` |
| Xoá | `DELETE /api/v1/courses/{course_id}` |
| Khoá học của một giảng viên | `GET /api/v1/teachers/{teacher_id}/courses` |
| Học viên đăng ký khoá học | `POST /api/v1/courses/{course_id}/enrollments` |
| Danh sách chương của khoá (theo thứ tự) | `GET /api/v1/courses/{course_id}/chapters` |
| Thêm chương | `POST /api/v1/courses/{course_id}/chapters` |
| Bài học của một chương | `GET /api/v1/chapters/{chapter_id}/lessons` |
| Thêm bài học (`type`: VIDEO, PDF, DOCX, SLIDE) | `POST /api/v1/chapters/{chapter_id}/lessons` |
| Khoá học tôi đã đăng ký, lọc theo tiến độ | `GET /api/v1/me/enrollments?status=PROCESSING` |
| Cập nhật tiến độ một bài (`{"status": "DONE"}`) | `PUT /api/v1/me/courses/{course_id}/lessons/{lesson_id}/progress` |
| Chấm điểm và review khoá đã học (`{"rating": 5, "review": "..."}`) | `PUT /api/v1/me/courses/{course_id}/review` |
| Admin khoá tài khoản học viên (`{"status": "INACTIVE"}`) | `PATCH /api/v1/users/{user_id}` |
| Quản lý giáo viên (bảng riêng, không phải role) | `GET/POST /api/v1/teachers`, `GET/PATCH /api/v1/teachers/{teacher_id}` |

Tiến độ và review dùng `PUT` vì mỗi lượt đăng ký chỉ có **một** bản ghi tiến độ cho mỗi bài và **một** review. Client gửi trạng thái mong muốn, gửi lại bao nhiêu lần cũng ra cùng kết quả (idempotent), nên app mobile retry khi mạng chập chờn không tạo bản trùng. `/me/...` lấy học viên từ token, để không ai sửa được tiến độ của người khác bằng cách đổi id.

Ngược lại, `POST /api/v1/chapters/{chapter_id}/lessons` (thêm bài học) hay một API thanh toán không idempotent: app retry sau khi mất response là tạo thêm một bản ghi. Cách chuẩn là client gửi header `Idempotency-Key` và server dựa vào một unique constraint để trả lại kết quả lần đầu; cài đặt và chạy thử trên PostgreSQL ở bài [Idempotency phần 1](/posts/idempotency-trong-he-thong-phan-tan).

```java
public record CourseRequest(
        @NotBlank @Size(max = 255) String name,
        @Size(max = 1000) String description,
        @NotNull Long teacherId) {}

public record CourseSearchParams(String keyword, Long teacherId, String status,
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
Với `spring.jackson.property-naming-strategy=SNAKE_CASE`, field `teacherId` ra vào JSON là `teacher_id`. Nhưng query param không đi qua Jackson, nên `teacher_id` trên URL không tự map vào `teacherId` của `CourseSearchParams`: đặt tên query param camelCase, hoặc khai báo `@RequestParam("teacher_id")`. Với PATCH, nhận `Map` hoặc `JsonNode` để phân biệt "không gửi field" với "gửi `null`", điều record không phân biệt được.
:::
::::

::::deep[Dựng khung pet project E-Learning (3): cấu trúc thư mục rỗng với `.gitkeep`]
**Yêu cầu:** tạo sẵn các package (controller, dto, service, repository, entity, config...) và đẩy lên Git dù chưa có code.

:::til[.gitkeep là quy ước, không phải tính năng của Git]{level=junior}
Git chỉ theo dõi **file**, không theo dõi thư mục, nên thư mục rỗng không được commit. `.gitkeep` chỉ là một file rỗng theo quy ước để giữ thư mục lại.
:::

```bash
BASE=src/main/java/com/vinhnq/elearning
for p in controller dto service repository entity model util constant exception config filter; do
  mkdir -p "$BASE/$p" && touch "$BASE/$p/.gitkeep"
done
git add . && git commit -m "Add the package skeleton" && git push
```

Khi package đã có file Java thật, xoá `.gitkeep` đi.
::::

::::deep[Tham khảo]
Kiểm tháng 11/2026:

- [Spring Boot 4.0 Migration Guide](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Migration-Guide): bỏ Undertow vì Spring Boot 4 cần Servlet 6.1; [tài liệu Spring Boot](https://docs.spring.io/spring-boot/reference/web/servlet.html) chỉ còn Tomcat và Jetty.
- [Spring Framework: API Versioning](https://docs.spring.io/spring-framework/reference/web/webmvc-versioning.html) và [`@RequestMapping` version](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-requestmapping.html): `@GetMapping(version = "1.1")`, chiến lược path/header/query/media type, 400 khi version không hỗ trợ.
- [RFC 9457 Problem Details](https://www.rfc-editor.org/rfc/rfc9457) (thay RFC 7807), [RFC 9745 Deprecation header](https://www.rfc-editor.org/rfc/rfc9745), [RFC 8594 Sunset header](https://www.rfc-editor.org/rfc/rfc8594).
::::

## 5. Làm việc với AI

**Ý chính:** AI sinh controller và OpenAPI rất nhanh, nhưng hay trả thẳng entity, dùng offset cho mọi danh sách và "dọn dẹp" tên field mà không biết đó là breaking change.

**Giao cho AI:** sinh OpenAPI từ bảng endpoint, viết DTO và mapper, viết `@RestControllerAdvice` theo format lỗi của repo, viết test hợp đồng cho từng status code.

**Tự kiểm trong code AI viết:**

- [ ] Không có `@Entity` nào trong kiểu trả về của controller; tìm `ResponseEntity<` với tên entity.
- [ ] POST tạo mới trả `201` kèm `Location`; lỗi trả `application/problem+json`, không stack trace.
- [ ] Danh sách có giới hạn `size` tối đa; feed hay bảng lớn dùng cursor có tie-breaker (`id`).
- [ ] So OpenAPI cũ và mới bằng công cụ diff (openapi-diff, oasdiff): không đổi tên, xoá hay đổi kiểu field ở cùng version.
- [ ] Id `long` lớn ra JSON là string; tiền không phải `double`.
- [ ] Endpoint `/me/...` lấy user từ token, không nhận `user_id` từ client.

**Prompt mẫu:**

```text
Thêm endpoint GET /v1/courses/{id}/reviews (Spring Boot 4, Java 21) theo quy ước repo:
DTO record, không trả entity; cursor pagination theo (created_at DESC, id DESC), size mặc định 20, tối đa 100;
lỗi theo ProblemDetail trong ApiExceptionHandler. KHÔNG sửa field của DTO đang có.
Viết test: trang 1 và trang 2 không trùng khi hai review có cùng created_at; size=500 bị giới hạn.
Cuối cùng liệt kê mọi thay đổi với hợp đồng API hiện tại (nếu có).
```

## 6. Bài tập thời AI

**Ý chính:** luyện phán đoán trên hợp đồng API: duyệt phân trang, chọn cách đổi field, đọc sự cố id bị làm tròn.

### Bài 1: Duyệt cursor pagination "ổn định"

AI viết truy vấn trang tiếp theo cho feed review, mô tả PR: "cursor pagination, không lặp, không sót". Tìm lỗi, nêu test chứng minh, sửa.

```sql
SELECT id, body, created_at FROM reviews
WHERE course_id = :courseId AND created_at < :lastCreatedAt
ORDER BY created_at DESC
LIMIT :size;
```

::::deep[Lời giải Bài 1]
Không có tie-breaker. Nhiều review cùng `created_at` (import hàng loạt, timestamp làm tròn tới giây) mà trang trước dừng giữa nhóm đó thì `created_at < :last` bỏ qua phần còn lại của nhóm: **sót** dữ liệu. Thứ tự giữa các dòng trùng `created_at` cũng không xác định, nên hai lần gọi có thể ra khác nhau.

Test: chèn 5 review cùng `created_at`, `size=2`, duyệt hết các trang: chỉ thấy 2 thay vì 5.

Sửa: so sánh theo cặp và sắp xếp theo cặp, có index `(course_id, created_at, id)`:

```sql
WHERE course_id = :courseId AND (created_at, id) < (:lastCreatedAt, :lastId)
ORDER BY created_at DESC, id DESC
```

Cursor gửi cho client là base64 của cả hai giá trị; nên ký hoặc kiểm hợp lệ để client không sửa được.
::::

### Bài 2: Chọn cách đổi tên field

Product muốn đổi `fullName` thành `name` trong `GET /v1/users/{id}`. AI đưa hai phương án: (A) đổi luôn trong v1, ghi release note; (B) thêm `name`, giữ `fullName` và đánh dấu deprecated trong OpenAPI, gửi header `Deprecation`/`Sunset`, xoá ở v2. Chọn, nêu lý do, nêu điều kiện làm lựa chọn đổi.

::::deep[Lời giải Bài 2]
Chọn **B**: thêm field là thay đổi tương thích, client cũ bỏ qua `name` và vẫn đọc `fullName`. (A) là breaking change: app mobile bản cũ đọc `fullName` ra `null`.

Lựa chọn đổi khi bạn **kiểm soát mọi client** và deploy cùng lúc (frontend nội bộ trong cùng repo, không có app mobile hay đối tác): khi đó (A) rẻ hơn. Trước khi xoá `fullName` ở v2, đo xem còn ai gọi (log theo `User-Agent` hay API key) chứ không đoán.
::::

### Bài 3: Đọc sự cố

Sau khi chuyển id sang Snowflake, frontend báo "không tìm thấy đơn". Log server: `GET /v1/orders/1234567890123456800` trả 404. DB có đơn `1234567890123456789`. JSON response của danh sách: `"id": 1234567890123456789`. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 3]
**Chẩn đoán:** id lớn hơn 2^53 (9.007.199.254.740.992); `JSON.parse` của JavaScript đọc số thành double và làm tròn thành `1234567890123456800`, rồi frontend gọi lại bằng id đã sai.

**15 phút:** nếu frontend chưa phát hành rộng, tạm thêm field `id_str` dạng string (thêm field là tương thích) và cho frontend dùng nó.

**Sửa gốc:** serialize id `long` thành string trong mọi DTO (`String id` như `CourseResponse`, hoặc `@JsonFormat(shape = STRING)`), ghi vào quy ước API và thêm test hợp đồng kiểm kiểu của `id`.
::::

## Ghi nhớ

- [ ] Spring Boot thêm gì vào Spring; xem auto-config bằng `--debug`.
- [ ] Sáu ràng buộc REST; "stateless" vẫn có database.
- [ ] Offset hay cursor; viết được SQL keyset có tie-breaker.
- [ ] Thay đổi nào là breaking; khai tử version cũ bằng `Deprecation` và `Sunset`.
- [ ] `no-cache` vs `no-store`; ETag cho 304 và optimistic locking.
- [ ] Không trả thẳng entity, luôn qua DTO.
- [ ] Duyệt API AI sinh: diff OpenAPI để bắt breaking change, kiểm entity lọt ra ngoài và cursor thiếu tie-breaker.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| stateless | /ˈsteɪt.ləs/ | không lưu trạng thái phiên | "Because the API is stateless, we can add instances behind the load balancer." |
| resource | /ˈriː.sɔːrs/ | tài nguyên | "Each resource is identified by a URI." |
| representation | /ˌrep.rɪ.zenˈteɪ.ʃən/ | cách biểu diễn | "The client exchanges JSON representations of the resource." |
| endpoint | /ˈend.pɔɪnt/ | điểm cuối API | "We expose one endpoint per resource collection." |
| backward compatible | /ˈbæk.wərd kəmˈpæt.ə.bəl/ | tương thích ngược | "Adding an optional field is a backward-compatible change." |
| breaking change | /ˈbreɪ.kɪŋ tʃeɪndʒ/ | thay đổi phá vỡ client | "Renaming a field is a breaking change, so it needs a new version." |
| pagination | /ˌpædʒ.əˈneɪ.ʃən/ | phân trang | "We switched to cursor pagination because deep offsets were slow." |
| over-fetching | /ˌoʊ.vərˈfetʃ.ɪŋ/ | lấy thừa dữ liệu | "GraphQL helps avoid over-fetching on mobile clients." |
| conditional request | /kənˈdɪʃ.ən.əl rɪˈkwest/ | request có điều kiện | "A conditional request with If-None-Match can return 304." |
| contract | /ˈkɑːn.trækt/ | hợp đồng API | "We agree on the API contract before writing business logic." |
| auto-configuration | /ˌɔː.toʊ kənˌfɪɡ.jəˈreɪ.ʃən/ | cấu hình tự động | "Spring Boot's auto-configuration backs off as soon as you define your own bean." |
| hypermedia | /ˈhaɪ.pɚˌmiː.di.ə/ | link trong response | "Very few public APIs actually use hypermedia controls." |
