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

> Cụm bài **REST API nâng cao**: **1. Method idempotent, URL và phân trang** · [2. Async job, Idempotency-Key và tài liệu API](/posts/rest-api-async-job-va-idempotency-key)

Bài [Thiết kế REST API và Spring Boot](/posts/thiet-ke-rest-api-spring-boot) đã nói quy ước cơ bản: URL, versioning, format lỗi, cache HTTP. Cụm bài này đi tiếp vào những chỗ mà API "chạy được" và API "chạy được trên production" khác nhau. Phần 1 lo phần nền của mọi API: tư duy thiết kế, ngữ nghĩa method, URL khi có API gateway, phân trang khi bảng có hàng trăm nghìn tới hàng chục triệu dòng, sắp xếp và quan hệ. [Phần 2](/posts/rest-api-async-job-va-idempotency-key) đi vào hai case study: export file 500 MB và request thanh toán bị trùng, rồi tới cách viết tài liệu API.

Nên đọc trước: [Web và HTTP](/posts/web-va-rest-api) (ngữ nghĩa method, status code) và [Index và hiệu năng truy vấn](/posts/database-phan-3) (vì sao OFFSET chậm).

## 1. Tư duy: thiết kế trước, code sau

Thiết kế API trước khi code có ba lợi ích thực tế:

- **Nghĩ ở mức cao** xem hệ thống chạy thế nào, nên bao phủ được phần lớn tình huống ngay từ đầu (lỗi, phân trang, retry, quyền).
- **Tốn ít công sửa hơn**: đổi một dòng trong bản thiết kế rẻ hơn rất nhiều so với đổi một API đã có mobile app phát hành dùng.
- **Phối hợp song song**: frontend, mobile, team đối tác làm việc dựa trên hợp đồng (contract) trong khi backend còn đang code; có thể dựng mock server từ spec.

"Soft" trong software nghĩa là *dễ thay đổi*. Thiết kế tốt là thứ giữ cho phần mềm còn dễ thay đổi; API công khai là phần khó thay đổi nhất vì bạn không kiểm soát client.

Bốn nguyên tắc nên mang theo khi review bất kỳ API nào:

1. **Scalable**: thiết kế còn đúng khi dữ liệu tăng 100 lần không? (OFFSET, export đồng bộ, response không giới hạn kích thước thường gãy ở đây.)
2. **Consistency**: mọi service dùng chung quy ước (tên field, phân trang, format lỗi, mã lỗi). Một API "lạ" làm mọi client phải viết code đặc biệt.
3. **Inspect every single aspect**: xem xét từng khía cạnh: lỗi, phân trang, sắp xếp, xác thực, phân quyền, idempotency, timeout, rate limit, kích thước payload.
4. **No one fits all**: không có thiết kế đúng cho mọi trường hợp, chỉ có trade-off phù hợp với bối cảnh.

:::tradeoff[Design-first hay code-first cho OpenAPI]{level=mid}
- **Design-first**: viết spec OpenAPI (YAML) trước, review, rồi sinh stub server/client hoặc kiểm tra code khớp spec. Ưu: contract được review sớm, frontend dựng mock ngay, thay đổi breaking hiện rõ trong diff của spec. Nhược: thêm một artifact phải giữ đồng bộ với code; cần công cụ (openapi-generator, kiểm tra spec trong CI).
- **Code-first**: viết controller, sinh spec bằng springdoc-openapi. Ưu: nhanh, spec luôn khớp code. Nhược: contract chỉ được nhìn thấy sau khi đã code, dễ để chi tiết implementation (tên class, field nội bộ) rò ra API.
- Chọn design-first cho API công khai hoặc API nhiều team dùng; code-first chấp nhận được cho API nội bộ một team. Dù cách nào, chạy **OpenAPI diff** trong CI để chặn breaking change vô tình.
:::

## 2. Safe và idempotent: định nghĩa cho đúng

