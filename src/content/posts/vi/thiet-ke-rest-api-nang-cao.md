---
title: "REST API nâng cao: method idempotent, URL qua gateway, phân trang và sắp xếp"
description: "Thiết kế REST API ở mức senior, phần 1: tư duy design-first, safe và idempotent cho đúng, quy ước URL khi route qua API gateway, phân trang offset/cursor/deferred join có số đo thật trên PostgreSQL, whitelist sort và mô hình hoá quan hệ N-N."
date: 2026-11-18
area: api-web
level: senior
kind: concept
series: backend-advanced
tags: [idempotent-method, cursor-pagination, deferred-join, api-gateway, sorting]
---

Sau [quy ước cơ bản](/posts/thiet-ke-rest-api-spring-boot), bài này lo phần API "chạy được trên production": ngữ nghĩa method, URL qua gateway, phân trang bảng hàng chục triệu dòng, sắp xếp và quan hệ. [Phần 2](/posts/rest-api-async-job-va-idempotency-key) nói export file 500 MB, request thanh toán trùng và tài liệu API; nên đọc trước [Web và HTTP](/posts/web-va-rest-api) và [Index](/posts/database-phan-3).

:::summary
- Idempotent = gọi 1 hay N lần thì **trạng thái server** như nhau, không cần response giống nhau (DELETE lần hai trả 404 vẫn đúng).
- PUT, DELETE idempotent; POST không; PATCH không đảm bảo. Retry tự động chỉ an toàn với method idempotent.
- Tên service trong URL giúp gateway route theo prefix nhưng lộ cấu trúc nội bộ: tách service là breaking change.
- OFFSET chậm O(offset) và **sót/lặp dòng** khi dữ liệu đổi. Bẫy số 1: job đồng bộ lặp theo số trang sẽ mất dữ liệu.
- Cursor: khoá sort duy nhất (thêm `id`), index khớp `ORDER BY`, cursor mờ; đổi lại không nhảy trang được.
- Deferred join giảm ~10 lần số trang đọc nhưng vẫn O(offset); trên PostgreSQL cần VACUUM mới nhanh.
- Sort phải qua whitelist: chống SQL injection và chặn full scan.

**Hình dung:** OFFSET là "đếm 100.000 trang sách rồi đọc tiếp", cursor là "mở đúng chỗ kẹp bookmark".
:::

**Sơ đồ tóm tắt:**

```mermaid
mindmap
  root((REST API nâng cao))
    Idempotent
      PUT, DELETE idempotent
      POST không, PATCH không đảm bảo
      Retry chỉ với idempotent
    URL
      Tên service chỉ cho nội bộ
    Phân trang
      OFFSET chậm và sót dòng
      Cursor: lấy sau dòng cuối
      Deferred join vẫn theo offset
    Sort qua whitelist
```

::::sheet
### Safe và idempotent
**Safe** = không đổi trạng thái server; **idempotent** = gửi 1 hay N lần thì trạng thái server như nhau. Cả hai nói về server, không nói về response.

| Method | Safe | Idempotent |
| --- | --- | --- |
| GET, HEAD | Có | Có |
| PUT, DELETE | Không | Có |
| POST, PATCH | Không | POST không, PATCH không đảm bảo |

### Vì sao idempotent quan trọng
Client, proxy, thư viện HTTP và service mesh **tự retry** khi timeout. Retry một POST chuyển tiền mà không có idempotency key là tạo giao dịch thứ hai.

- DELETE lần hai trả 404 vẫn idempotent
- JSON Merge Patch idempotent, "tăng thêm 10" thì không
- POST làm idempotent được bằng Idempotency-Key
- Retry tự động chỉ với method idempotent

### URL qua API gateway
URL là danh từ số nhiều, có version, kebab-case. **Tên service** ở đầu path giúp gateway route theo prefix nhưng lộ cấu trúc nội bộ.

