---
title: "Thiết kế REST API để client không vỡ: URL, phân trang, versioning, lỗi, cache và cấu trúc Spring Boot"
description: "API là hợp đồng với những client bạn không kiểm soát. Sáu ràng buộc REST, quy ước URL, offset hay cursor, chính sách tương thích và versioning (có sẵn trong Spring Framework 7), lỗi theo RFC 9457, ETag, chọn REST, gRPC hay GraphQL, chia tầng Spring Boot và cách duyệt API do AI sinh."
date: 2026-11-17
area: api-web
level: mid
access: free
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
```

- **API là hợp đồng** với client bạn không kiểm soát: app mobile cũ, đối tác; họ không deploy cùng bạn.
- URL là danh từ số nhiều, method là động từ; chỉ đưa **DTO** ra ngoài, không đưa entity.
- Offset chậm ở trang sâu và lặp phần tử khi dữ liệu đổi; **cursor** ổn định nhưng không nhảy trang.
- **Chính sách tương thích** quan trọng hơn chỗ đặt version: đổi tên, xoá, đổi kiểu là breaking.
- Lỗi theo **RFC 9457 Problem Details**; ETag + `If-Match` là optimistic locking trên HTTP.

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

## 1. Vấn đề

Team đổi `price` từ số `250000` thành object `{"amount": 250000, "currency": "VND"}` cho "chuẩn hơn". **30% người dùng** còn app bản cũ: app parse lỗi, crash ở màn giỏ hàng. Cùng tuần, đối tác báo trang 2 lặp đơn của trang 1.

## 2. Ý chính

Server đổi được trong một lần deploy, client thì không. Thiết kế cho **client cũ nhất còn đang chạy**; mặc định là thêm, không sửa.

| Quyết định | Sai thì trả giá |
| --- | --- |
| Trả entity thay DTO | lộ field nhạy cảm, schema DB thành hợp đồng, lazy loading khi serialize |
| Offset pagination cho feed | trang sâu chậm, lặp hoặc nhảy phần tử |
| Không có chính sách tương thích | mỗi đổi field là một lần app cũ vỡ |
| Lỗi mỗi chỗ một kiểu, trả 200 | client không phân biệt sửa request hay retry |
| Id `long` ra JSON dạng số | JavaScript làm tròn id lớn hơn 2^53 |

### 2.1 Chọn kỹ thuật nào?

| Kỹ thuật | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Cursor pagination | feed, API công khai, bảng lớn | bảng quản trị nhỏ cần nhảy trang |
| URI versioning (`/v1`) | API công khai | thay đổi tương thích: không cần version mới |
| ETag + `If-Match` | nhiều người sửa cùng resource (`412` khi đã bị sửa) | resource chỉ ghi một lần |
| gRPC | service nội bộ, latency thấp | trình duyệt gọi trực tiếp |
| GraphQL | nhiều loại client cần dữ liệu khác nhau | cần cache HTTP đơn giản, đội nhỏ |

### 2.2 Quy ước nhỏ, hậu quả lớn

- Thêm field, thêm endpoint là tương thích. Đổi tên, xoá, đổi kiểu, đổi ý nghĩa là **breaking**. Khai tử bằng header `Deprecation` và `Sunset`.
- Thời điểm là chuỗi RFC 3339 ở UTC; tiền không phải `double`.
- POST tạo mới trả `201` kèm `Location`; lỗi trả `application/problem+json`, chỉ kèm `trace_id`, không stack trace.

## 3. Trong Java

```java
public record CourseResponse(String id, String title, long version) {}   // id là string: an toàn với JS

@RestController
@RequestMapping("/v1/courses")
class CourseController {
    @GetMapping("/{id}")
    ResponseEntity<CourseResponse> get(@PathVariable long id) {
        CourseResponse c = courseService.get(id);                         // service trả DTO, không entity
        return ResponseEntity.ok().eTag(String.valueOf(c.version())).body(c);
    }
}

