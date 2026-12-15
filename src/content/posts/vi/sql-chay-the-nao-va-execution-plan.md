---
title: "SQL chạy thế nào và cách đọc execution plan PostgreSQL"
description: "Một câu SQL đi qua parser, planner, executor ra sao; thứ tự logic của mệnh đề; EXPLAIN ANALYZE và BUFFERS; các kiểu scan; đọc cost, rows, loops; tìm query chậm bằng pg_stat_statements."
date: 2026-11-18
area: database
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [execution-plan, explain-analyze, query-planner, index-only-scan, bitmap-scan, pg-stat-statements]
---

> Cụm bài **Tối ưu truy vấn**: **1. SQL chạy thế nào và đọc execution plan** · [2. Lab index PostgreSQL trên dataset hãng bay](/posts/explain-analyze-postgres-thuc-hanh) · [3. Thuật toán JOIN và partition](/posts/join-algorithm-va-partition)

Một câu SQL đúng có thể chạy 0,5 ms hoặc 900 ms tuỳ vào **cách database quyết định thực thi nó**, và quyết định đó nằm trong execution plan. Bài này giúp bạn đọc plan PostgreSQL, tìm node tốn nhất và chọn câu đáng tối ưu. Nên đọc trước [Index, EXPLAIN, N+1 và phân trang](/posts/database-phan-3) (B+tree, covering, sargable, `EXPLAIN` của MySQL); cụm này dùng **PostgreSQL 16**.

:::summary
```mermaid
flowchart LR
  P["Parser"] --> A["Analyzer"] --> O["Planner<br/>dựa vào statistics"]
  O --> E["Executor<br/>chạy cây plan"]
  S["ANALYZE → pg_stats"] -.-> O
```

- **Planner** chọn plan rẻ nhất theo **ước lượng số dòng** từ statistics. Statistics cũ thì plan tệ.
- `EXPLAIN` chỉ ước lượng; `EXPLAIN (ANALYZE, BUFFERS)` **chạy thật**, kể cả `DELETE`.
- Seq Scan khi cần phần lớn bảng, Index Scan khi ít dòng, Bitmap khi lượng vừa.
- Đọc plan từ trong ra ngoài; `actual time` và `rows` là số của **một** vòng, phải nhân `loops`.
- Chọn câu để tối ưu theo **tổng thời gian** (`pg_stat_statements`), không theo câu chậm nhất một lần.

**Đọc tiếp nếu:** bạn hay đoán rồi thêm index khi SQL chậm.
:::

::::sheet
### Một câu SQL đi qua đâu
Câu SQL qua parser, analyzer rồi **planner**: nơi chọn cách chạy rẻ nhất theo **statistics** (số dòng ước lượng). Planner quyết định nhanh hay chậm.

```mermaid
flowchart TD
  C["Client, qua pool kết nối"] --> P["Parser: cú pháp"]
  P --> A["Analyzer: bảng, cột, view"]
  A --> O["Planner: chấm điểm plan"]
  O --> E["Executor: chạy cây plan"]
  E --> B["Buffer: shared_buffers, đĩa"]
```

### Thứ tự logic của mệnh đề
Về logic `FROM` chạy đầu, `SELECT` gần cuối; plan là **thứ tự vật lý**, planner được đổi miễn kết quả giống hệt.

- FROM → ON → WHERE → GROUP BY → HAVING
- → SELECT → DISTINCT → ORDER BY → LIMIT
- Alias ở `SELECT` không dùng được trong `WHERE`
- Lọc dòng ở `WHERE`, lọc nhóm ở `HAVING`

### EXPLAIN và các kiểu scan
`EXPLAIN` chỉ ước lượng; **`EXPLAIN (ANALYZE, BUFFERS)`** chạy thật, kể cả `DELETE`. Seq Scan không xấu khi cần phần lớn bảng.

| Scan | Hợp khi |
| --- | --- |
| Seq Scan | Cần phần lớn bảng, bảng nhỏ |
| Index Scan | Ít dòng, cần thứ tự index |
| Index Only Scan | Covering index, bảng đã VACUUM |
| Bitmap Heap Scan | Lượng dòng vừa |

### Đọc một plan
Đọc từ trong ra ngoài. `actual time` và `rows` là số của **một vòng lặp**: nhân với `loops` rồi mới so.

```text
Index Scan on tickets
  (actual time=0.031..0.032
   rows=1 loops=37)
-- thật: 0,032 × 37 ≈ 1,2 ms
```

