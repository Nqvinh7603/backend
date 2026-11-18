---
title: "REST API: nguyên tắc REST, quy ước thiết kế API và cấu trúc dự án Spring Boot"
description: "Spring Boot là gì, sáu ràng buộc của REST, quy ước URL, phân trang, versioning, format lỗi, cache HTTP, so sánh với gRPC/GraphQL và cách tổ chức một dự án Spring Boot."
date: 2026-11-17
area: api-web
level: mid
kind: concept
series: backend-fundamentals
tags: [rest-api, pagination, api-versioning, problem-details, http-caching, layered-architecture]
---

> Cụm bài **Web và REST API**: [1. Web và HTTP](/posts/web-va-rest-api) · **2. Thiết kế REST API và Spring Boot**

Phần này giả định bạn đã nắm ngữ nghĩa HTTP: method nào safe, method nào idempotent, status code nào dùng khi nào (xem [phần 1](/posts/web-va-rest-api)). Ở đây ta đi tiếp lên tầng thiết kế: Spring Boot giúp gì, REST thực sự là gì, những quy ước đặt URL, phân trang, versioning, format lỗi và cache mà một API production cần, so sánh REST với SOAP/gRPC/GraphQL, và cách tổ chức code trong một dự án Spring Boot. Cuối bài là các bài tập dựng khung pet project.

## 1. Giới thiệu Spring Boot

### 1.1. Library và framework

- **Library**: code đóng gói sẵn để tái sử dụng. Bạn chủ động gọi nó khi nào, ở đâu tuỳ bạn (Jackson, Guava, Apache Commons).
- **Framework**: bộ khung gồm thư viện cộng với quy tắc và khái niệm bạn phải theo. Điểm khác cốt lõi là **Inversion of Control**: framework gọi code của bạn, không phải ngược lại. Bạn viết `@GetMapping` và Spring quyết định khi nào gọi method đó. ("Don't call us, we'll call you.")

Xem thêm về IoC ở bài [IoC và Dependency Injection](/posts/ioc-va-dependency-injection).

### 1.2. Spring và Spring Boot

Spring là framework Java rất phổ biến (IoC container, AOP, transaction, web MVC, data, security...). Nhược điểm của Spring "cổ điển" là phải cấu hình nhiều: XML, tự khai báo DispatcherServlet, DataSource, deploy WAR lên Tomcat bên ngoài, tự chọn version các thư viện sao cho tương thích.

Spring Boot chạy Spring bên dưới và gỡ bỏ phần cực nhọc đó:

| Tính năng | Cơ chế thực sự |
| --- | --- |
| Cấu hình tự động | Các class `@AutoConfiguration` với `@ConditionalOnClass`, `@ConditionalOnMissingBean`... Có thư viện trên classpath và bạn chưa tự khai báo bean thì Boot tạo giúp |
| Giải quyết xung đột dependency | **Starter** gom dependency theo mục đích, và **BOM** (`spring-boot-dependencies`) chốt version của hàng trăm thư viện đã được test cùng nhau |
| Nhúng web server | Tomcat (mặc định), Jetty hoặc Undertow chạy bên trong một file JAR thực thi; `java -jar app.jar` là chạy |
| Production-ready | Actuator: health check, metrics, info |

Mẹo debug: chạy với `--debug` để xem *condition evaluation report*, biết auto-config nào được bật và vì sao.

## 2. REST

### 2.1. API là gì

**API** (Application Programming Interface) là hợp đồng giữa hai phần mềm: gọi thế nào (giao thức, địa chỉ), gửi gì (input), nhận gì (output), lỗi ra sao. Ví dụ đời thường: cái điều khiển TV (bạn bấm nút, không cần biết mạch bên trong), hay thủ thư (bạn đưa yêu cầu, thủ thư tìm sách trong kho và đưa lại).

### 2.2. REST là gì

**REST** (Representational State Transfer) là một **phong cách kiến trúc** do Roy Fielding mô tả năm 2000, không phải giao thức hay chuẩn. Ý tưởng: hệ thống được mô hình hoá thành các **resource** (dữ liệu hoặc chức năng) có định danh (URL); client thao tác resource bằng cách trao đổi các **representation** (JSON, XML...) qua một tập thao tác chuẩn. Mục tiêu là đơn giản, nhẹ, dễ mở rộng.

### 2.3. Sáu ràng buộc của REST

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

### 2.4. REST API và cấu trúc URL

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

### 2.5. JSON

JSON là định dạng text để biểu diễn dữ liệu có cấu trúc (object, array, string, number, boolean, null), dùng để lưu trữ và truyền dữ liệu. Các lựa chọn khác: XML, YAML, hoặc dạng binary như Protobuf, Avro. REST API thường dùng JSON cho cả request body và response body, khai báo qua header `Content-Type: application/json` và `Accept: application/json`.

:::pitfall[Id kiểu long lớn hơn 2^53 bị làm tròn ở JavaScript]{level=mid}
JSON number trong JavaScript là double 64-bit, nên id kiểu `long` lớn hơn 2^53 sẽ bị làm tròn ở frontend. Với id kiểu Snowflake, hãy serialize thành string. Tiền tệ nên dùng `BigDecimal` hoặc số nguyên đơn vị nhỏ nhất (đồng, cent), không dùng `double`.
:::