@RestControllerAdvice
class ApiExceptionHandler {
    @ExceptionHandler(CourseFullException.class)
    ProblemDetail full(CourseFullException e) {
        ProblemDetail p = ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, e.getMessage());
        p.setType(URI.create("https://api.example.com/problems/course-full"));
        return p;                                                         // 409, application/problem+json
    }
}
```

Spring Framework 7 (Boot 4) có sẵn API versioning: `@GetMapping(version = "1.1")`. Ngôn ngữ khác: NestJS dùng DTO class và exception filter; ASP.NET Core có `ProblemDetails` sẵn.

::::deep[REST thật sự là gì]
REST là phong cách kiến trúc, không phải giao thức: resource có URL, client trao đổi representation (JSON) qua method HTTP chuẩn. Sáu ràng buộc: Client-Server, **Stateless** (mỗi request mang đủ thông tin), Cacheable, Uniform Interface, Layered System, Code on Demand (tuỳ chọn).

"Stateless" nói về trạng thái *hội thoại*; dữ liệu nghiệp vụ vẫn ở database, và session ở Redis vẫn scale ngang được. Phần lớn API "REST" chỉ đạt level 2 của Richardson Maturity Model (đúng method và status code), rất ít làm HATEOAS. Nói rõ điều này khi phỏng vấn.
::::

## 4. Làm việc với AI

**Giao cho AI:** OpenAPI từ bảng endpoint, DTO và mapper, `@RestControllerAdvice` theo format lỗi của repo, test hợp đồng cho từng status code.

**Tự kiểm trong code AI viết:**

- [ ] Không có `@Entity` nào trong kiểu trả về của controller.
- [ ] So OpenAPI cũ và mới bằng `oasdiff`: không đổi tên, xoá hay đổi kiểu field ở cùng version.
- [ ] Danh sách có `size` tối đa; cursor có tie-breaker `id`.
- [ ] Id `long` lớn ra JSON là string.
- [ ] Endpoint `/me/...` lấy user từ token, không nhận `user_id` từ client.

## 5. Bài tập

### Bài 1: Đổi tên field

Product muốn đổi `fullName` thành `name` trong `GET /v1/users/{id}`. AI đưa: (A) đổi luôn trong v1, ghi release note; (B) thêm `name`, giữ `fullName` đánh dấu deprecated, gửi `Deprecation`/`Sunset`, xoá ở v2. Chọn và nêu điều kiện làm lựa chọn đổi.

::::deep[Lời giải Bài 1]
Chọn **B**: thêm field là tương thích, client cũ vẫn đọc `fullName`. (A) là breaking: app bản cũ đọc ra `null`.

Lựa chọn đổi khi bạn **kiểm soát mọi client** và deploy cùng lúc (frontend nội bộ cùng repo, không có mobile hay đối tác). Trước khi xoá `fullName` ở v2, đo xem còn ai gọi (log theo `User-Agent` hay API key), không đoán.
::::

### Bài 2: Id bị làm tròn

Sau khi chuyển id sang Snowflake, frontend báo "không tìm thấy đơn". Log: `GET /v1/orders/1234567890123456800` trả 404; DB có đơn `1234567890123456789`; JSON danh sách trả `"id": 1234567890123456789`. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- **Chẩn đoán**: id lớn hơn 2^53; `JSON.parse` đọc thành double và làm tròn, frontend gọi lại bằng id sai.
- **15 phút**: thêm field `id_str` dạng string (thêm field là tương thích), frontend dùng nó.
- **Sửa gốc**: mọi DTO serialize id `long` thành string; ghi vào quy ước API, thêm test hợp đồng kiểm kiểu của `id`.
::::

## Tóm tắt

- API là hợp đồng với client bạn không kiểm soát; mặc định là thêm, không sửa.
- Chỉ đưa DTO ra ngoài; id lớn là string.
- Feed và API công khai dùng cursor có tie-breaker.
- Đổi tên, xoá, đổi kiểu là breaking; khai tử bằng `Deprecation` và `Sunset`.
- Lỗi theo Problem Details; ETag + `If-Match` cho optimistic locking.

Đọc thêm: [REST API nâng cao](/posts/thiet-ke-rest-api-nang-cao).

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