### Chọn câu nào để tối ưu
Xếp hạng theo **tổng thời gian** trong `pg_stat_statements`: câu 20 ms chạy 5.000 lần/phút đáng sửa hơn câu 2 giây chạy mỗi ngày một lần.

| Khi ước lượng sai | Cách |
| --- | --- |
| Vừa import lớn | `ANALYZE` cầm máu |
| Cột tương quan | `CREATE STATISTICS` |
| Gốc là dữ liệu | Sửa dữ liệu hoặc query |

### Ghi nhớ
- `rows` ước lượng lệch thực tế trên 10 lần là tín hiệu số 1.
- Statistics cũ thì plan tệ: `ANALYZE` cuối job load.
- `Heap Fetches` cao ở Index Only Scan: thiếu VACUUM.
- Tối ưu trực tiếp (query, index) trước, gián tiếp sau.
### Điểm phỏng vấn
- EXPLAIN khác EXPLAIN ANALYZE? → Ước lượng so với chạy thật có số đo.
- Seq Scan luôn xấu? → Không, rẻ nhất khi cần phần lớn bảng.
- Có tắt `enable_seqscan` để ép index? → Không, sửa statistics hoặc dữ liệu.
### Lỗi thường gặp
- `EXPLAIN ANALYZE DELETE` xoá thật: bọc trong `BEGIN` ... `ROLLBACK`.
- Quên nhân `loops`: "0,01 ms" × 100.000 vòng là 1 giây.
- Tin SQL do ORM sinh mà chưa xem plan, như `lower(email)` mất index.
::::

::::lab
**Nhiệm vụ:** Viết sao kê tháng `GET /accounts/{id}/statement?month=2026-10` (Phase 1, `wallet-service`) rồi đọc `EXPLAIN ANALYZE` của nó.

**Tự viết:** câu SQL, endpoint, ghi chú từng plan · **Được nhờ agent:** seed, hàm in plan.

1. Viết query join `ledger_entry` với `transfer`: lọc `account_id`, `created_at` trong `[đầu tháng, đầu tháng sau)` giờ Việt Nam, `status = 'COMPLETED'`, `GROUP BY` ngày.
2. Gọi endpoint cho account 1: phải ra 31 ngày.
3. `EXPLAIN (ANALYZE, BUFFERS)` account 42 (86 dòng) và account 1 (9 740 dòng): ghi kiểu scan, join, rows ước lượng và thực tế.
4. Trên cùng connection `SET random_page_cost = 1.1`, EXPLAIN lại account 1; đo median mỗi biến thể.

### Kết quả phải thấy
```text
GET /accounts/1/statement?month=2026-10 -> [{"day":"2026-10-01","entries":283,"net":-14835.00},...
account 42:  Nested Loop  (cost=5.94..1043.29 rows=84 width=9) (actual time=0.100..1.832 rows=84 loops=1)
account 1:   Parallel Hash Join  (cost=9153.69..17233.37 rows=3834 width=9) (actual time=199.001..247.809 rows=2922 loops=3)
               ->  Parallel Seq Scan on transfer t  (cost=0.00..7278.72 rows=204218 width=8) (actual time=0.029..96.411 rows=163340 loops=3)
account 1, random_page_cost = 1.1:  Nested Loop  (cost=172.26..10859.21 rows=3834 width=9) (actual time=1.280..34.772 rows=2922 loops=3)
               ->  Index Scan using transfer_pkey on transfer t  (cost=0.42..1.15 rows=1 width=8) (actual time=0.005..0.005 rows=1 loops=9740)
statement account 1   range 178.14 ms | range + random_page_cost = 1.1  42.45 ms
```

### Thử phá
Lọc bằng `(created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN ...`: `Index Cond` chỉ còn `account_id = 1`, `Rows Removed by Filter: 30087`, planner đoán 204 dòng thay vì 3247, 42,45 ms thành 104,39 ms. Thêm: tắt autovacuum, bulk insert 100 000 transfer cho account 7, query trước `ANALYZE`: đoán `rows=95`, thực tế 100127, Nested Loop (222,66 ms); sau `ANALYZE` là Hash Join (154,78 ms).

### Agent hỏi lại bạn
- Vì sao account 42 chạy Nested Loop, account 1 chạy Hash Join?
- Hạ `random_page_cost` nói gì với planner?
- Buộc phải lọc theo ngày thì giữ index thế nào?
::::

