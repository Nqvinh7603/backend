---
title: "Database: index, EXPLAIN, N+1, phân trang và soft delete"
description: "Vì sao một câu SQL đúng vẫn chậm: B+tree, clustered và composite index, covering index, sargable, đọc EXPLAIN, N+1, phân trang keyset và cái giá của soft delete."
date: 2026-11-17
area: database
level: senior
access: pro
kind: concept
series: backend-fundamentals
tags: [b-tree-index, composite-index, covering-index, explain, keyset-pagination, soft-delete]
---

> Cụm bài **Database**: [1. Bảng và SQL cơ bản](/posts/database) · [2. ERD, JOIN, GROUP BY](/posts/database-erd-join-group-by) · [3. Chuẩn hoá](/posts/database-phan-2) · [4. Bài tập thư viện](/posts/database-bai-tap-thu-vien) · **5. Index và hiệu năng truy vấn** · [6. Transaction và locking](/posts/transaction-isolation-locking)

:::summary
```mermaid
flowchart TB
  R["Root: [ 100 | 200 ]"] --> I1["Internal: [ 30 | 60 ]"]
  R --> I2["Internal: [ 130 | 160 ]"]
  I1 --> L1["Leaf: 1..29"]
  I1 --> L2["Leaf: 30..59"]
  L1 -. "next" .-> L2
```

- Index là B+tree 3–4 tầng, lá nối nhau: tra bằng và range scan đều rẻ; đổi lại mỗi lần ghi phải sửa index.
- Composite index: cột so sánh bằng trước, sort/range sau, dùng theo prefix trái.
- Bọc cột trong hàm hay ép kiểu ngầm (`DATE(col)`) làm index vô dụng; đo bằng `EXPLAIN ANALYZE`.
- N+1: 1 query lấy danh sách cộng N query lấy con; sửa bằng JOIN FETCH, batch fetching, DTO projection.
- OFFSET chậm dần theo trang, keyset nhanh đều; soft delete bắt mọi query lọc và làm vỡ unique.

**Đọc tiếp nếu:** câu SQL của bạn đúng mà chậm, hoặc bạn sắp duyệt index, phân trang hay entity JPA do AI viết.
:::

::::sheet
### Index là B+tree
Index là cấu trúc sắp sẵn, tìm dòng trong **O(log n)** thay vì đọc cả bảng. **B+tree** chỉ cao 3–4 tầng, các lá nối nhau nên range scan rẻ.

| InnoDB | Lá chứa gì |
| --- | --- |
| Clustered index (PK) | Toàn bộ dòng |
| Secondary index | Cột index + giá trị PK |

### Thiết kế composite index
Index `(customer_id, status, created_at)` sắp như danh bạ, chỉ dùng được theo **prefix bên trái**. Cột so sánh bằng trước, cột sort hay range **sau cùng**.

- `WHERE customer_id = ? AND status = ? ORDER BY created_at`: không cần sort
- `WHERE status = ?`: không dùng được, thiếu cột đầu
- Covering index: không quay về bảng, `Using index`
- Cột ít giá trị như `status`: optimizer thường bỏ qua

### Giữ điều kiện sargable
Bọc cột trong hàm hay ép kiểu ngầm làm **index vô dụng**. So cột "trơn" với khoảng nửa mở.

```sql
-- type: ALL, quét 50.170 dòng
WHERE DATE(created_at) = '2026-01-10'
-- type: range, đọc 1.440 dòng
WHERE created_at >= '2026-01-10'
  AND created_at <  '2026-01-11'
```

### Đọc EXPLAIN và sửa N+1
`EXPLAIN` chỉ ước lượng; **`EXPLAIN ANALYZE`** chạy thật. **N+1** là 1 query lấy N dòng rồi lazy loading bắn thêm N query.

```mermaid
flowchart TD
  A["Query chậm từ slow log"] --> B["EXPLAIN ANALYZE"]
  B --> C{"rows lệch xa thực tế?"}
  C -->|có| D["ANALYZE TABLE cập nhật statistics"]
  C -->|không| E["Sửa sargable, thứ tự cột, covering"]
  E --> F["Đo trên dữ liệu cỡ production"]
```

