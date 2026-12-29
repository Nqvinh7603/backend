---
title: "Thiết kế REST API với Spring Boot để app bản cũ không vỡ"
description: "Bạn deploy server trong vài phút, còn app bản cũ nằm trong máy khách thì không gọi về sửa được. Bài này đi qua những chỗ hay làm client vỡ: đổi field, phân trang, trả entity, id quá lớn, lỗi trả lung tung và hai người sửa cùng lúc."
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
Thêm field thì app cũ vẫn chạy, còn đổi tên, xoá hay đổi kiểu thì app cũ vỡ. Danh sách dài và API cho đối tác nên phân trang bằng cursor để không lặp dòng. Chỉ đưa DTO ra ngoài, id lớn trả dạng chuỗi, và mọi lỗi trả về cùng một định dạng.
:::

::::sheet
### Spring Boot và REST là gì
Spring Boot là Spring có thêm auto-configuration, starter và server nhúng, chạy bằng `java -jar`. REST là phong cách kiến trúc, trong đó mỗi resource có một URL và được trao đổi qua method HTTP chuẩn.

- Cấu hình mặc định nào cũng ghi đè được
- REST có sáu ràng buộc, trong đó có stateless
- Phần lớn API chỉ đạt level 2 Richardson
- Rất ít API dùng HATEOAS

### Quy ước đặt URL REST
Method HTTP đã là động từ, nên URL dùng danh từ số nhiều, kebab-case và có version. Tên field JSON viết kiểu nào cũng được, miễn nhất quán.

| Hành động | Request |
| --- | --- |
| Tạo đơn | `POST /v1/orders` |
| Sửa một phần | `PATCH /v1/users/34` |
| Hành động ngoài CRUD | `POST /v1/orders/145/cancel` |

### Phân trang bằng offset hay cursor
`LIMIT 10 OFFSET 1000` vẫn đọc rồi bỏ 1000 dòng, và lặp hoặc sót dòng khi dữ liệu đổi. **Cursor** nhớ dòng cuối của trang trước rồi lấy tiếp từ đó.

```sql
SELECT id, title, created_at FROM courses
WHERE (created_at, id) < (:lastAt, :lastId)
ORDER BY created_at DESC, id DESC
LIMIT 20;
```

### Versioning API và lỗi theo Problem Details
API công khai nên đặt version trên URL và ghi rõ thay đổi nào làm hỏng client. Mọi lỗi trả theo **Problem Details** (RFC 9457), có `trace_id`, không kèm stack trace.

| Thay đổi | Loại |
| --- | --- |
| Thêm field, thêm endpoint | Tương thích |
| Đổi tên, xoá, đổi kiểu | Breaking change, cần version mới |
| Ngừng bản cũ | Báo trước bằng `Deprecation`, `Sunset` |

### Cache-Control và ETag
`no-cache` cho lưu nhưng phải hỏi lại server trước khi dùng, còn `no-store` cấm lưu. **ETag** là mã phiên bản của response.

```mermaid
sequenceDiagram
  participant C as Client
  participant S as Server
  C->>S: GET kèm If-None-Match v7
  S-->>C: 304 Not Modified, không body
  C->>S: PUT kèm If-Match v7
  S-->>C: 412 nếu đã thành v8
```

### Tầng controller, service, repository và DTO
Request đi qua controller, service rồi repository, mỗi tầng một việc, và API chỉ trả DTO. Dự án lớn thì cân nhắc chia package theo tính năng.

```mermaid
flowchart TD
  C["Controller: nhận DTO"] --> S["Service: nghiệp vụ"]
  S --> R["Repository: entity"]
```