Ngày giờ trong JSON cũng cần quy ước chung: thời điểm là chuỗi RFC 3339 ở UTC (`"2023-09-25T09:20:52.342Z"`), ngày thuần là `"2023-10-01"`, đừng để Jackson trả `LocalDate` thành mảng `[2023,10,1]`. Bảng kết quả chạy thật của Jackson với từng cấu hình, và các bẫy khi đọc `OffsetDateTime`, ở bài [Lưu ngày giờ trong PostgreSQL, MySQL và JSON](/posts/luu-ngay-gio-trong-database-va-json).

### 2.6. Quy ước đặt URL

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
**Một lỗi trong ví dụ của slide**: `?sort=+price,-name`. Trong query string, dấu `+` được giải mã thành **khoảng trắng** (quy ước form encoding), nên server nhận `" price"`. Muốn dùng `+` phải encode thành `%2B`. Cách an toàn hơn: `sort=price,-name`, `sort=price:asc,name:desc` (cách còn lại trong slide), hoặc kiểu Spring Data `sort=price,asc&sort=name,desc`. Đường link ví dụ trong slide còn có lỗi thứ hai: `/users?sort=+price,-name?offset=0&limit=10` có **hai dấu `?`**. Chỉ dấu `?` đầu tiên mở query string; tham số thứ hai phải nối bằng `&` (`?sort=price,-name&offset=0&limit=10`), nếu không server nhận `sort` có giá trị `" price,-name?offset=0"` và không có `offset`.
:::

### 2.7. Phân trang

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

Bài [REST API nâng cao](/posts/thiet-ke-rest-api-nang-cao) đi tiếp phần này ở quy mô lớn: cursor pagination có điều kiện đúng và cursor không bị client sửa, deferred join khi buộc phải dùng `OFFSET`, whitelist field sort, cùng định nghĩa chặt của safe và idempotent cho từng method.

### 2.8. Versioning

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

### 2.9. Định dạng lỗi thống nhất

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

### 2.10. Caching với HTTP header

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

## 3. REST so với SOAP, gRPC, GraphQL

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

## 4. Cấu trúc dự án Spring Boot

### 4.1. Các tầng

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

### 4.2. Các package phụ trợ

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

Các bài tập trong hai buổi này đều xoay quanh pet project của khoá học: một nền tảng **khoá học online (E-Learning)**. Theo schema mà khoá học đưa ra ở buổi thực hành, hệ thống có học viên (`user`), giáo viên và admin (hai bảng riêng), khoá học → chương → bài học (bài có loại VIDEO/PDF/DOCX/SLIDE và thứ tự), lượt đăng ký kèm rating/review, và tiến độ từng bài với trạng thái START/PROCESSING/DONE. Schema đầy đủ và các truy vấn trên nó ở [Bài tập SQL trên database E-Learning](/posts/bai-tap-sql-e-learning).

Lưu ý để khỏi nhầm: cụm [Thực hành backend](/posts/pet-project-thuc-hanh) phân tích một hệ thống **đặt phòng khách sạn**. Đó là *ví dụ mẫu của giảng viên* về cách đi từ yêu cầu đến thiết kế dữ liệu và API; mình áp dụng đúng phương pháp đó cho pet project E-Learning ở dưới. Dưới đây là lời giải của mình cho từng bài.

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

Thiết kế endpoint cho pet project E-Learning, bám theo các bảng của schema (giáo viên, khoá học, chương, bài học, đăng ký, tiến độ, đánh giá):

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

Tiến độ và review dùng `PUT` vì mỗi lượt đăng ký chỉ có **một** bản ghi tiến độ cho mỗi bài và **một** review: client gửi trạng thái mong muốn, gửi lại bao nhiêu lần cũng ra cùng kết quả (idempotent), nên app mobile retry khi mạng chập chờn không tạo bản trùng. `/me/...` lấy học viên từ token đăng nhập thay vì nhận `user_id` trên URL, để không ai sửa được tiến độ của người khác bằng cách đổi id.

Ngược lại, `POST /api/v1/chapters/{chapter_id}/lessons` (thêm bài học) hay một API thanh toán không idempotent: app retry sau khi mất response là tạo thêm một bản ghi. Cách chuẩn là client gửi header `Idempotency-Key` và server dựa vào một unique constraint để trả lại kết quả của lần đầu; cài đặt và chạy thử trên PostgreSQL ở bài [Idempotency phần 1](/posts/idempotency-trong-he-thong-phan-tan).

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
Với `spring.jackson.property-naming-strategy=SNAKE_CASE`, field `teacherId` sẽ ra vào JSON là `teacher_id`. Lưu ý query param không đi qua Jackson, nên `teacher_id` trên URL không tự map vào `teacherId` của `CourseSearchParams`; hoặc đặt tên query param camelCase, hoặc khai báo `@RequestParam("teacher_id")`. Với PATCH, nhận `Map` hoặc `JsonNode` để phân biệt "không gửi field" với "gửi `null`", điều mà record không phân biệt được.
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