### Phân trang và soft delete
OFFSET đọc rồi vứt N dòng nên trang sâu chậm dần; **keyset** lấy dòng sau con trỏ, trang nào cũng nhanh. Soft delete giữ lịch sử nhưng có giá.

| | OFFSET | Keyset |
| --- | --- | --- |
| Trang sâu | Chậm dần | Ổn định |
| Nhảy trang bất kỳ | Có | Chỉ trước/sau |
| Dữ liệu đổi | Có thể trùng, sót | Ổn định |

### Ghi nhớ
- PK InnoDB nên ngắn và tăng dần.
- PostgreSQL không tự index cột foreign key.
- Sửa N+1: JOIN FETCH, entity graph, batch fetching, DTO.
- Soft delete: mọi query phải lọc `deleted_at IS NULL`.
### Điểm phỏng vấn
- Thứ tự cột composite index? → So sánh bằng trước, sort hoặc range sau cùng.
- OFFSET hay keyset? → OFFSET khi cần số trang; keyset cho feed, API.
- Phát hiện N+1 thế nào? → Log SQL, Hibernate statistics, test đếm số query.
### Lỗi thường gặp
- UUID v4 làm PK InnoDB: dài, ngẫu nhiên, gây page split.
- Dùng `FetchType.EAGER` để "sửa" N+1.
- Soft delete với unique email: đăng ký lại bị trùng.
::::

::::lab
**Nhiệm vụ:** Làm nhanh `GET /accounts/{id}/transactions` (Phase 1, `wallet-service`) trên 1 triệu dòng `ledger_entry`: đo khi chưa có index, thêm composite index, đổi OFFSET sang keyset.

**Tự viết:** migration index, query keyset trong `LedgerEntryRepository`, tham số `cursor`, test đo · **Được nhờ agent:** script seed, hàm đo median.

1. Nhờ agent seed 1 triệu dòng ledger: account 1 có 100 000 dòng, account 1001 chỉ 20 dòng hồi tháng 1.
2. Xoá index `(account_id, id DESC)` của V1, sắp theo `created_at DESC, id DESC`; đo trang đầu account 42 và 1001, xem `EXPLAIN (ANALYZE, BUFFERS)`.
3. Tạo index `(account_id, created_at DESC, id DESC)` bằng migration, đo lại.
4. Thay `before` bằng `?cursor=<createdAt>_<id>` lọc `(created_at, id) < (?, ?)`; kiểm tra trang ở dòng 90 000 giống `OFFSET 90000`.
5. Đo hai cách lấy trang sâu đó, so plan.

### Kết quả phải thấy
```text
seeded ledger_entry=1,000,040 rows in 43 s
page 1, account 42 (900 rows)    no index  47.10 ms | (account_id, created_at)   3.11 ms | (created_at, account_id)   2.29 ms
page 1, account 1001 (20 rows)   no index  35.78 ms | (account_id, created_at)   3.25 ms | (created_at, account_id)  32.79 ms
account 1, row 90000             OFFSET  91.60 ms | keyset   1.82 ms
no index:  Parallel Seq Scan on ledger_entry ... Rows Removed by Filter: 333044
OFFSET:    Sort ... (actual time=108.499..121.820 rows=90020 loops=1)  Sort Method: external merge  Disk: 4120kB
keyset:    Index Scan using ledger_entry_account_created ... Buffers: shared hit=5
```

### Thử phá
Đổi thứ tự cột thành `(created_at DESC, account_id)`: account 42 vẫn nhanh, nhưng account 1001 ít dùng lên 32,79 ms, đọc 3835 buffer thay vì 4. Lý do: phải đi gần hết index từ mới về cũ mới gom đủ 20 dòng.

### Agent hỏi lại bạn
- Vì sao `account_id` phải đứng trước `created_at`?
- Cursor chỉ có `created_at`, không có `id`, thì sai ở đâu?
- Keyset mất gì so với OFFSET?
::::

## 1. Vấn đề

Màn "đơn hàng của tôi" chạy 3 ms lúc ra mắt, 1,8 giây sau một năm. Log có 51 câu SQL cho mỗi lần mở trang; trang 2.000 của danh sách admin mất 4 giây; khách xoá tài khoản rồi đăng ký lại cùng email thì báo trùng.

## 2. Ý chính