### Ghi nhớ
- URL dùng danh từ số nhiều, kebab-case, có `/v1`.
- Cursor không lặp dòng nhưng không nhảy thẳng tới trang 37.
- Luôn giới hạn `size` tối đa, ví dụ 100.
- `If-Match` là optimistic locking trên HTTP.
### Điểm phỏng vấn
- Vì sao không trả entity ra API? → Dễ lộ field, thêm query lazy, đổi cột thành đổi API.
- Phân trang offset có vấn đề gì? → Trang sâu chậm, dòng bị lặp hoặc sót.
- Khi nào chọn gRPC thay REST? → Khi service nội bộ gọi nhau dày, cần độ trễ thấp.
### Lỗi thường gặp
- Gửi `?sort=+price` không mã hoá, dấu `+` thành khoảng trắng.
- Trả id lớn hơn 2^53 dạng số, JavaScript làm tròn.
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

Một team đổi `price` từ số `250000` thành object `{"amount": 250000, "currency": "VND"}` cho chuẩn hơn. Web sửa cùng lúc với server nên chạy tốt. Nhưng 30% người dùng còn giữ app bản cũ. App đó chờ một con số, nhận về một object, và crash ngay ở màn giỏ hàng.

Server thì deploy lại vài phút là xong, còn app trong máy khách thì không gọi về sửa được. Vì vậy trước mỗi thay đổi, hãy nghĩ tới bản client cũ nhất còn đang chạy.

## Breaking change: thêm field thì tương thích, đổi field thì vỡ

Team đó có thể giữ nguyên `price` và thêm một field mới, chẳng hạn `priceInfo`, để chứa object. App cũ đọc field cũ, app mới đọc field mới. Thêm field hay endpoint là thay đổi tương thích, miễn là client bỏ qua field lạ, nên ghi điều đó vào tài liệu API. Đổi tên, xoá, đổi kiểu, hay giữ tên mà đổi ý nghĩa thì đều phá client cũ (breaking change).

Nếu buộc phải có breaking change thì mở `/v2` và để `/v1` chạy song song, báo trước bằng header `Deprecation` và `Sunset`, xem log hết người gọi rồi mới tắt. API công khai nên đặt version trên URL vì dễ thấy trong log. Muốn đặt ở header thì Spring Framework 7 (Boot 4) có sẵn `@GetMapping(version = "1.1")`, khai thêm `spring.mvc.apiversion.*` để nó biết đọc version ở đâu.

Test của server không bắt được loại lỗi này, vì server và test cùng đổi theo tên mới. Nó dễ xảy ra nhất khi bạn nhờ AI "dọn lại DTO cho gọn". Hãy cho CI so file OpenAPI cũ với mới bằng `oasdiff` và báo lỗi khi có breaking change.

## Phân trang bằng offset lặp dòng, cursor thì không

Cùng tuần đó, một đối tác báo trang 2 có đơn họ đã thấy ở trang 1. API phân trang bằng `LIMIT 10 OFFSET 10`. Giữa hai lần gọi có một đơn mới chen lên đầu, tất cả tụt xuống một chỗ, nên đơn cuối trang 1 rơi sang trang 2. Offset còn chậm dần khi đi sâu: muốn bỏ qua 1000 dòng, database vẫn phải đọc 1000 dòng đó.

Phân trang bằng cursor thì client gửi lại vị trí của đơn cuối cùng nó đã thấy, server lấy tiếp từ đó: `WHERE (created_at, id) < (?, ?) ORDER BY created_at DESC, id DESC`. Đơn mới chen lên đầu không ảnh hưởng gì. Phải có `id` đi kèm vì hai đơn có thể tạo cùng một thời điểm.

Đổi lại, cursor không nhảy thẳng tới trang 37 được. Bảng quản trị nhỏ thì cứ dùng offset. Feed, bảng lớn và API cho đối tác thì dùng cursor. Cách nào cũng phải đặt trần cho `size`, ví dụ 100.

## Trả DTO và ProblemDetail thay cho entity

Trả thẳng `@Entity` từ controller thì nhanh, cho tới khi bảng có thêm một cột nhạy cảm và nó tự hiện ra trong JSON. Đổi tên cột cũng thành đổi API. Jackson còn đi theo các quan hệ lazy và chạy thêm query lúc đang ghi response. Vì vậy service trả ra một DTO:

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