| Method | Safe | Idempotent | Dùng cho |
| --- | --- | --- | --- |
| GET, HEAD, OPTIONS, TRACE | Có | Có | Đọc |
| PUT | Không | Có | Thay thế toàn bộ resource |
| DELETE | Không | Có | Xoá, vô hiệu hoá |
| POST | Không | Không | Tạo mới, hành động |
| PATCH | Không | Không đảm bảo | Sửa một phần |

- **Safe**: request không làm thay đổi trạng thái server (về mặt ngữ nghĩa; ghi log hay tăng counter thống kê không tính).
- **Idempotent**: gửi một lần hay N lần thì **trạng thái server** sau cùng như nhau.

:::pitfall[Idempotent nói về trạng thái server, không phải response giống nhau]{level=mid}
Slide định nghĩa idempotent là "response giống nhau", định nghĩa đó không chính xác. RFC 9110 nói về *tác động lên server*. `DELETE /users/34` lần đầu trả `204`, lần hai trả `404`, response khác nhau nhưng trạng thái như nhau (user 34 không còn), nên DELETE vẫn idempotent. Ngược lại, `GET /time` trả response khác nhau mỗi lần nhưng vẫn safe và idempotent. Hiểu sai chỗ này dẫn tới thiết kế sai: không cần ép lần DELETE thứ hai trả `204` chỉ để "cho idempotent".
:::

Hai sắc thái hay bị hỏi:

- **PATCH không bị cấm idempotent**, chỉ không được đảm bảo. JSON Merge Patch `{"age": 34}` gửi bao nhiêu lần cũng ra `age = 34`, nên idempotent. Một JSON Patch kiểu "tăng `balance` thêm 10" thì không.
- **POST có thể được *làm cho* idempotent** bằng Idempotency-Key (xem [phần 2](/posts/rest-api-async-job-va-idempotency-key)). HTTP không đảm bảo, server tự đảm bảo.

Vì sao quan trọng: client, proxy, thư viện HTTP và service mesh tự động retry khi timeout. Retry an toàn với method idempotent; với POST chuyển tiền, retry mù là tạo giao dịch thứ hai.

## 3. Quy ước URL và routing qua API gateway

Quy ước nên thống nhất toàn công ty:

- Danh từ, không dùng động từ: `/orders`, không phải `/createOrder`. Hành động không khớp CRUD thì mô hình hoá thành sub-resource: `POST /orders/145/cancellation`.
- Danh từ số nhiều cho collection: `/users`, `/users/34`.
- Lồng URL để thể hiện quan hệ, nhưng không quá hai cấp: `/posts/{post_id}/comments`.
- Version trong path: `/v1/...`.
- **kebab-case cho URL** (`/order-items`), **snake_case cho field JSON** (`total_amount`), hoặc camelCase, miễn là thống nhất. Quy ước của khoá học là snake_case.

**Bài tập nhỏ từ khoá học**: hệ thống có API Gateway đứng trước User Service (team A) và Order Service (team B). Segment đầu tiên của path là tên service để gateway route theo prefix. Viết method và URL:

| Yêu cầu | Method + URL |
| --- | --- |
| Tạo order | `POST /order-service/v1/orders` |
| Xem chi tiết order 145 | `GET /order-service/v1/orders/145` |
| Chỉ sửa tuổi của user 34 | `PATCH /user-service/v1/users/34` body `{"age": 35}` |
| Vô hiệu hoá user 34 | `DELETE /user-service/v1/users/34` (dù bên dưới là soft delete) |

:::tradeoff[Đặt tên service trong URL công khai hay để gateway ánh xạ]{level=senior}
- **Tên service trong path** (`/order-service/v1/orders`): gateway route bằng một quy tắc prefix duy nhất, mỗi team tự quản namespace của mình, thêm service mới không cần sửa cấu hình gateway nhiều. Nhược: lộ cấu trúc nội bộ ra client; khi tách hoặc gộp service (ví dụ tách `payment` ra khỏi `order-service`), URL công khai phải đổi, tức là breaking change.
- **Gateway ánh xạ theo resource** (`/v1/orders` → order-service): URL ổn định theo nghiệp vụ, đổi kiến trúc bên trong không ảnh hưởng client. Nhược: bảng route ở gateway phải được duy trì, hai team có thể tranh nhau một prefix.
- Thực tế hay dùng: API nội bộ (service gọi service) giữ tên service cho đơn giản; API công khai cho mobile/đối tác thì ánh xạ theo resource ở gateway hoặc BFF.
:::