Index sắp sẵn dữ liệu theo cột, tìm trong O(log n) thay vì đọc mọi dòng. Trong InnoDB, primary key là **clustered index** (lá chứa cả dòng); secondary index chứa giá trị cột cộng PK, nên PK phải **ngắn và tăng dần** (UUID v4 vi phạm cả hai). Index `(customer_id, status, created_at)` sắp như danh bạ: chỉ dùng được theo **prefix trái**.

| Truy vấn | Dùng index `(customer_id, status, created_at)`? |
| --- | --- |
| `WHERE customer_id = ? AND status = ? ORDER BY created_at` | Có, **không cần sort** |
| `WHERE customer_id = ? AND created_at > ?` | Chỉ phần `customer_id` |
| `WHERE status = ?` | Không (thiếu cột đầu) |
| `WHERE DATE(created_at) = ?` (index trên `created_at`) | Không: cột bị bọc trong hàm |

| Kỹ thuật | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Covering index | truy vấn nóng chỉ cần vài cột | phải nhét nhiều cột lớn vào index |
| OFFSET | trang nhỏ, cần "nhảy tới trang 5" | trang sâu trên bảng lớn |
| Keyset (cursor) | cuộn vô hạn, API, trang sâu | cần nhảy trang bất kỳ |
| Soft delete (`deleted_at`) | cần khôi phục, lịch sử | dữ liệu phải xoá thật theo luật |

## 3. Trong SQL

```sql
-- Sargable: so cột "trơn" với khoảng nửa mở
SELECT * FROM orders
WHERE created_at >= '2026-01-10' AND created_at < '2026-01-11';  -- type: range, rows: 1440
-- DATE(created_at) = '2026-01-10'                                 -- type: ALL, rows: 50170

-- Keyset: nhanh đều ở mọi trang, cần index (created_at, id)
SELECT id, total, created_at FROM orders
WHERE (created_at, id) < (:lastCreatedAt, :lastId)
ORDER BY created_at DESC, id DESC
LIMIT 20;

-- Soft delete vẫn cấm hai tài khoản đang hoạt động trùng email (MySQL)
ALTER TABLE account
  ADD active_email VARCHAR(255) AS (CASE WHEN deleted_at IS NULL THEN email END) STORED,
  ADD UNIQUE (active_email);
-- PostgreSQL: CREATE UNIQUE INDEX ON account (email) WHERE deleted_at IS NULL;
```

`EXPLAIN` chỉ ước lượng; `EXPLAIN ANALYZE` chạy thật. Nhìn `type` (`ALL` là quét cả bảng), `key`/`key_len` (dùng mấy cột của index), `Extra` (`Using filesort`, `Using index`). PostgreSQL không tự tạo index cho cột foreign key.

::::deep[N+1 trong JPA và cái giá của index]
- **N+1**: lấy 50 đơn rồi truy cập `order.getItems()` lazy là 1 + 50 câu. Sửa: `JOIN FETCH` (một collection mỗi query), `@EntityGraph`, `hibernate.default_batch_fetch_size` (gom thành `IN (...)`), hoặc DTO projection chỉ lấy cột cần. Bật log SQL hoặc đếm query trong test để bắt.
- **Cái giá của index**: mỗi `INSERT` cập nhật mọi index; index `(a)` thừa khi đã có `(a, b)`. Cột ít giá trị (`status`) thường không đáng index riêng, trừ khi nó phục vụ sort + `LIMIT`.
- **Soft delete**: mọi query phải nhớ `deleted_at IS NULL` (Hibernate `@SQLRestriction` giúp), index nên là partial hoặc có `deleted_at`.
::::

## 4. Làm việc với AI

**Giao cho AI:** đề xuất index từ danh sách truy vấn nóng, đọc `EXPLAIN` dài, sinh 1 triệu dòng dữ liệu thử, test đếm số query của một endpoint.

**Tự kiểm trong code AI viết:**

- [ ] Index composite đặt cột so sánh bằng trước, sort/range sau.
- [ ] Không cột nào trong `WHERE` bị bọc trong hàm hay ép kiểu ngầm.
- [ ] Đã chạy `EXPLAIN ANALYZE` trên dữ liệu cỡ production, không phải bảng 10 dòng.
- [ ] Endpoint danh sách có test đếm số query (không N+1).
- [ ] API phân trang sâu dùng keyset; unique trên bảng soft delete chỉ áp cho dòng đang hoạt động.