| Cách | Hợp với |
| --- | --- |
| `/order-service/v1/orders` | API nội bộ |
| `/v1/orders`, gateway ánh xạ | API công khai, mobile, đối tác |

### Hai vấn đề của OFFSET
`OFFSET 100000` đọc rồi vứt 100.000 dòng, chậm **O(offset)**. Dòng bị xoá giữa hai lần gọi làm dữ liệu trượt qua ranh giới trang: **sót dòng**.

```sql
... ORDER BY id LIMIT 5 OFFSET 0;  -- 1,2,3,4,5
DELETE FROM users WHERE id IN (2, 3);
... ORDER BY id LIMIT 5 OFFSET 5;  -- 8..12, mất 6, 7
... WHERE id > 5 ORDER BY id LIMIT 5; -- 6..10
```

### Cursor và deferred join
**Cursor** lọc các dòng sau dòng cuối trang trước, trang sâu cỡ nào cũng nhanh. Buộc phải "nhảy tới trang 37" thì dùng **deferred join**: rẻ hơn khoảng 10 lần nhưng vẫn O(offset).

```mermaid
flowchart TD
  A{"Cần nhảy tới trang N?"} -->|"Không"| B["Cursor: WHERE (created_at, id) < cuối"]
  B --> C["Khoá sort duy nhất, index khớp, cursor mờ"]
  A -->|"Có"| D["Deferred join: lấy id trên index"]
  D --> E["PostgreSQL cần VACUUM mới nhanh"]
```

### Sort và lọc an toàn
Chỉ cho sort theo field trong **whitelist**, ánh xạ tên field API sang tên cột thật, luôn thêm `id` làm tie-breaker.

- Chống SQL injection qua tên cột
- Chặn sort theo cột không index, gây full scan
- Server luôn áp lại lọc và phân quyền, không tin cursor

### Ghi nhớ
- Ghi rõ `page` bắt đầu từ 0 hay 1.
- Lấy `limit + 1` dòng để biết `has_next`, khỏi `COUNT(*)`.
- Base64 không phải mã hoá: client sửa được cursor.
- Chạy OpenAPI diff trong CI để chặn breaking change.
### Điểm phỏng vấn
- Method idempotent nhưng không safe? → PUT, DELETE.
- Cursor đúng cần gì? → Khoá sort duy nhất, index khớp, cursor mờ.
- Tên service trong URL công khai? → Không, tách service thành breaking change.
### Lỗi thường gặp
- Job đồng bộ lặp theo số trang OFFSET, mất dữ liệu khi có xoá.
- Ép DELETE lần hai trả 204 "cho idempotent".
- Sort theo `updated_at`: dòng nhảy qua lại giữa các trang.
::::

## 1. Tư duy: thiết kế trước, code sau

**Ý chính:** API công khai khó đổi nhất vì bạn không kiểm soát client, nên thiết kế trước rẻ hơn sửa sau.

| Nguyên tắc review | Câu hỏi |
| --- | --- |
| **Scalable** | Dữ liệu tăng 100 lần còn đúng không? |
| **Consistency** | Mọi service chung quy ước field, phân trang, mã lỗi? |
| **Inspect every single aspect** | Đã xét lỗi, quyền, idempotency, timeout, rate limit chưa? |
| **No one fits all** | Trade-off này hợp bối cảnh không? |

:::tradeoff[Design-first hay code-first cho OpenAPI]{level=mid}
Design-first (spec OpenAPI trước, review, sinh stub) cho API công khai hoặc nhiều team; code-first (sinh spec bằng springdoc-openapi) được cho API nội bộ một team. Cách nào cũng chạy **OpenAPI diff** trong CI.
:::