Muốn thấy routing theo prefix chạy thật, bài [Reverse proxy với Nginx](/posts/reverse-proxy-nginx-routing) dựng đúng bài tập này bằng Docker Compose: Nginx nhận `/user-service/v1/users/34` và `/order-service/v1/orders/145`, bỏ phần tên service rồi chuyển `/v1/...` cho service bên trong. Bài đó cũng giải thích chỗ hay sai nhất (`proxy_pass` có hay không có phần URI) và các header `X-Forwarded-*` để service biết URL gốc mà client đã gọi.

## 4. Phân trang ở quy mô lớn

### 4.1. Hai kiểu tham số

- `page` + `size`: `GET /users?page=0&size=20`. Hợp với trang quản trị có số trang.
- `offset` + `limit`: `GET /events?offset=40&limit=20`. Hay gặp với infinite scroll, log, sự kiện.

Hai kiểu này **cùng là offset pagination** dưới SQL. Một chi tiết nhỏ mà gây bug thật: **phải ghi rõ trong tài liệu `page` bắt đầu từ 0 hay 1**. Spring Data mặc định 0, nhiều frontend mặc định 1; hai team hiểu khác nhau là trang đầu tiên biến mất. Luôn giới hạn `size` tối đa (ví dụ 100) và trả lỗi `400` thay vì âm thầm cắt.

### 4.2. Hai vấn đề của `OFFSET`

**Vấn đề 1: hiệu năng.** `OFFSET 100000 LIMIT 10` buộc DB đọc rồi vứt 100.000 dòng, chi phí O(offset). Thêm `SELECT COUNT(*)` để hiện tổng số trang thì phải đếm mọi dòng khớp điều kiện: cả PostgreSQL lẫn InnoDB đều không lưu sẵn số dòng vì MVCC (mỗi transaction thấy một số dòng khác nhau).

**Vấn đề 2: resource skipping (bỏ sót bản ghi).** Mình chạy thử trên PostgreSQL 16 với bảng `users` id 1..200000, trang 5 dòng:

```sql
SELECT id FROM users ORDER BY id LIMIT 5 OFFSET 0;   -- trang 1: 1,2,3,4,5
DELETE FROM users WHERE id IN (2, 3);                 -- ai đó xoá 2 dòng của trang 1
SELECT id FROM users ORDER BY id LIMIT 5 OFFSET 5;   -- trang 2: 8,9,10,11,12  (mất 6 và 7!)
SELECT id FROM users WHERE id > 5 ORDER BY id LIMIT 5; -- keyset: 6,7,8,9,10
```

Hai dòng bị xoá ở trang 1 làm 6 và 7 "trượt" lên trang 1 mà người dùng đã đọc xong, nên không bao giờ thấy chúng. Ngược lại, insert mới vào đầu danh sách làm phần tử bị **lặp** ở trang sau. Với feed thì khó chịu; với job đồng bộ dữ liệu sang hệ thống khác bằng cách lặp qua các trang, đây là **mất dữ liệu**.

### 4.3. Cursor (keyset) pagination

Thay vì "bỏ qua N dòng", lọc "các dòng **sau** dòng cuối của trang trước":

```sql
-- index: (created_at DESC, id DESC)
SELECT id, name, created_at
FROM users
WHERE (created_at, id) < (:last_created_at, :last_id)   -- MySQL: viết dạng OR khai triển
ORDER BY created_at DESC, id DESC
LIMIT 20;
```

Trên bảng thử, câu này đọc đúng 10 dòng (`Index Cond: ROW(created_at, id) < ROW(...)`, 0,02 ms) bất kể con trỏ nằm sâu cỡ nào. Ba yêu cầu để làm đúng:

1. **Khoá sắp xếp phải duy nhất và ổn định**: `created_at` có thể trùng, nên thêm `id` làm tie-breaker. Sắp theo cột hay bị sửa (ví dụ `updated_at`) thì một dòng có thể nhảy qua lại giữa các trang.
2. **Có index khớp đúng thứ tự** `ORDER BY`.
3. **Con trỏ mờ (opaque)**: trả cho client một chuỗi `next_cursor`, không phải `last_id` trần. Client không phụ thuộc cấu trúc bên trong, server được đổi khoá sắp xếp mà không breaking.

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

Response gợi ý: `{"data": [...], "meta": {"next_cursor": "MTc5MzUyNzIwMDAwMDo5ODE", "has_next": true}}`. Lấy `limit + 1` dòng để biết `has_next` mà không cần `COUNT(*)`.

:::pitfall[Base64 không phải mã hoá: client sửa được cursor]{level=senior}
Cursor base64 chỉ là "mờ" về mặt hợp đồng, ai cũng decode và sửa được. Nếu cursor chỉ chứa vị trí (`created_at`, `id`) thì không sao, vì server vẫn áp lại toàn bộ điều kiện lọc và phân quyền ở mỗi request. Nguy hiểm khi nhét cả bộ lọc hoặc `tenant_id` vào cursor rồi tin nó: client sửa cursor là đọc được dữ liệu của tenant khác. Hoặc không đưa điều kiện phân quyền vào cursor, hoặc ký cursor bằng HMAC và từ chối cursor bị sửa. Cũng nên cho cursor hết hạn khi đổi định dạng.
:::

### 4.4. Deferred join khi buộc phải dùng OFFSET

Trang quản trị cần "nhảy tới trang 37" thì không dùng cursor được. Mẹo **deferred join**: phân trang trên một index nhỏ chỉ lấy `id`, rồi join lại lấy cột đầy đủ cho đúng 10 dòng. SQL trong slide trộn `USING id` với `JOIN ... ON` nên không chạy; bản đúng:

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

Đo trên PostgreSQL 16, bảng 200.000 dòng mỗi dòng có cột `bio` 500 byte, index `(created_at DESC, id DESC)`, sau `VACUUM`:

| Câu | Plan chính | Buffer đọc |
| --- | --- | --- |
| `SELECT * ... LIMIT 10 OFFSET 150000` | Index Scan, lấy 150.010 dòng đầy đủ từ heap | ~11.900 trang |
| Deferred join | Index Only Scan (Heap Fetches: 0) + 10 lần tra PK | ~1.200 trang |

Ít hơn khoảng 10 lần số trang phải đọc, nhưng **vẫn là O(offset)**: chỉ rẻ hơn vì đi trên index thay vì trên dòng đầy đủ.

:::pitfall[Deferred join trên PostgreSQL chỉ nhanh khi visibility map đã được VACUUM]{level=senior}
Deferred join dựa vào **index-only scan**. Ở PostgreSQL, index không chứa thông tin visibility, nên index-only scan chỉ bỏ qua được heap với các trang mà visibility map đánh dấu "all-visible". Mình chạy thử ngay sau khi nạp dữ liệu (chưa VACUUM): plan báo `Heap Fetches: 150010` và deferred join còn **chậm hơn** câu OFFSET thường (12 ms so với 5 ms). Sau `VACUUM ANALYZE`, `Heap Fetches: 0` và số trang đọc giảm khoảng 10 lần. Trên bảng bị update liên tục, đừng giả định mẹo này luôn có lợi: đo bằng `EXPLAIN (ANALYZE, BUFFERS)`. MySQL InnoDB không có vấn đề này vì secondary index luôn chứa primary key và đọc trực tiếp được.
:::

