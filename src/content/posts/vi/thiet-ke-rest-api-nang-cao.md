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

Sau [quy ước cơ bản](/posts/thiet-ke-rest-api-spring-boot), bài này lo phần API "chạy được trên production": ngữ nghĩa method, URL qua gateway, phân trang bảng hàng chục triệu dòng, sắp xếp và quan hệ. [Phần 2](/posts/rest-api-async-job-va-idempotency-key) nói export file 500 MB, request thanh toán trùng và tài liệu API; nên đọc trước [Web và HTTP](/posts/web-va-rest-api) và [Index](/posts/database-phan-3).

:::summary
```mermaid
flowchart LR
  O["OFFSET 100000"] --> S["đọc rồi vứt 100.000 dòng<br/>sót/lặp khi dữ liệu đổi"]
  C["cursor: (created_at, id) < (...)"] --> F["đọc đúng 10 dòng<br/>không sót"]
```

- **Idempotent** = gọi 1 hay N lần thì **trạng thái server** như nhau; DELETE lần hai trả 404 vẫn đúng.
- PUT, DELETE idempotent; POST không; PATCH không đảm bảo. Retry tự động chỉ an toàn với method idempotent.
- OFFSET chậm O(offset) và **sót/lặp dòng** khi dữ liệu đổi; job đồng bộ lặp theo số trang sẽ mất dữ liệu.
- **Cursor**: khoá sort duy nhất (thêm `id`), index khớp `ORDER BY`, cursor mờ; đổi lại không nhảy trang được.
- Sort phải qua **whitelist**: chống SQL injection và chặn full scan.

**Đọc tiếp nếu:** API của bạn có `?page=` và một job đồng bộ đang lặp qua nó.
:::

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

## 1. Vấn đề

Job đối soát lặp `GET /transactions?page=N&size=100`. Giữa hai lần gọi, 2 giao dịch ở trang đầu bị xoá, mọi dòng trượt lên 2 chỗ: **2 giao dịch không bao giờ được đối soát**. Trang 1.500 còn mất 800 ms vì DB đọc rồi vứt 150.000 dòng.

## 2. Ý chính

API công khai khó đổi nhất vì bạn không kiểm soát client: thiết kế spec OpenAPI trước, chạy OpenAPI diff trong CI.

| Method | Safe | Idempotent | Dùng cho |
| --- | --- | --- | --- |
| GET, HEAD | có | có | đọc |
| PUT | không | có | thay toàn bộ resource |
| DELETE | không | có | xoá |
| POST | không | không | tạo mới, hành động; idempotent được bằng Idempotency-Key |
| PATCH | không | không đảm bảo | `{"age": 34}` idempotent, "tăng balance 10" thì không |

Proxy và service mesh tự retry khi timeout: retry POST chuyển tiền không có key là giao dịch thứ hai.

### 2.1 Phân trang kiểu nào?

| Kiểu | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Cursor (keyset) | API công khai, feed, job đồng bộ | cần "nhảy tới trang 37" |
| OFFSET + deferred join | trang quản trị cần số trang | job lặp toàn bộ dữ liệu |

Cursor cần ba điều: khoá sort **duy nhất** (thêm `id`), **index khớp** `ORDER BY`, cursor **mờ** (`next_cursor`, không `last_id`). Lấy `limit + 1` dòng để biết `has_next`, khỏi `COUNT(*)`.

### 2.2 URL và sort

- Danh từ số nhiều, có version: `/v1/orders`, `POST /orders/145/cancellation`; kebab-case cho URL.
- Tên service trong URL (`/order-service/v1/orders`) giúp gateway route theo prefix nhưng lộ cấu trúc nội bộ: tách service là breaking change. API công khai để gateway ánh xạ theo resource.
- Tên cột trong `ORDER BY` không bind được: chỉ sort theo field trong whitelist, có index, thêm `id` tie-breaker.

## 3. Trong Java

```java
record Cursor(Instant createdAt, long id) {
    String encode() {
        return Base64.getUrlEncoder().withoutPadding()
                .encodeToString((createdAt.toEpochMilli() + ":" + id).getBytes(UTF_8));
    }
}
static final Map<String, String> SORTABLE = Map.of("price", "p.price", "created_at", "p.created_at");

// index: (account_id, created_at DESC, id DESC)
String sql = """
    SELECT id, amount, created_at FROM transactions
    WHERE account_id = :accountId
      AND (created_at, id) < (:lastCreatedAt, :lastId)   -- MySQL: viết dạng OR khai triển
    ORDER BY created_at DESC, id DESC
    LIMIT :limitPlusOne""";
// trang 1 hay trang 10.000 đều ~0,02 ms; dòng bị xoá giữa hai lần gọi không làm sót dòng khác
```