::::deep[Lợi ích của thiết kế trước]
- Design-first: viết spec OpenAPI (YAML), review, rồi sinh stub server/client hoặc kiểm tra code khớp spec. Ưu: contract review sớm, frontend mock ngay, breaking change hiện rõ trong diff. Nhược: thêm artifact phải giữ đồng bộ, cần công cụ (openapi-generator, kiểm tra spec trong CI).
- Code-first: viết controller, sinh spec. Ưu: nhanh, spec luôn khớp code. Nhược: contract chỉ thấy khi code xong, dễ rò chi tiết nội bộ (tên class, field). OpenAPI diff để chặn breaking change.
- Scalable: OFFSET, export đồng bộ, response không giới hạn hay gãy ở đây. Consistency gồm cả format. Inspect every single aspect gồm lỗi, phân trang, sắp xếp, xác thực, phân quyền, idempotency, timeout, rate limit, kích thước payload. No one fits all: chỉ có trade-off hợp bối cảnh.
- ("Soft" trong software nghĩa là *dễ thay đổi*.)
- Nghĩ ở mức cao: bao phủ từ đầu lỗi, phân trang, retry, quyền.
- Ít công sửa: đổi một dòng thiết kế rẻ hơn đổi API mà mobile app đã phát hành đang dùng.
- Làm song song: frontend, mobile, đối tác code theo hợp đồng (contract), dựng mock server từ spec.
::::

## 2. Safe và idempotent: định nghĩa cho đúng

**Ý chính:** safe = không đổi trạng thái server; idempotent = 1 hay N lần thì trạng thái cuối như nhau. Cả hai nói về server, không về response.

| Method | Safe | Idempotent | Dùng cho |
| --- | --- | --- | --- |
| GET, HEAD, OPTIONS, TRACE | Có | Có | Đọc |
| PUT | Không | Có | Thay thế toàn bộ resource |
| DELETE | Không | Có | Xoá, vô hiệu hoá |
| POST | Không | Không | Tạo mới, hành động |
| PATCH | Không | Không đảm bảo | Sửa một phần |

:::pitfall[Idempotent nói về trạng thái server, không phải response giống nhau]{level=mid}
RFC 9110 nói về *tác động lên server*: `DELETE /users/34` lần đầu `204`, lần hai `404`, user 34 vẫn không còn, nên vẫn idempotent. Đừng ép DELETE lần hai trả `204`.
:::

- **PATCH**: JSON Merge Patch `{"age": 34}` idempotent, "tăng `balance` thêm 10" thì không.
- **POST** làm cho idempotent được bằng Idempotency-Key ([phần 2](/posts/rest-api-async-job-va-idempotency-key)); proxy, service mesh tự retry, retry POST chuyển tiền không key là giao dịch thứ hai.

::::deep[Thêm về safe và idempotent]
- Ghi log hay tăng counter thống kê không tính là "đổi trạng thái".
- Hay gặp định nghĩa idempotent là "response giống nhau", không chính xác. `GET /time` trả khác nhau mỗi lần mà vẫn safe và idempotent.
- PATCH không bị cấm idempotent, chỉ không được đảm bảo. Client tự retry khi timeout.
- POST idempotent qua key là server tự đảm bảo, HTTP không. Thư viện HTTP cũng tự retry.
::::

## 3. Quy ước URL và routing qua API gateway

**Ý chính:** danh từ số nhiều, có version, quy ước chung toàn công ty; tên service ở đầu path chỉ nên cho API nội bộ.

| Quy ước | Ví dụ |
| --- | --- |
| Danh từ, không động từ | `/orders`, không `/createOrder`; `POST /orders/145/cancellation` |
| Số nhiều, lồng tối đa hai cấp | `/users/34`, `/posts/{post_id}/comments` |
| Version trong path | `/v1/...` |
| **kebab-case** cho URL, **snake_case** (hoặc camelCase) cho JSON | `/order-items`, `total_amount` |

::::deep[Bài tập nhỏ: URL qua API gateway]
API Gateway đứng trước User Service (team A) và Order Service (team B). Segment đầu của path là tên service để gateway route theo prefix (tiền tố):