## 1. Vấn đề

Sau đợt import 3 triệu booking, p95 của API "lịch sử đặt chỗ" từ **40 ms lên 2,5 giây**. Không ai deploy gì. Plan cho thấy planner đoán `rows=1`, thực tế `rows=48000`.

## 2. Ý chính

**Planner** liệt kê các cách chạy, chấm điểm bằng chi phí = đơn giá × số dòng ước lượng, chọn cách rẻ nhất. Số dòng lấy từ **statistics** (`pg_stats`) do `ANALYZE` hoặc autovacuum ghi. Ước lượng sai thì chọn sai.

| Kiểu scan | Dùng khi | Không hợp khi | Đo trên dataset hãng bay |
| --- | --- | --- | --- |
| **Seq Scan** | cần phần lớn bảng, bảng nhỏ | tìm một dòng trên bảng lớn | 1 vé không index: 30.000 page, 98 ms |
| **Index Scan** | ít dòng, cần thứ tự index | range lớn: mỗi dòng một lần đọc ngẫu nhiên | cùng việc đó: 4 page, 0,5 ms |
| **Index Only Scan** | index chứa đủ cột, bảng đã `VACUUM` | bảng ghi nhiều, chưa vacuum: vẫn đọc heap | |
| **Bitmap Heap Scan** | lượng dòng vừa, gộp nhiều index | cần giữ thứ tự index | 5.404 booking một ngày: 17 ms |

### 2.1 Đọc plan thế nào?

- Node **thụt sâu nhất chạy trước**. Đọc từ trong ra ngoài.
- `actual time=0.031..0.032 rows=1 loops=37` nghĩa là 37 vòng, tổng ≈ 1,2 ms và 37 dòng.
- `rows` ước lượng lệch thực tế **trên 10 lần** là tín hiệu quan trọng nhất.
- `Filter` kèm `Rows Removed by Filter` lớn: đọc thừa, ứng viên cho index. `Index Cond` mới là phần điều kiện dùng để đi trong index.
- `Heap Fetches` lớn ở Index Only Scan là thiếu `VACUUM`.

Thứ tự logic là FROM → WHERE → GROUP BY → HAVING → SELECT → ORDER BY → LIMIT, nên lọc dòng đặt ở `WHERE`, không ở `HAVING`.

## 3. Trong Java

```java
// Spring Data: findByEmailIgnoreCase(email)
// SQL sinh ra: ... WHERE lower(u.email) = lower(?)
//
// EXPLAIN (ANALYZE, BUFFERS) trên dữ liệu cỡ production:
//   Seq Scan on users (actual time=0.02..41.7 rows=1 loops=1)
//     Filter: (lower(email) = 'an@x.vn')
//     Rows Removed by Filter: 499999      -> index trên email không dùng được
//
// Sửa bằng migration:
//   CREATE INDEX users_lower_email_idx ON users (lower(email));
//   Index Scan using users_lower_email_idx (actual time=0.03..0.03 rows=1)
```

Ngôn ngữ khác: GORM, Prisma, SQLAlchemy đều in được SQL; plan đọc giống nhau.

::::deep[`EXPLAIN ANALYZE` cho câu ghi và prepared statement]
`EXPLAIN ANALYZE DELETE ...` **xoá thật**. Bọc trong transaction:

```sql
BEGIN;
EXPLAIN (ANALYZE, BUFFERS) DELETE FROM bookings WHERE book_date < '2017-01-01';
ROLLBACK;
```

Rollback vẫn tốn: giữ lock lúc chạy, sinh WAL và dead tuple. Trên production, làm với bản sao.

Prepared statement: sau 5 lần chạy, PostgreSQL có thể chuyển sang **generic plan** dùng chung cho mọi giá trị. Với dữ liệu lệch (một `status` chiếm 95% bảng), query đang nhanh bỗng chậm. Kiểm bằng `PREPARE` + `EXPLAIN EXECUTE`, xử lý bằng `plan_cache_mode = force_custom_plan` cho role liên quan.
::::

## 4. Làm việc với AI

**Giao cho AI:** đọc plan dài và chỉ ra node tốn nhất sau khi nhân `loops`; viết migration index; truy vấn `pg_stat_statements`.

**Tự kiểm trong code AI viết:**