:::tradeoff[Có trả tổng số trang (total count) hay không]{level=mid}
- **Trả `total` chính xác**: UI vẽ được "trang 1/523". Giá: thêm một `COUNT(*)` quét mọi dòng khớp, mỗi request, trên bảng lớn có thể chậm hơn cả câu lấy dữ liệu.
- **Chỉ trả `has_next`** (lấy `limit + 1` dòng): rẻ, đủ cho infinite scroll và nút "Trang sau".
- **Số ước lượng**: PostgreSQL `reltuples` trong `pg_class` hoặc row estimate của `EXPLAIN`; hiển thị "khoảng 52.000 kết quả" như các công cụ tìm kiếm.
- **Đếm có giới hạn**: `SELECT count(*) FROM (SELECT 1 FROM ... LIMIT 10001) t`, hiển thị "10.000+".
Mặc định với API công khai: `has_next` + cursor; trang quản trị cần số trang thì count có giới hạn hoặc cache số đếm.
:::

## 5. Sắp xếp và lọc

Cú pháp hay gặp: `GET /products?sort=price:asc,name:desc` hoặc `sort=+price,-name`. Điểm mấu chốt là **whitelist**: chỉ cho sort theo các field đã định nghĩa, vì hai lý do.

- **An toàn**: tên cột trong `ORDER BY` không bind parameter được như giá trị, ghép chuỗi trực tiếp là SQL injection.
- **Hiệu năng**: mỗi field sort được phép phải có index phù hợp; cho sort tuỳ ý cột nào là cho client quyền tạo full scan + filesort trên bảng lớn.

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

:::pitfall[Sort theo field tuỳ ý là lỗ hổng injection và full scan]{level=mid}
Đưa thẳng `sort` từ query string vào `ORDER BY` (kể cả qua `Sort.by(param)` của Spring Data với tên property người dùng gửi) mở ra hai rủi ro: SQL/JPQL injection qua tên cột, và client sort theo cột không có index buộc DB quét cả bảng rồi sort. Luôn ánh xạ tên field API sang tên cột qua whitelist, giới hạn số field, và thêm tie-breaker `id` để phân trang không lặp hoặc sót khi các giá trị sort trùng nhau.
:::

## 6. Mô hình hoá quan hệ

- **1-N**: `GET /articles/123/comments`.
- **N-N** (lớp và học viên): `GET /classes/{class_id}/students`.
- Thêm **một** học viên vào lớp: slide dùng `POST /classes/{id}/students/{student_id}`. Mình thích `PUT` hơn: URL đã xác định đầy đủ quan hệ, và "đảm bảo học viên s1 thuộc lớp" gọi bao nhiêu lần kết quả vẫn vậy, đúng ngữ nghĩa idempotent. Gỡ ra: `DELETE /classes/{id}/students/{student_id}`.
- Thêm **nhiều** học viên: `POST /classes/{id}/students` với body `{"student_ids": ["s1", "s2", "s3"]}`.

:::tradeoff[Bulk endpoint: all-or-nothing hay kết quả từng phần tử]{level=senior}
Khi thêm 3 học viên mà s2 không tồn tại:
- **All-or-nothing** (một transaction, lỗi là rollback cả): dễ hiểu, client chỉ cần retry cả lô. Không hợp khi lô lớn hoặc lỗi từng phần là bình thường.
- **Partial success**: xử lý từng phần tử, trả `207 Multi-Status` hoặc `200` với danh sách `{"student_id": "s2", "status": "NOT_FOUND"}`. Linh hoạt nhưng client phải xử lý từng kết quả, và retry phải idempotent (thêm lại s1 đã có không được lỗi), nên dùng upsert/`ON CONFLICT DO NOTHING` ở DB.
Dù chọn gì, **giới hạn kích thước lô** (ví dụ 100) và ghi rõ hành vi trong tài liệu.
:::

## Bài tập

### Bài 1: Thiết kế URL cho hệ thống lớp học

Đề (diễn giải): hệ thống có service `course-service` quản lý lớp và học viên. Viết method + URL cho: liệt kê học viên của lớp 7, thêm học viên s9 vào lớp 7, thêm nhiều học viên một lần, gỡ s9 khỏi lớp, đổi tên lớp.

