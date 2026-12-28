---
title: "Database: index, EXPLAIN, N+1, phân trang và soft delete"
description: "Màn hình \"đơn hàng của tôi\" từ 3 ms thành 1,8 giây sau một năm. Đi từ log SQL tới EXPLAIN, sắp lại cột trong index, bỏ hàm khỏi cột, đổi cách phân trang, và trả giá cho xoá mềm."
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
Màn hình chậm thì đếm số câu SQL trước, rồi mới xem từng câu bằng `EXPLAIN ANALYZE`. Index nhiều cột chỉ giúp được khi câu truy vấn dùng nó từ cột đầu tiên, nên cột so bằng đứng trước, cột sắp xếp đứng sau. Trang sâu thì nhớ dòng cuối của trang trước thay cho `OFFSET`, còn bảng xoá mềm thì cột duy nhất chỉ nên tính những dòng còn sống.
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

Lúc ra mắt, màn hình "đơn hàng của tôi" mở trong 3 ms. Một năm sau nó mất 1,8 giây. Code không đổi dòng nào, chỉ có dữ liệu nhiều lên. Cùng tuần, bên vận hành than trang 2.000 của danh sách đơn mất 4 giây, và một khách xoá tài khoản rồi đăng ký lại bằng email cũ thì bị báo trùng.

Phản xạ đầu tiên là thêm index. Khoan đã, bật log SQL lên và mở màn hình đó một lần.

## 51 câu SQL cho một màn hình

Một câu lấy 50 đơn, rồi mỗi đơn thêm một câu lấy các món hàng. Hibernate chỉ đi lấy `order.getItems()` khi có người chạm tới, và vòng lặp dựng JSON chạm đủ 50 lần. Lỗi này tên là N+1. Không index nào cứu được, vì từng câu đã nhanh sẵn rồi.