| Yêu cầu | Method + URL |
| --- | --- |
| Tạo order | `POST /order-service/v1/orders` |
| Xem chi tiết order 145 | `GET /order-service/v1/orders/145` |
| Chỉ sửa tuổi của user 34 | `PATCH /user-service/v1/users/34` body `{"age": 35}` |
| Vô hiệu hoá user 34 | `DELETE /user-service/v1/users/34` (dù bên dưới là soft delete) |
::::

:::tradeoff[Đặt tên service trong URL công khai hay để gateway ánh xạ]{level=senior}
`/order-service/v1/orders` chỉ cần một quy tắc prefix nhưng lộ cấu trúc nội bộ: tách `payment` khỏi `order-service` là breaking change. `/v1/orders` → order-service giữ URL ổn định, đổi lại phải duy trì bảng route. API nội bộ giữ tên service; API công khai ánh xạ ở gateway hoặc BFF (backend riêng cho từng loại client).
:::

::::deep[Ghi chú URL và gateway]
- Hành động ngoài CRUD thành sub-resource. Quan trọng là thống nhất cách đặt tên field; bài này dùng snake_case. Lồng URL để thể hiện quan hệ.
- Tên service trong path: mỗi team tự quản namespace. Gateway ánh xạ theo resource: URL ổn định theo nghiệp vụ, nhưng hai team có thể tranh một prefix; đổi kiến trúc bên trong không ảnh hưởng client. API công khai là cho mobile/đối tác.
- [Reverse proxy với Nginx](/posts/reverse-proxy-nginx-routing) dựng bài tập trên bằng Docker Compose (Nginx bỏ tên service, chuyển `/v1/...` vào trong), kèm lỗi `proxy_pass` có/không có URI và header `X-Forwarded-*`.
::::

## 4. Phân trang ở quy mô lớn

**Ý chính:** API công khai dùng cursor; chỉ khi buộc "nhảy tới trang N" mới dùng OFFSET, kèm deferred join.

### 4.1. Hai kiểu tham số

`page` + `size` (`GET /users?page=0&size=20`, trang quản trị) và `offset` + `limit` (`GET /events?offset=40&limit=20`, infinite scroll, log) đều là offset pagination dưới SQL.

Bug hay gặp: không **ghi rõ `page` bắt đầu từ 0 hay 1** (Spring Data mặc định 0, nhiều frontend mặc định 1). Giới hạn `size` tối đa (ví dụ 100) và trả `400`.

### 4.2. Hai vấn đề của `OFFSET`

**Hiệu năng**: `OFFSET 100000 LIMIT 10` đọc rồi vứt 100.000 dòng; `SELECT COUNT(*)` phải đếm mọi dòng khớp.

**Resource skipping**: thử trên PostgreSQL 16, bảng `users` id 1..200000, trang 5 dòng:

```sql
SELECT id FROM users ORDER BY id LIMIT 5 OFFSET 0;   -- trang 1: 1,2,3,4,5
DELETE FROM users WHERE id IN (2, 3);                 -- ai đó xoá 2 dòng của trang 1
SELECT id FROM users ORDER BY id LIMIT 5 OFFSET 5;   -- trang 2: 8,9,10,11,12  (mất 6 và 7!)
SELECT id FROM users WHERE id > 5 ORDER BY id LIMIT 5; -- keyset: 6,7,8,9,10
```

Dòng 6, 7 trượt lên trang 1 đã đọc; insert ở đầu thì ngược lại, dòng bị **lặp**. Với job đồng bộ lặp theo trang là **mất dữ liệu**.

::::deep[Chi tiết hai kiểu tham số và OFFSET]
- Trong Spring Boot, `spring.data.web.pageable.one-indexed-parameters=true` cho `?page=1` là trang đầu, còn `max-page-size` thì âm thầm cắt `size` về mức tối đa, không trả 400 ([bài DTO, response và validation](/posts/dto-response-va-validation-rest-spring)). Lệch 0/1 là trang đầu biến mất; đừng âm thầm cắt `size`.
- OFFSET tốn O(offset). PostgreSQL lẫn InnoDB không lưu sẵn số dòng vì MVCC (DB giữ nhiều phiên bản mỗi dòng, mỗi transaction thấy số dòng khác nhau).
- Ví dụ `/users`. Resource skipping là bỏ sót bản ghi khi dòng bị xoá/thêm giữa hai lần gọi. Với feed chỉ là khó chịu.
::::