Lời giải:

```text
GET    /course-service/v1/classes/7/students?limit=20&cursor=...
PUT    /course-service/v1/classes/7/students/s9          # idempotent, 204 dù đã có hay chưa
POST   /course-service/v1/classes/7/students             # {"student_ids": ["s1","s2"]}, tối đa 100
DELETE /course-service/v1/classes/7/students/s9          # 204, gọi lại vẫn 204 hoặc 404, đều được
PATCH  /course-service/v1/classes/7                      # {"name": "Java nâng cao K12"}
```

Senior sẽ hỏi thêm: thêm học viên vào lớp đã đủ chỗ trả gì (`409` hoặc `422` với `type` rõ ràng), và bulk add là all-or-nothing hay từng phần.

### Bài 2: Chuyển API danh sách giao dịch sang cursor

Đề: `GET /v1/transactions?page=&size=` chậm ở trang sâu và job đối soát bị sót giao dịch. Thiết kế lại.

Lời giải: `GET /v1/transactions?limit=50&cursor=<opaque>`; sắp `ORDER BY created_at DESC, id DESC`; index `(account_id, created_at DESC, id DESC)` vì luôn lọc theo tài khoản; cursor = base64 của `created_at|id`; trả `next_cursor` và `has_next` (lấy 51 dòng). Job đối soát nên lặp theo khoá tăng dần (`id > :last_id`) chứ không theo số trang. Giữ API cũ một thời gian, đánh dấu `Deprecation`.

## Câu hỏi phỏng vấn

### Junior

:::interview[Safe và idempotent khác nhau thế nào? Cho ví dụ method idempotent nhưng không safe.]{level=junior}
Safe: không thay đổi trạng thái server (GET, HEAD). Idempotent: gọi một lần hay N lần thì trạng thái server sau cùng như nhau. Mọi method safe đều idempotent, chiều ngược lại không đúng: PUT và DELETE thay đổi dữ liệu (không safe) nhưng lặp lại vẫn ra cùng trạng thái. Idempotent không yêu cầu response giống nhau: DELETE lần hai có thể trả 404.
:::

:::interview[Vì sao phải ghi rõ page bắt đầu từ 0 hay 1?]{level=junior}
Vì hai bên mặc định khác nhau (Spring Data bắt đầu từ 0, nhiều UI bắt đầu từ 1). Hiểu lệch là mất trang đầu hoặc lặp một trang mà không có lỗi nào báo. Ghi rõ trong tài liệu, validate giá trị âm, và giới hạn `size` tối đa.
:::

### Mid

:::interview[Vì sao OFFSET chậm trên bảng lớn, và ngoài hiệu năng nó còn vấn đề gì?]{level=mid}
DB phải đọc rồi bỏ đi toàn bộ các dòng trước offset, chi phí tăng tuyến tính theo độ sâu trang; COUNT(*) cho tổng số trang cũng phải quét mọi dòng khớp. Vấn đề thứ hai là resource skipping: dữ liệu bị xoá hoặc thêm giữa hai lần gọi làm các dòng trượt qua ranh giới trang, nên có dòng bị sót hoặc bị lặp. Với job đồng bộ dữ liệu, sót dòng là mất dữ liệu.
:::

:::interview[Cursor pagination cần những điều kiện gì để đúng?]{level=mid}
Khoá sắp xếp duy nhất và ổn định (thêm id làm tie-breaker, tránh sort theo cột hay bị sửa), index khớp đúng thứ tự ORDER BY, và cursor mờ để client không phụ thuộc cấu trúc bên trong. Server vẫn áp lại mọi điều kiện lọc và phân quyền ở mỗi request, không tin dữ liệu trong cursor. Đổi lại, không nhảy tới trang bất kỳ được.
:::