`id` trong DTO là chuỗi, vì JavaScript chỉ giữ chính xác số nguyên tới 2^53, id lớn hơn thế sẽ bị làm tròn. Thời điểm thì trả chuỗi RFC 3339 theo UTC, tiền thì đừng dùng `double`.

Lỗi cũng nên có một định dạng chung, và Spring có sẵn `ProblemDetail` theo RFC 9457. Client nhìn status để biết phải sửa request hay chờ rồi thử lại, nên đừng trả `200` kèm `{"error": ...}`. Kèm `trace_id` để tra log, đừng kèm stack trace.

Với dữ liệu client gửi lên, endpoint kiểu `/me/...` phải lấy user từ token, đừng tin `user_id` do client gửi.

## ETag và If-Match chống ghi đè khi hai người cùng sửa

Bạn và một đồng nghiệp cùng mở khoá học ở version 7. Người kia lưu trước, bạn lưu sau, bản của họ mất mà không ai hay.

Dòng `.eTag(...)` trong code ở trên giúp phát hiện việc ghi đè này. `GET` trả về header `ETag: "7"`. Khi lưu, client gửi kèm `If-Match: "7"`, server thấy bản hiện tại đã là 8 thì trả `412` để client tải lại. Phần so `If-Match` ở `PUT` bạn phải tự viết, và entity vẫn cần `@Version` để hai lần lưu đúng cùng lúc không lọt qua. Lượt đọc cũng được lợi: client gửi `If-None-Match: "7"`, chưa có gì đổi thì Spring trả `304` không kèm body.

## Khi nào dùng gRPC hoặc GraphQL thay REST

Service nội bộ gọi nhau dày và cần độ trễ thấp thì gRPC hợp hơn, nhưng trình duyệt không gọi trực tiếp được. GraphQL đáng cân nhắc khi web, app và đối tác cần những phần dữ liệu rất khác nhau, đổi lại bạn khó tận dụng cache HTTP. Đội nhỏ thì REST gần như luôn đủ. Đi tiếp từ đây, bài [REST API nâng cao](https://steelreed.com/posts/thiet-ke-rest-api-nang-cao/) nói về method idempotent, URL qua gateway và sắp xếp.

## Bài tập

### Bài 1: Đổi tên field trong API đang có người dùng

Product muốn đổi `fullName` thành `name` trong `GET /v1/users/{id}`. AI đưa hai cách: (A) đổi luôn trong v1 và ghi vào release note; (B) thêm `name`, giữ `fullName` và đánh dấu deprecated, gửi `Deprecation`/`Sunset`, tới v2 mới xoá. Bạn chọn cách nào, và khi nào thì bạn đổi ý?

::::deep[Lời giải Bài 1]
Chọn B. Client cũ vẫn đọc được `fullName`, còn với A thì app bản cũ đọc ra `null`.

Bạn có thể chọn A khi kiểm soát được mọi client và deploy chúng cùng lúc, chẳng hạn chỉ có một frontend nội bộ nằm chung repo. Còn trước khi xoá `fullName` ở v2, hãy đo xem ai vẫn gọi bằng log theo `User-Agent` hoặc API key.
::::

### Bài 2: Id Snowflake bị JavaScript làm tròn

Sau khi chuyển id sang Snowflake, frontend báo "không tìm thấy đơn". Log có `GET /v1/orders/1234567890123456800` trả 404. Database có đơn `1234567890123456789`, và JSON danh sách trả `"id": 1234567890123456789`. Chuyện gì xảy ra, 15 phút tới làm gì, và sửa gốc thế nào?

::::deep[Lời giải Bài 2]
Id lớn hơn 2^53. `JSON.parse` đọc nó thành số double, làm tròn thành `...6800`, rồi frontend gọi lại bằng id sai đó.

Trong 15 phút: thêm field `id_str` dạng chuỗi và cho frontend dùng nó. Đây là thêm field nên client khác không ảnh hưởng.

Sửa gốc: mọi DTO trả id `long` dưới dạng chuỗi, ghi vào quy ước API, và thêm một test kiểm kiểu của `id` trong JSON.
::::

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