### 4.3. Cursor (keyset) pagination

Lọc "các dòng **sau** dòng cuối trang trước": trang sâu cỡ nào cũng nhanh như trang đầu.

```sql
-- index: (created_at DESC, id DESC)
SELECT id, name, created_at
FROM users
WHERE (created_at, id) < (:last_created_at, :last_id)   -- MySQL: viết dạng OR khai triển
ORDER BY created_at DESC, id DESC
LIMIT 20;
```

| Điều kiện | Vì sao |
| --- | --- |
| Khoá sort duy nhất, ổn định | Thêm `id` tie-breaker; tránh cột hay sửa như `updated_at` |
| Index khớp đúng `ORDER BY` | Đọc đúng 10 dòng, 0,02 ms |
| Cursor mờ (opaque) | Trả `next_cursor`, không `last_id`: đổi khoá sort không breaking |

Response: `{"data": [...], "meta": {"next_cursor": "MTc5MzUyNzIwMDAwMDo5ODE", "has_next": true}}`, lấy `limit + 1` dòng để biết `has_next`. Không tin cursor: luôn áp lại lọc và phân quyền.

::::deep[Code Java encode/decode cursor và bẫy base64]
```java
record Cursor(Instant createdAt, long id) {
    String encode() {
        String raw = createdAt.toEpochMilli() + ":" + id;
        return Base64.getUrlEncoder().withoutPadding()
                .encodeToString(raw.getBytes(StandardCharsets.UTF_8));
    }

    static Cursor decode(String token) {
        try {
            String raw = new String(Base64.getUrlDecoder().decode(token), StandardCharsets.UTF_8);
            String[] parts = raw.split(":", 2);
            return new Cursor(Instant.ofEpochMilli(Long.parseLong(parts[0])), Long.parseLong(parts[1]));
        } catch (RuntimeException e) {
            throw new IllegalArgumentException("invalid cursor"); // map thành 400, đừng để thành 500
        }
    }
}
```

:::pitfall[Base64 không phải mã hoá: client sửa được cursor]{level=senior}
Cursor base64 chỉ "mờ" về mặt hợp đồng; ai cũng decode và sửa được. Chỉ chứa vị trí (`created_at`, `id`) thì không sao, vì server vẫn áp lại mọi điều kiện lọc và phân quyền ở mỗi request. Nguy hiểm khi nhét bộ lọc hoặc `tenant_id` vào cursor rồi tin nó: sửa cursor là đọc được dữ liệu tenant khác. Cách chữa: không đưa điều kiện phân quyền vào cursor, hoặc ký bằng HMAC và từ chối cursor bị sửa; cho cursor hết hạn khi đổi định dạng.
:::
- `created_at` có thể trùng nên cần `id`. Plan trên bảng thử: `Index Cond: ROW(created_at, id) < ROW(...)`, dù con trỏ sâu cỡ nào. Server đổi được khoá sort mà không breaking.
- Tie-breaker là cột phụ phá thế hoà; cột hay bị sửa làm dòng nhảy qua lại giữa các trang. Cursor mờ để client không phụ thuộc cấu trúc bên trong. Lấy `limit + 1` thì không cần `COUNT(*)`.
- [Thiết kế news feed kiểu Threads](/posts/thiet-ke-news-feed-threads) dùng đúng cursor này (id bài cuối đã xem), vì bài mới chèn lên đầu làm OFFSET trả lặp bài.
- Cursor base64 ai cũng decode và sửa được.
::::

### 4.4. Deferred join khi buộc phải dùng OFFSET

Phân trang trên index nhỏ chỉ lấy `id`, rồi join lấy cột đầy đủ cho đúng 10 dòng: rẻ hơn ~10 lần nhưng **vẫn O(offset)**. Dùng khi trang quản trị cần "nhảy tới trang 37".