Cần cả danh sách món thì `JOIN FETCH`, hoặc đặt `hibernate.default_batch_fetch_size` để 50 câu gom thành một câu `IN (...)`. Màn hình chỉ hiện tên và tổng tiền thì lấy đúng mấy cột đó vào một DTO. Đừng đổi sang `EAGER`, nó chỉ chuyển lỗi sang mọi chỗ khác có dùng entity này. Viết một test đếm số câu SQL của endpoint, để lần sau có ai thêm vòng lặp là biết ngay. Cách làm có ở [bài persistence context](https://steelreed.com/posts/jpa-persistence-context-va-n-plus-1/).

## Danh bạ sắp theo họ, rồi tới tên

Còn lại câu lấy 50 đơn: lọc theo khách, theo trạng thái, mới nhất lên đầu. Index là một bản sao đã sắp sẵn của vài cột, cất dưới dạng cây thấp, 3 tới 4 tầng là đủ cho hàng triệu dòng:

```mermaid
flowchart TB
  R["Root: [ 100 | 200 ]"] --> I1["Internal: [ 30 | 60 ]"]
  R --> I2["Internal: [ 130 | 160 ]"]
  I1 --> L1["Leaf: 1..29"]
  I1 --> L2["Leaf: 30..59"]
  L1 -. "next" .-> L2
```

Index `(customer_id, status, created_at)` sắp như danh bạ: theo khách trước, trong mỗi khách theo trạng thái, rồi theo ngày. Câu của ta lọc bằng đúng hai cột đầu, nên các đơn cần lấy nằm liền nhau và đã đúng thứ tự ngày, khỏi phải sắp. Bỏ cột đầu, chỉ hỏi `status`, thì như tìm trong danh bạ mà chỉ biết tên. Bỏ cột giữa thì chỉ phần `customer_id` có ích. Vì vậy cột so bằng đứng trước, cột sắp xếp hay lấy theo khoảng đứng sau cùng.

Trong InnoDB, bảng cũng là một cây như vậy, sắp theo khoá chính, và index nào cũng chép kèm khoá chính. UUID v4 vừa dài vừa ngẫu nhiên nên làm mọi index phình ra. Số tăng dần thì gọn hơn.

Mỗi index là thêm việc cho từng lần ghi, nên đừng tạo sẵn cho mọi cột. Có `(a, b)` rồi thì `(a)` là thừa.

## Có index mà vẫn đọc cả bảng

```sql
-- Sargable: so cột "trơn" với khoảng nửa mở
SELECT * FROM orders
WHERE created_at >= '2026-01-10' AND created_at < '2026-01-11';  -- type: range, rows: 1440
-- DATE(created_at) = '2026-01-10'                                 -- type: ALL, rows: 50170
```

Hai cách hỏi cùng một ngày. Cách dưới bọc cột trong hàm, mà index sắp theo `created_at` chứ không theo kết quả của `DATE`, nên phải đọc hết 50.170 dòng. So cột chữ với một con số cũng vậy, database ngầm đổi kiểu từng dòng.

Hai chú thích bên phải lấy từ `EXPLAIN`. Ở MySQL, xem `type` trước (`ALL` là đọc cả bảng), rồi `key_len` để biết dùng được mấy cột của index, rồi `Extra` xem có `Using filesort` không. `EXPLAIN` chỉ ước lượng, `EXPLAIN ANALYZE` mới chạy thật. Hai con số lệch xa nhau thì chạy `ANALYZE TABLE` để cập nhật thống kê. Và đo trên bảng cỡ production, vì với 10 dòng thì cách nào cũng nhanh.

## Trang 2.000

`OFFSET 40000` không nhảy tới dòng 40.000. Database đọc đủ 40.000 dòng, vứt đi, rồi lấy 20 dòng tiếp theo. Thay vào đó, nhớ dòng cuối của trang trước:

```sql
-- Keyset: nhanh đều ở mọi trang, cần index (created_at, id)
SELECT id, total, created_at FROM orders
WHERE (created_at, id) < (:lastCreatedAt, :lastId)
ORDER BY created_at DESC, id DESC
LIMIT 20;
```

`id` có mặt vì hai đơn có thể cùng một thời điểm. Trên PostgreSQL câu này đi thẳng tới chỗ cần đọc. Trên MySQL hãy xem `EXPLAIN`, vì optimizer không phải lúc nào cũng dùng hết index với cách so theo cặp; tài liệu MySQL khuyên viết tách ra thành `created_at < ? OR (created_at = ? AND id < ?)`. Cách này mất khả năng nhảy tới một trang bất kỳ, nên trang quản trị ít dữ liệu vẫn dùng `OFFSET` được.

## Xoá rồi mà email vẫn còn

Khách xoá tài khoản, hệ thống chỉ ghi `deleted_at`. Dòng cũ còn nguyên, và `UNIQUE(email)` vẫn tính nó. Để ràng buộc chỉ nhìn những tài khoản đang sống:

```sql
-- Soft delete vẫn cấm hai tài khoản đang hoạt động trùng email (MySQL)
ALTER TABLE account
  ADD active_email VARCHAR(255) AS (CASE WHEN deleted_at IS NULL THEN email END) STORED,
  ADD UNIQUE (active_email);
-- PostgreSQL: CREATE UNIQUE INDEX ON account (email) WHERE deleted_at IS NULL;
```

Xoá mềm còn bắt mọi câu truy vấn nhớ thêm `deleted_at IS NULL`; với Hibernate thì `@SQLRestriction` nhớ hộ. Mình chỉ dùng nó khi thật sự có người cần khôi phục. Dữ liệu mà luật bắt xoá thì phải xoá thật.

## Bài tập

### Bài 1: Index trên status đã đủ chưa

Câu này chậm, `EXPLAIN` ghi `type: ALL` và `Using where; Using filesort`. AI đề nghị thêm index trên `status`. Bạn duyệt không?

```sql
SELECT id, total, created_at FROM orders
WHERE status = 'PAID' ORDER BY created_at DESC LIMIT 50;
```

::::deep[Lời giải Bài 1]
Chưa đủ. Index `(status)` tìm ra các đơn `PAID`, nhưng chúng không nằm theo ngày, nên database vẫn phải lấy hết ra rồi sắp mới biết 50 đơn nào mới nhất.

Dùng `(status, created_at)`: nhảy tới `PAID`, đọc ngược từ ngày mới nhất, đủ 50 dòng thì dừng. `EXPLAIN` mất `Using filesort` và có thêm `Backward index scan`. Thêm `total` vào cuối index thì khỏi quay về bảng lấy tổng tiền, gọi là covering index. Mình chỉ làm vậy khi câu này chạy rất nhiều.
::::

### Bài 2: Cache cả 2.000 trang

`GET /orders?page=2000&size=20` mất 4 giây. AI đề nghị cache từng trang. Bạn đề nghị gì, và làm sao với những client đang dùng API cũ?

::::deep[Lời giải Bài 2]
Trang sâu hiếm khi được mở lại, mà có đơn mới là mọi trang xô đi một dòng, nên cache gần như không trúng lần nào.

Mở API mới `GET /orders?size=20&cursor=...`. Cursor là `created_at` và `id` của dòng cuối, mã hoá lại để client không tự chế. Server giải mã, chạy câu keyset ở trên, trả `items` kèm `next_cursor`, hết dữ liệu thì `next_cursor` là null.

API cũ giữ thêm một thời gian và giới hạn số trang tối đa, vì có người đang cần nút "tới trang 7", thứ mà cursor không làm được.
::::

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