:::interview[Deferred join là gì và khi nào nó không giúp?]{level=mid}
Phân trang trên một index nhỏ chỉ lấy id (index-only scan), rồi join lại bảng để lấy cột đầy đủ cho đúng số dòng của trang. Nó giảm số trang dữ liệu phải đọc nhưng vẫn là O(offset). Không giúp khi index không đủ để trả lời subquery (phải đọc bảng), hoặc trên PostgreSQL khi visibility map chưa được VACUUM, lúc đó index-only scan vẫn phải đọc heap và có thể chậm hơn câu thường.
:::

:::interview[Vì sao phải whitelist field sort?]{level=mid}
Tên cột trong ORDER BY không bind như tham số được, ghép chuỗi là SQL injection. Và sort theo cột không có index trên bảng lớn tạo full scan + sort tốn RAM; whitelist cho phép chỉ mở các field đã có index. Thêm id làm tie-breaker để thứ tự xác định khi phân trang.
:::

### Senior

:::interview[Có nên đặt tên service vào URL công khai không?]{level=senior}
Tên service trong path giúp gateway route bằng một quy tắc prefix và mỗi team tự quản namespace, nhưng làm lộ cấu trúc nội bộ: tách hoặc gộp service là URL công khai phải đổi, tức breaking change. Mình giữ tên service cho API nội bộ service-to-service, còn API công khai cho mobile hoặc đối tác thì ánh xạ theo resource ở gateway hoặc BFF để URL ổn định theo nghiệp vụ.
:::

:::interview[Thiết kế endpoint thêm nhiều phần tử một lúc thế nào?]{level=senior}
Giới hạn kích thước lô, chọn rõ ngữ nghĩa: all-or-nothing trong một transaction (dễ hiểu, client retry cả lô) hoặc partial success trả kết quả từng phần tử (207 hoặc 200 với danh sách trạng thái). Với partial success, retry phải idempotent: thêm lại phần tử đã có không được lỗi, nên dùng upsert hoặc ON CONFLICT DO NOTHING. Ghi hành vi vào tài liệu và có test cho trường hợp lỗi giữa lô.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| safe method | /seɪf ˈmeθ.əd/ | method không đổi trạng thái | "GET is a safe method, so crawlers may call it freely." |
| keyset pagination | /ˈkiː.set ˌpædʒ.əˈneɪ.ʃən/ | phân trang theo khoá | "Keyset pagination keeps deep pages as fast as the first one." |
| tie-breaker | /ˈtaɪ ˌbreɪ.kər/ | cột phụ để phá thế hoà khi sắp xếp | "We add the id as a tie-breaker so the order is deterministic." |
| opaque cursor | /oʊˈpeɪk ˈkɜːr.sər/ | con trỏ mờ, client không hiểu nội dung | "The cursor is opaque, so we can change the sort key later." |
| resource skipping | /ˈriː.sɔːrs ˈskɪp.ɪŋ/ | sót bản ghi khi phân trang | "Deletes between page loads caused resource skipping in the sync job." |
| deferred join | /dɪˈfɜːrd dʒɔɪn/ | join trì hoãn | "A deferred join pages over the index first and fetches full rows later." |
| whitelist / allowlist | /ˈwaɪt.lɪst/ | danh sách cho phép | "Only fields on the allowlist can be used for sorting." |
| backward compatible | /ˈbæk.wərd kəmˈpæt.ə.bəl/ | tương thích ngược | "Adding an optional field is backward compatible." |
| design-first | /dɪˈzaɪn fɜːrst/ | thiết kế hợp đồng trước khi code | "We work design-first, so the OpenAPI spec is reviewed before any code is written." |
| API gateway | /ˌeɪ.piːˈaɪ ˈɡeɪt.weɪ/ | cổng API đứng trước các service | "The API gateway routes requests by path prefix." |
| bulk endpoint | /bʌlk ˈend.pɔɪnt/ | endpoint xử lý nhiều phần tử | "The bulk endpoint returns a result per item instead of failing the whole batch." |
| filesort | /ˈfaɪl.sɔːrt/ | sắp xếp ngoài index (MySQL) | "Sorting by an unindexed column caused a filesort on every request." |

---

Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