- [ ] Kết luận dựa trên `EXPLAIN (ANALYZE, BUFFERS)` với dữ liệu cỡ thật, không trên bảng 100 dòng.
- [ ] Đã nhân `actual time` với `loops` trước khi nói node nào chậm.
- [ ] Không chạy `EXPLAIN ANALYZE` câu ghi ngoài `BEGIN ... ROLLBACK`.
- [ ] Job import lớn kết thúc bằng `ANALYZE ten_bang`.

## 5. Bài tập

### Bài 1: Đọc plan

```text
Nested Loop (actual time=5.0..49.0 rows=17 loops=3)
  -> Parallel Seq Scan on bookings b (actual time=4.9..48.5 rows=12 loops=3)
       Filter: (book_date >= '2017-03-01 10:00' AND book_date < '2017-03-01 10:10')
       Rows Removed by Filter: 700000
  -> Index Scan using tickets_book_ref_idx on tickets t (actual time=0.031..0.032 rows=1 loops=37)
```

AI nói "Index Scan on tickets chạy 37 lần nên là thủ phạm". Đúng không? Sửa gì?

::::deep[Lời giải Bài 1]
Sai. `Index Scan on tickets` tổng ≈ 0,032 × 37 ≈ **1,2 ms**: đã ổn. Thủ phạm là `Parallel Seq Scan on bookings`: mỗi tiến trình bỏ 700.000 dòng để tìm ~12, gần 48,5 ms.

Sửa: index `bookings(book_date)`. Phía `bookings` thành Index Scan vài page cho ~37 dòng, không cần song song nữa, tổng xuống dưới 1 ms.
::::

### Bài 2: Chậm sau đợt import

Không deploy, chỉ có job import 3 triệu dòng đêm qua. `mean_exec_time` của top query từ 3 ms lên 1.800 ms. Plan có `rows=1` ước lượng, `rows=48000` thực tế. AI đề xuất `SET enable_nestloop = off` cho cả database. Bạn làm gì?

::::deep[Lời giải Bài 2]
Nghi statistics cũ: kiểm `pg_stat_user_tables.last_autoanalyze` của bảng, có từ trước đợt import. Chạy `ANALYZE tickets` ngay (vài giây, không chặn ghi), xem lại plan.

Không ép plan cho cả database: nó đổi plan mọi câu khác và che vấn đề. Sửa gốc: thêm `ANALYZE` cuối job import; nếu giá trị lệch do dữ liệu (placeholder `'0000 000000'` cho khách không khai giấy tờ) thì đổi placeholder thành `NULL`.
::::

## Tóm tắt

- Planner chọn plan theo số dòng ước lượng; statistics cũ thì plan tệ.
- `EXPLAIN (ANALYZE, BUFFERS)` chạy thật; câu ghi thì bọc `BEGIN ... ROLLBACK`.
- Nhân `actual time` với `loops`; `rows` lệch trên 10 lần là manh mối chính.
- Chậm sau đợt import: `ANALYZE` trước, không ép plan.
- Tối ưu câu có tổng thời gian lớn nhất trong `pg_stat_statements`.

Đọc thêm: [Lab index PostgreSQL](/posts/explain-analyze-postgres-thuc-hanh).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| execution plan | /ˌeksɪˈkjuːʃn plæn/ | kế hoạch thực thi | "The execution plan shows a sequential scan on a two-million-row table." |
| query planner | /ˈkwɪəri ˈplænə/ | bộ lập kế hoạch truy vấn | "The planner picked a nested loop because it expected a single row." |
| sequential scan | /sɪˈkwenʃl skæn/ | quét tuần tự toàn bảng | "For ninety percent of the table a sequential scan is actually cheaper." |
| index-only scan | /ˈɪndeks ˈəʊnli skæn/ | quét chỉ trên index | "It's an index-only scan, but heap fetches are high because the table hasn't been vacuumed." |
| visibility map | /ˌvɪzəˈbɪləti mæp/ | bản đồ đánh dấu page mà mọi dòng đều hiển thị với mọi transaction | "The visibility map tells Postgres which heap pages it can skip." |
| bitmap heap scan | /ˈbɪtmæp hiːp skæn/ | đọc heap theo bitmap page | "A bitmap heap scan turns random reads into mostly sequential ones." |
| spill to disk | /spɪl tə dɪsk/ | tràn ra đĩa | "The sort spilled to disk because it exceeded work_mem." |
| generic plan | /dʒəˈnerɪk plæn/ | plan dùng chung cho mọi tham số | "After five executions the prepared statement switched to a generic plan." |