:::interview[Vì sao không nên trả entity trực tiếp ra API?]{level=junior}

Lộ field nhạy cảm, dính lỗi lazy loading hoặc vòng lặp vô hạn khi Jackson serialize quan hệ hai chiều, và mọi thay đổi schema DB đều thành breaking change cho client. DTO tách hợp đồng API khỏi mô hình lưu trữ.
:::

:::interview[Spring Boot khác Spring Framework thế nào?]{level=junior}
Spring Boot không thay thế Spring mà chạy Spring bên dưới với cấu hình mặc định hợp lý. Nó thêm auto-configuration (tạo bean dựa trên thư viện có trên classpath và chỉ khi bạn chưa tự khai báo), starter cùng BOM để chốt version các thư viện tương thích, server nhúng để chạy bằng `java -jar`, và Actuator cho health check, metrics. Bạn vẫn override được mọi mặc định; chạy với `--debug` để xem auto-config nào được bật và vì sao.
:::

### Mid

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

:::interview[Thiết kế format lỗi cho một hệ thống nhiều service như thế nào?]{level=senior}

Dùng chung một chuẩn, ví dụ RFC 9457 Problem Details: `type` (URI định danh loại lỗi, ổn định để client switch), `title`, `status`, `detail`, `instance`, cộng các field mở rộng như `errors` cho validation và `trace_id` để tra log. Status code phải đúng ngữ nghĩa để retry và monitoring hoạt động. Không lộ stack trace, SQL, tên class nội bộ. Đặt trong một thư viện dùng chung hoặc ở API gateway để mọi service nhất quán.
:::

:::interview[Một API GET bị gọi rất nhiều và chậm. Bạn tối ưu theo những hướng nào?]{level=senior}

Đo trước (APM, slow query log). Sau đó: tối ưu query và index, tránh N+1; cache HTTP (`Cache-Control`, ETag/304, CDN nếu là dữ liệu công khai); cache ứng dụng (Caffeine, Redis) với chiến lược invalidation rõ ràng; giảm payload (phân trang, chọn field, nén gzip/br); bật HTTP/2 keep-alive. Giới hạn tác động bằng rate limit và timeout. Mỗi lớp cache phải trả lời được câu hỏi "dữ liệu cũ tối đa bao lâu thì chấp nhận được".
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| stateless | /ˈsteɪt.ləs/ | không lưu trạng thái phiên | "Because the API is stateless, we can add instances behind the load balancer." |
| resource | /ˈriː.sɔːrs/ | tài nguyên | "Each resource is identified by a URI." |
| representation | /ˌrep.rɪ.zenˈteɪ.ʃən/ | bản thể, cách biểu diễn | "The client exchanges JSON representations of the resource." |
| endpoint | /ˈend.pɔɪnt/ | điểm cuối API | "We expose one endpoint per resource collection." |
| payload | /ˈpeɪ.loʊd/ | dữ liệu mang theo | "The payload is validated before it reaches the service layer." |
| backward compatible | /ˈbæk.wərd kəmˈpæt.ə.bəl/ | tương thích ngược | "Adding an optional field is a backward-compatible change." |
| breaking change | /ˈbreɪ.kɪŋ tʃeɪndʒ/ | thay đổi phá vỡ client | "Renaming a field is a breaking change, so it needs a new version." |
| pagination | /ˌpædʒ.əˈneɪ.ʃən/ | phân trang | "We switched to cursor pagination because deep offsets were slow." |
| over-fetching | /ˌoʊ.vərˈfetʃ.ɪŋ/ | lấy thừa dữ liệu | "GraphQL helps avoid over-fetching on mobile clients." |
| conditional request | /kənˈdɪʃ.ən.əl rɪˈkwest/ | request có điều kiện | "A conditional request with If-None-Match can return 304." |
| contract | /ˈkɑːn.trækt/ | hợp đồng API | "We agree on the API contract before writing business logic." |
| auto-configuration | /ˌɔː.toʊ kənˌfɪɡ.jəˈreɪ.ʃən/ | cấu hình tự động | "Spring Boot's auto-configuration backs off as soon as you define your own bean." |
| hypermedia | /ˈhaɪ.pɚˌmiː.di.ə/ | siêu phương tiện (link trong response) | "Very few public APIs actually use hypermedia controls." |

## Tổng kết

- Spring Boot = Spring + auto-configuration + starter/BOM + server nhúng.
- REST là phong cách kiến trúc với sáu ràng buộc; thiết kế API tốt còn cần versioning, phân trang, format lỗi và cache nhất quán.
- REST là mặc định cho API công khai; gRPC cho service nội bộ cần hiệu năng; GraphQL khi nhiều client cần dữ liệu khác nhau.
- Dự án Spring Boot chia controller → service → repository, chỉ đưa DTO ra ngoài; khi dự án lớn, cân nhắc tổ chức theo tính năng và kiểm tra quy tắc phụ thuộc bằng ArchUnit.

---

Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