```sql
-- PostgreSQL và MySQL đều chạy
SELECT u.*
FROM (
    SELECT id FROM users
    ORDER BY created_at DESC, id DESC
    LIMIT 10 OFFSET 150000
) AS page
JOIN users u USING (id)
ORDER BY u.created_at DESC, u.id DESC;   -- join không giữ thứ tự, phải ORDER BY lại
```

::::deep[Số đo deferred join trên PostgreSQL 16 và bẫy visibility map]
Lỗi hay gặp là SQL trộn `USING id` với `JOIN ... ON` nên không chạy; bản trên chạy được cả PostgreSQL và MySQL. Nó rẻ hơn chỉ vì đi trên index thay vì dòng đầy đủ; trên PostgreSQL, bảng chưa VACUUM thì có thể còn chậm hơn.

Bảng 200.000 dòng, mỗi dòng có cột `bio` 500 byte, index `(created_at DESC, id DESC)`, sau `VACUUM`:

| Câu | Plan chính | Buffer đọc |
| --- | --- | --- |
| `SELECT * ... LIMIT 10 OFFSET 150000` | Index Scan, lấy 150.010 dòng đầy đủ từ heap | ~11.900 trang |
| Deferred join | Index Only Scan (Heap Fetches: 0) + 10 lần tra PK | ~1.200 trang |

:::pitfall[Deferred join trên PostgreSQL chỉ nhanh khi visibility map đã được VACUUM]{level=senior}
Deferred join dựa vào **index-only scan** (trả lời chỉ bằng index, không đọc bảng). Index của PostgreSQL không chứa thông tin visibility, nên chỉ bỏ qua được heap với các trang mà visibility map đánh dấu "all-visible". Chạy ngay sau khi nạp dữ liệu (chưa VACUUM): plan báo `Heap Fetches: 150010`, deferred join còn **chậm hơn** OFFSET thường (12 ms so với 5 ms). Sau `VACUUM ANALYZE`: `Heap Fetches: 0`, số trang đọc giảm khoảng 10 lần.

Trên bảng update liên tục, đừng giả định mẹo này luôn có lợi: đo bằng `EXPLAIN (ANALYZE, BUFFERS)`. MySQL InnoDB không gặp vấn đề này vì secondary index luôn chứa primary key và đọc trực tiếp được.
:::
::::

Tổng số trang tốn một `COUNT(*)` mỗi request; mặc định cho API công khai là `has_next` + cursor.

::::deep[Các cách trả tổng số trang]
:::tradeoff[Có trả tổng số trang (total count) hay không]{level=mid}
- **`total` chính xác**: UI vẽ được "trang 1/523". Giá: thêm `COUNT(*)` quét mọi dòng khớp mỗi request, có khi chậm hơn cả câu lấy dữ liệu.
- **Chỉ `has_next`** (lấy `limit + 1` dòng): rẻ, đủ cho infinite scroll và nút "Trang sau".
- **Số ước lượng**: `reltuples` trong `pg_class` của PostgreSQL hoặc row estimate của `EXPLAIN`; hiển thị "khoảng 52.000 kết quả".
- **Đếm có giới hạn**: `SELECT count(*) FROM (SELECT 1 FROM ... LIMIT 10001) t`, hiển thị "10.000+".
Mặc định cho API công khai: `has_next` + cursor; trang quản trị cần số trang thì đếm có giới hạn hoặc cache số đếm.
:::
::::

## 5. Sắp xếp và lọc

**Ý chính:** chỉ sort theo field trong **whitelist**, ánh xạ tên field API sang cột thật, luôn thêm `id` tie-breaker.

Cú pháp `GET /products?sort=price:asc,name:desc` hoặc `sort=+price,-name`. Whitelist vì tên cột trong `ORDER BY` không bind parameter được (ghép chuỗi là injection), và mỗi field sort phải có index.