Base64 không phải mã hoá: client decode và sửa được cursor. Luôn áp lại lọc và phân quyền ở mỗi request; đừng nhét `tenant_id` vào cursor rồi tin nó. Ngôn ngữ khác: cùng câu SQL.

::::deep[Deferred join khi buộc phải dùng OFFSET]
```sql
SELECT u.* FROM (
    SELECT id FROM users ORDER BY created_at DESC, id DESC
    LIMIT 10 OFFSET 150000
) page JOIN users u ON u.id = page.id
ORDER BY u.created_at DESC, u.id DESC;
```

Phân trang trên index nhỏ chỉ lấy `id`, rồi join lấy cột đầy đủ cho đúng 10 dòng: đo trên bảng 200.000 dòng, buffer đọc giảm khoảng 10 lần. Nhưng **vẫn O(offset)**. Trên PostgreSQL nó chỉ nhanh khi Index Only Scan không phải đọc heap, tức bảng đã `VACUUM`.
::::

## 4. Làm việc với AI

**Giao cho AI:** spec OpenAPI từ danh sách endpoint, test MockMvc cho phân trang, OpenAPI diff trong CI.

**Tự kiểm trong code AI viết:**

- [ ] Không có `Sort.by(param)` hay ghép `sort` vào `ORDER BY` không qua whitelist.
- [ ] API danh sách công khai dùng cursor; `ORDER BY` có `id` tie-breaker.
- [ ] Có index khớp đúng `ORDER BY` và điều kiện lọc.
- [ ] Job lặp toàn bộ dữ liệu theo khoá tăng dần, không theo số trang.
- [ ] Không có POST "tự retry" khi thiếu Idempotency-Key.

## 5. Bài tập

### Bài 1: URL cho lớp học

`course-service` quản lý lớp và học viên. AI đề xuất `POST /course-service/v1/addStudentToClass?classId=7&studentId=s9`. Viết lại cho: liệt kê học viên lớp 7, thêm s9, thêm nhiều học viên một lần, gỡ s9.

::::deep[Lời giải Bài 1]
```text
GET    /course-service/v1/classes/7/students?limit=20&cursor=...
PUT    /course-service/v1/classes/7/students/s9     # idempotent, 204 dù đã có hay chưa
POST   /course-service/v1/classes/7/students        # {"student_ids": ["s1","s2"]}, tối đa 100
DELETE /course-service/v1/classes/7/students/s9     # 204; gọi lại 404 vẫn idempotent
```

Bulk add: chọn all-or-nothing (một transaction) cho lô nhỏ, hoặc kết quả từng phần tử với `ON CONFLICT DO NOTHING` cho lô lớn; ghi rõ trong tài liệu.
::::

### Bài 2: Chuyển sang cursor

Quay lại mục 1. Thiết kế lại `GET /v1/transactions` để job đối soát không sót và trang sâu vẫn nhanh, mà không phá client cũ ngay.

::::deep[Lời giải Bài 2]
- `GET /v1/transactions?limit=50&cursor=<opaque>`, `ORDER BY created_at DESC, id DESC`.
- Index `(account_id, created_at DESC, id DESC)` vì luôn lọc theo tài khoản.
- Trả `next_cursor`, `has_next` (lấy 51 dòng).
- Job đối soát lặp `id > :last_id` theo khoá tăng dần.
- Giữ `?page=` một thời gian, gắn header `Deprecation`, đo xem client nào còn dùng.
::::

## Tóm tắt

- Idempotent nói về trạng thái server, không về response.
- Retry tự động chỉ an toàn với method idempotent hoặc có Idempotency-Key.
- OFFSET chậm và sót dòng; API công khai dùng cursor.
- Cursor: khoá duy nhất, index khớp, cursor mờ, không tin dữ liệu trong cursor.
- Sort chỉ qua whitelist, luôn có `id` tie-breaker.

Đọc thêm: [Async job và Idempotency-Key](/posts/rest-api-async-job-va-idempotency-key).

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