## 5. Bài tập

### Bài 1: Đọc EXPLAIN có `Using filesort`

`SELECT id, total, created_at FROM orders WHERE status = 'PAID' ORDER BY created_at DESC LIMIT 50` cho `type: ALL`, `Extra: Using where; Using filesort`. AI đề xuất "thêm index trên `status`". Đủ chưa? Sửa.

::::deep[Lời giải Bài 1]
- `type: ALL`: không index nào bắt đầu bằng `status`. `Using filesort`: DB phải sắp mọi dòng `PAID` rồi mới lấy 50, nên `LIMIT` không giúp phần quét.
- Index chỉ `(status)` lọc được nhưng vẫn phải sort. Dùng `(status, created_at)`: DB đi thẳng tới `PAID`, đọc ngược theo `created_at`, dừng sau 50 dòng (`Backward index scan`, hết filesort).
- Muốn bỏ cả lookup về bảng để lấy `total`: `(status, created_at, total)`.
::::

### Bài 2: Chuyển API phân trang sang keyset

`GET /orders?page=2000&size=20` mất 4 giây. AI đề xuất thêm cache cho mọi trang. Bạn đề xuất gì, và giữ gì cho client cũ?

::::deep[Lời giải Bài 2]
- OFFSET 40.000 bắt DB đọc rồi bỏ 40.000 dòng; cache không giúp vì trang sâu hiếm khi lặp lại và dữ liệu đổi liên tục.
- API mới: `GET /orders?size=20&cursor=<opaque>`. Server giải mã cursor thành `(created_at, id)`, chạy câu keyset ở mục 3, trả `items` và `next_cursor` (null khi hết). Cần index `(created_at, id)`.
- Giữ API cũ một thời gian và deprecate dần, vì keyset không hỗ trợ "nhảy tới trang 2000".
::::

## Tóm tắt

- Index B+tree: composite dùng theo prefix trái, bằng trước, sort/range sau.
- PK InnoDB ngắn và tăng dần; secondary index chứa PK.
- Không bọc cột trong hàm; đo bằng `EXPLAIN ANALYZE` trên dữ liệu thật.
- N+1: JOIN FETCH, batch fetching, DTO projection; test đếm query.
- Trang sâu dùng keyset; soft delete cần unique cho dòng đang hoạt động.

Đọc thêm: [Transaction, isolation level và locking](/posts/transaction-isolation-locking).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| clustered index | /ˈklʌstəd ˈɪndeks/ | index chứa dữ liệu dòng | "In InnoDB the primary key is the clustered index, so it should be short and monotonic." |
| covering index | /ˈkʌvərɪŋ ˈɪndeks/ | index chứa đủ cột cần | "I added the column to make it a covering index and avoid lookups." |
| leftmost prefix | /ˈleftməʊst ˈpriːfɪks/ | tiền tố bên trái | "The composite index only helps queries that use its leftmost prefix." |
| selectivity | /səˌlekˈtɪvəti/ | độ chọn lọc | "A status column has low selectivity, so an index on it alone rarely helps." |
| sargable | /ˈsɑːɡəbl/ | điều kiện dùng được index | "Wrapping the column in DATE() makes the predicate non-sargable." |
| filesort | /ˈfaɪlsɔːt/ | bước sắp xếp thêm ngoài index | "Using filesort tells me the index doesn't match the ORDER BY." |
| lazy loading | /ˈleɪzi ˈləʊdɪŋ/ | chỉ tải dữ liệu liên quan khi được truy cập | "Lazy loading inside a loop is the usual cause of N+1 queries." |
| keyset pagination | /ˈkiːset ˌpædʒɪˈneɪʃn/ | phân trang theo con trỏ | "Keyset pagination keeps deep pages as fast as the first one." |
| soft delete | /sɒft dɪˈliːt/ | xoá mềm bằng cờ/thời điểm xoá | "Soft delete needs a partial unique index, otherwise re-registration fails." |
| page split | /peɪdʒ splɪt/ | tách một page index đầy thành hai | "Random UUID keys cause page splits all over the clustered index." |