::::deep[Code Java: dựng ORDER BY từ whitelist]
```java
static final Map<String, String> SORTABLE = Map.of(
        "price", "p.price", "name", "p.name", "created_at", "p.created_at");

static String orderBy(String sort) {
    if (sort == null || sort.isBlank()) return "p.created_at DESC, p.id DESC";
    String[] items = sort.split(",");
    if (items.length > 3) throw new IllegalArgumentException("too many sort fields");
    StringJoiner sql = new StringJoiner(", ");
    for (String item : items) {
        String[] kv = item.trim().split(":");
        String column = SORTABLE.get(kv[0]);   // tên field API -> tên cột thật
        if (column == null) throw new IllegalArgumentException("unsupported sort field: " + kv[0]);
        String dir = kv.length > 1 ? kv[1].toLowerCase(Locale.ROOT) : "asc";
        if (!dir.equals("asc") && !dir.equals("desc")) throw new IllegalArgumentException("bad direction: " + dir);
        sql.add(column + " " + dir.toUpperCase(Locale.ROOT));
    }
    return sql.add("p.id ASC").toString();   // tie-breaker: thứ tự luôn xác định
}
// orderBy("price:desc,name") -> "p.price DESC, p.name ASC, p.id ASC"
```
::::

:::pitfall[Sort theo field tuỳ ý là lỗ hổng injection và full scan]{level=mid}
Đưa thẳng `sort` vào `ORDER BY`, kể cả qua `Sort.by(param)` của Spring Data, là mở cửa cho injection và full scan. Ánh xạ qua whitelist, giới hạn số field (ví dụ 3), thêm tie-breaker `id`.
:::

## 6. Mô hình hoá quan hệ

**Ý chính:** quan hệ thể hiện bằng URL lồng nhau; thêm một phần tử dùng `PUT` (idempotent), thêm nhiều dùng bulk endpoint có giới hạn lô.

| Việc | Endpoint |
| --- | --- |
| 1-N, N-N | `GET /articles/123/comments`, `GET /classes/{class_id}/students` |
| Thêm, gỡ **một** | `PUT` / `DELETE /classes/{id}/students/{student_id}` |
| Thêm **nhiều** | `POST /classes/{id}/students` body `{"student_ids": ["s1", "s2", "s3"]}` |

:::tradeoff[Bulk endpoint: all-or-nothing hay kết quả từng phần tử]{level=senior}
Thêm 3 học viên mà s2 không tồn tại:

| | All-or-nothing | Partial success |
| --- | --- | --- |
| Cách | Một transaction, lỗi là rollback cả | `207 Multi-Status` hoặc `200` với `{"student_id": "s2", "status": "NOT_FOUND"}` |
| Hợp | Lô nhỏ, client retry cả lô | Lô lớn; retry phải idempotent (`ON CONFLICT DO NOTHING`) |

Dù chọn gì, **giới hạn kích thước lô** (ví dụ 100) và ghi rõ hành vi trong tài liệu.
:::

::::deep[Vì sao PUT cho một phần tử]
- Hay gặp `POST /classes/{id}/students/{student_id}`. Mình thích `PUT`: URL đã đủ xác định quan hệ, gọi lại bao nhiêu lần vẫn vậy (đúng ngữ nghĩa idempotent).
- 1-N ví dụ bài viết và comment; N-N ví dụ lớp và học viên. Gỡ ra bằng `DELETE`, gọi lại vẫn vậy.
- All-or-nothing dễ hiểu; không hợp lô lớn hoặc khi lỗi từng phần là bình thường. Partial success dùng upsert/`ON CONFLICT DO NOTHING`.
- Partial success linh hoạt nhưng client phải xử lý từng kết quả; thêm lại s1 không được lỗi.
::::

## Bài tập

### Bài 1: Thiết kế URL cho hệ thống lớp học

Đề: service `course-service` quản lý lớp và học viên. Viết method + URL cho: liệt kê học viên lớp 7, thêm s9 vào lớp 7, thêm nhiều học viên một lần, gỡ s9 khỏi lớp, đổi tên lớp.

::::deep[Lời giải Bài 1]
```text
GET    /course-service/v1/classes/7/students?limit=20&cursor=...
PUT    /course-service/v1/classes/7/students/s9          # idempotent, 204 dù đã có hay chưa
POST   /course-service/v1/classes/7/students             # {"student_ids": ["s1","s2"]}, tối đa 100
DELETE /course-service/v1/classes/7/students/s9          # 204, gọi lại vẫn 204 hoặc 404, đều được
PATCH  /course-service/v1/classes/7                      # {"name": "Java nâng cao K12"}
```

Senior sẽ hỏi thêm: thêm học viên vào lớp đã đủ chỗ trả gì (`409` hoặc `422` với `type` rõ ràng), và bulk add là all-or-nothing hay từng phần.
::::

### Bài 2: Chuyển API danh sách giao dịch sang cursor

Đề: `GET /v1/transactions?page=&size=` chậm ở trang sâu và job đối soát bị sót giao dịch. Thiết kế lại.

::::deep[Lời giải Bài 2]
- `GET /v1/transactions?limit=50&cursor=<opaque>`; sắp `ORDER BY created_at DESC, id DESC`.
- Index `(account_id, created_at DESC, id DESC)` vì luôn lọc theo tài khoản.
- Cursor = base64 của `created_at|id`; trả `next_cursor` và `has_next` (lấy 51 dòng).
- Job đối soát lặp theo khoá tăng dần (`id > :last_id`), không theo số trang.
- Giữ API cũ một thời gian, đánh dấu header `Deprecation`.
::::

## Ghi nhớ

- [ ] DELETE lần hai trả 404 vẫn idempotent; PATCH khi nào idempotent.
- [ ] Hai vấn đề của OFFSET, vì sao job đồng bộ theo số trang mất dữ liệu.
- [ ] Ba điều kiện của cursor pagination; không tin dữ liệu trong cursor.
- [ ] Khi nào dùng deferred join, vì sao trên PostgreSQL nó có thể chậm hơn.
- [ ] Khi nào giữ tên service trong URL, khi nào gateway ánh xạ theo resource.
- [ ] Sort chỉ qua whitelist, luôn có tie-breaker `id`.

Đọc thêm cho thời AI: [Gọi tool và agent trong backend](/posts/goi-tool-va-agent-trong-backend), thiết kế tool cho LLM như một API công khai.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| keyset pagination | /ˈkiː.set ˌpædʒ.əˈneɪ.ʃən/ | phân trang theo khoá | "Keyset pagination keeps deep pages as fast as the first one." |
| tie-breaker | /ˈtaɪ ˌbreɪ.kər/ | cột phụ để phá thế hoà khi sắp xếp | "We add the id as a tie-breaker so the order is deterministic." |
| opaque cursor | /oʊˈpeɪk ˈkɜːr.sər/ | con trỏ mờ, client không hiểu nội dung | "The cursor is opaque, so we can change the sort key later." |
| resource skipping | /ˈriː.sɔːrs ˈskɪp.ɪŋ/ | sót bản ghi khi phân trang | "Deletes between page loads caused resource skipping in the sync job." |
| deferred join | /dɪˈfɜːrd dʒɔɪn/ | join trì hoãn | "A deferred join pages over the index first and fetches full rows later." |
| design-first | /dɪˈzaɪn fɜːrst/ | thiết kế hợp đồng trước khi code | "We work design-first, so the OpenAPI spec is reviewed before any code is written." |
| API gateway | /ˌeɪ.piːˈaɪ ˈɡeɪt.weɪ/ | cổng API đứng trước các service | "The API gateway routes requests by path prefix." |
| bulk endpoint | /bʌlk ˈend.pɔɪnt/ | endpoint xử lý nhiều phần tử | "The bulk endpoint returns a result per item instead of failing the whole batch." |
