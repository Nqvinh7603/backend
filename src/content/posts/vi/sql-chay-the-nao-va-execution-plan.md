---
title: "SQL chạy thế nào và cách đọc execution plan PostgreSQL"
description: "Một câu SQL đi qua parser, planner, executor ra sao; thứ tự logic của mệnh đề; EXPLAIN ANALYZE và BUFFERS; các kiểu scan; đọc cost, rows, loops; tìm query chậm bằng pg_stat_statements."
date: 2026-11-18
area: database
level: mid
kind: concept
series: backend-advanced
tags: [execution-plan, explain-analyze, query-planner, index-only-scan, bitmap-scan, pg-stat-statements]
---

> Cụm bài **Tối ưu truy vấn**: **1. SQL chạy thế nào và đọc execution plan** · [2. Lab index PostgreSQL trên dataset hãng bay](/posts/explain-analyze-postgres-thuc-hanh) · [3. Thuật toán JOIN và partition](/posts/join-algorithm-va-partition)

Một câu SQL đúng có thể chạy 0,5 ms hoặc 900 ms tuỳ vào **cách database quyết định thực thi nó**, và quyết định đó nằm trong execution plan. Bài này giúp bạn đọc plan PostgreSQL, tìm node tốn nhất và chọn câu đáng tối ưu. Nên đọc trước [Index, EXPLAIN, N+1 và phân trang](/posts/database-phan-3) (B+tree, covering, sargable, `EXPLAIN` của MySQL); cụm này dùng **PostgreSQL 16**.

:::summary
- Planner chọn plan rẻ nhất theo **ước lượng số dòng** từ statistics. Statistics cũ thì plan tệ.
- Thứ tự logic: FROM → ON → WHERE → GROUP BY → HAVING → SELECT → DISTINCT → ORDER BY → LIMIT. Plan là thứ tự vật lý.
- `EXPLAIN` chỉ ước lượng; `EXPLAIN (ANALYZE, BUFFERS)` **chạy thật**, kể cả `DELETE`.
- Bốn kiểu scan: Seq (cần phần lớn bảng), Index (ít dòng), Index Only (khỏi đọc bảng nếu đã VACUUM), Bitmap (lượng dòng vừa).
- Đọc plan từ trong ra ngoài. Bẫy số 1: `actual time` và `rows` là số của **một** vòng lặp, phải nhân với `loops`.
- `rows` ước lượng lệch thực tế trên 10 lần là tín hiệu quan trọng nhất.
- Chọn câu để tối ưu theo **tổng thời gian** (`pg_stat_statements`), không theo câu chậm nhất một lần.

**Hình dung:** planner như app bản đồ: nó chọn đường theo dữ liệu giao thông đã lưu (statistics), và execution plan là lộ trình nó chọn. Dữ liệu giao thông cũ thì nó dẫn bạn vào đường kẹt.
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

## 1. Tối ưu truy vấn có hai hướng

**Ý chính:** trực tiếp là đổi query hoặc index; gián tiếp là đổi dữ liệu hoặc cách truy cập.

| Hướng | Gồm | Cái giá |
| --- | --- | --- |
| Trực tiếp | Viết lại query, thêm index | Mỗi index làm chậm ghi, tốn dung lượng |
| Gián tiếp | Archive, partition, cache, read replica, chống phân mảnh (`VACUUM`, `OPTIMIZE TABLE`) | Đổi kiến trúc, thêm thành phần vận hành |

:::tradeoff[Tối ưu trực tiếp trước, gián tiếp sau]{level=mid}
Đo bằng `EXPLAIN ANALYZE`; chỉ sang gián tiếp khi plan đã tốt mà vẫn chậm vì dữ liệu hay tải quá lớn.
:::

::::deep[Vì sao trực tiếp đi trước]
- Trực tiếp: phạm vi nhỏ, dễ đo, dễ rollback, thường chỉ là một migration.
- Gián tiếp còn gồm denormalize; thêm thành phần phải vận hành. Nó giải quyết được khi chính lượng dữ liệu là vấn đề, nhưng thường kéo theo bài toán nhất quán dữ liệu.
::::

## 2. Một câu SQL đi qua những bước nào

**Ý chính:** planner là nơi quyết định câu SQL nhanh hay chậm.

```mermaid
flowchart LR
  C["Client / JDBC"] --> N["Connection<br/>protocol, auth"]
  N --> P["Parser<br/>text → parse tree"]
  P --> A["Analyzer + Rewriter<br/>kiểm bảng/cột, mở view"]
  A --> O["Planner<br/>sinh và chấm điểm plan"]
  O --> E["Executor<br/>chạy cây plan"]
  E --> S["Access methods<br/>heap, B-tree, GIN"]
  S --> B["Buffer manager<br/>shared_buffers ↔ đĩa"]
  E -.-> T["Transaction / lock<br/>MVCC, WAL"]
```

- **Connection**: mỗi kết nối một **process**, nên luôn cần pool.
- **Planner**: ước lượng chi phí từ **statistics**, chọn plan rẻ nhất.
- **Executor** chạy cây plan kiểu "kéo"; page 8 KB đọc từ `shared_buffers`, thiếu thì từ đĩa.
- Bảng PostgreSQL là **heap**, index trỏ về bằng TID; InnoDB lưu bảng **trong clustered index theo PK**.

::::deep[Chi tiết từng bước và MySQL]
- Mở kết nối rất đắt vì mỗi kết nối là một process: pool bằng HikariCP phía Spring Boot, PgBouncer phía database.
- Parser kiểm cú pháp, ra parse tree; Analyzer/Rewriter tra catalog, mở view, áp row-level security. Executor: node cha xin dòng từ node con. Heap: dòng không theo thứ tự, TID là địa chỉ dòng. Planner liệt kê các cách chạy: chọn scan kiểu gì, join thứ tự nào, thuật toán nào; các plan bị loại bạn không bao giờ thấy.
- `shared_buffers` là vùng cache của PostgreSQL. Ghi đi qua WAL (log ghi trước khi ghi dữ liệu); MVCC (giữ nhiều phiên bản của một dòng) và lock manager giữ ACID.
- InnoDB: secondary index chứa giá trị PK.
- MySQL cùng ý tưởng nhưng tách **server layer** (connector → parser → preprocessor → optimizer → executor) khỏi **storage engine** (InnoDB...).

:::pitfall[MySQL 8.0 đã bỏ hẳn query cache]{level=mid}
Nhiều sơ đồ kiến trúc MySQL cũ vẽ bước "query cache" trước parser: câu SQL giống hệt câu đã chạy thì trả kết quả có sẵn.

- Tính năng này deprecated từ 5.7.20 và **bị xoá ở MySQL 8.0**.
- Lý do: mọi thao tác ghi vào bảng đều xoá cache của bảng đó, và mutex toàn cục của nó thành nút cổ chai khi nhiều core.
- Đừng trả lời phỏng vấn rằng "MySQL tự cache kết quả query". Thứ MySQL vẫn cache là **page dữ liệu** trong buffer pool.
- Muốn cache kết quả thì làm ở ứng dụng (Redis, Caffeine) với chiến lược invalidation rõ ràng.
:::
::::

## 3. Thứ tự logic của các mệnh đề

**Ý chính:** về logic `FROM` chạy đầu, `SELECT` gần cuối; plan là thứ tự vật lý, planner được đổi miễn kết quả giống hệt.

```mermaid
flowchart LR
  F["FROM / JOIN"] --> ON["ON"] --> W["WHERE"] --> G["GROUP BY"] --> H["HAVING"] --> S["SELECT"] --> D["DISTINCT"] --> O["ORDER BY"] --> L["LIMIT"]
```

| Hệ quả | Vì sao |
| --- | --- |
| Alias của `SELECT` **không dùng được trong `WHERE`**, được ở `ORDER BY` | `SELECT` chưa chạy |
| `WHERE` lọc dòng, `HAVING` lọc nhóm | Trước và sau khi gom nhóm |
| `ORDER BY ... LIMIT 10` phải sort trước khi cắt | `LIMIT` chạy cuối |

:::pitfall[Đặt điều kiện lọc dòng vào HAVING làm database gom nhóm thừa]{level=junior}
Lọc cột thường ở `HAVING` thì cả 3,1 triệu vé bị gom nhóm rồi mới bỏ; đặt ở `WHERE`, để `HAVING` cho điều kiện như `count(*) > 3`.
:::

::::deep[Planner đổi thứ tự vật lý và ví dụ HAVING]
- Planner được đẩy điều kiện xuống lúc scan, đổi thứ tự join, dùng index để khỏi sort.
- `SELECT book_ref, count(*) FROM tickets GROUP BY book_ref HAVING book_ref LIKE 'A%'` vẫn đúng kết quả nhưng gom nhóm thừa.
- PostgreSQL thường tự đẩy điều kiện không chứa hàm tổng hợp xuống dưới, nhưng không phải database nào, câu nào cũng được.
::::

## 4. Planner chọn plan dựa vào đâu

**Ý chính:** chi phí = đơn giá × số dòng; số dòng lấy từ statistics, nên statistics sai thì plan sai.

| Đơn giá | Mặc định | Ý nghĩa |
| --- | --- | --- |
| `seq_page_cost` | 1 | đọc một page tuần tự |
| `random_page_cost` | 4 | đọc một page ngẫu nhiên |
| `cpu_tuple_cost` | 0.01 | xử lý một dòng (còn vài đơn giá CPU nhỏ hơn) |

`ANALYZE` (hoặc autovacuum) ghi statistics vào `pg_stats`: `n_distinct`, MCV, histogram, `correlation`.

:::pitfall[Statistics cũ làm planner chọn plan tệ]{level=mid}
Sau import lớn, planner tin bảng có 1.000 dòng trong khi thực tế 5 triệu và chọn nested loop hàng triệu vòng. Chạy `ANALYZE ten_bang` cuối mọi job load lớn.
:::

::::deep[pg_stats, sửa ước lượng và random_page_cost trên SSD]
- PostgreSQL dùng cost-based optimizer; đơn giá tính bằng đơn vị trừu tượng. Autovacuum là tiến trình dọn dẹp tự động.
- `n_distinct`: số giá trị khác nhau. MCV: các giá trị phổ biến nhất. Histogram: phân bố các giá trị còn lại. `correlation`: thứ tự vật lý của dòng khớp thứ tự giá trị đến đâu.
- Statistics cũ xảy ra sau import hàng triệu dòng hoặc xoá hàng loạt, khi autovacuum chưa kịp `ANALYZE`. Nested loop: với mỗi dòng bên này, tra một lần bên kia. Dấu hiệu: `rows=` ước lượng lệch thực tế hàng chục, hàng trăm lần.
- Cột phân bố lệch: tăng statistics target (`ALTER TABLE ... ALTER COLUMN ... SET STATISTICS 1000`).
- Hai cột tương quan (ví dụ `city` và `zip_code`): `CREATE STATISTICS`, vì mặc định planner coi các cột độc lập và nhân xác suất.

```sql
SELECT attname, n_distinct, correlation FROM pg_stats
WHERE tablename = 'bookings0' AND attname = 'book_date';
-- n_distinct = -1 (mọi giá trị khác nhau), correlation ≈ -0.007
```

`correlation` gần 0 nghĩa là các dòng có `book_date` liền nhau nằm rải rác trên đĩa, đi theo index sẽ nhảy page liên tục. Đó là lý do ở [bài 2](/posts/explain-analyze-postgres-thuc-hanh), truy vấn một năm dữ liệu chọn Seq Scan.

:::tradeoff[Hạ random_page_cost trên SSD]{level=senior}
- Mặc định `random_page_cost = 4` giả định đọc ngẫu nhiên đắt gấp 4 lần đọc tuần tự, hợp với ổ quay. Trên SSD/NVMe và khi dữ liệu nóng nằm trong RAM, nhiều hệ thống đặt **1.1–1.5**.
- Lợi: planner dám chọn index scan cho các range vừa phải thay vì seq scan.
- Hại: đặt quá thấp khi dữ liệu không nằm trong cache khiến planner chọn index cho range lớn; ở bài 2, ép index scan cho 94% bảng chậm hơn seq scan khoảng **7,5 lần**.
- Đổi ở mức database hoặc role và đo lại các query chính trước/sau. Không đổi tham số planner để "chữa" một câu đơn lẻ.
:::
::::

## 5. EXPLAIN và các option

**Ý chính:** `EXPLAIN` in plan dự kiến; `ANALYZE` chạy thật có số đo; `BUFFERS` cho biết bao nhiêu page từ cache, bao nhiêu từ đĩa.

```sql
EXPLAIN SELECT ...;                                 -- chỉ ước lượng, không chạy
EXPLAIN (ANALYZE) SELECT ...;                       -- chạy thật, có thời gian, số dòng, số vòng lặp
EXPLAIN (ANALYZE, BUFFERS) SELECT ...;              -- thêm số page đọc từ cache (hit) và từ OS/đĩa (read)
EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT ...; -- trường có tên, đưa vào tool như explain.dalibo.com
```

Plan trong bài là output thật trên dataset hãng bay (2,1 triệu `bookings`, 3,1 triệu `tickets`); nhớ tỉ lệ, không nhớ thời gian.

:::pitfall[EXPLAIN ANALYZE chạy thật câu lệnh, kể cả UPDATE và DELETE]{level=mid}
`EXPLAIN ANALYZE DELETE FROM bookings WHERE book_date < '2017-01-01'` **xoá dữ liệu thật**; bọc trong transaction rồi rollback:

```sql
BEGIN;
EXPLAIN (ANALYZE, BUFFERS) DELETE FROM bookings WHERE book_date < '2017-01-01';
ROLLBACK;
```
:::

::::deep[Option của EXPLAIN, rollback vẫn tốn gì, generic plan]
- `FORMAT YAML/JSON` dễ đọc cho người mới vì mỗi con số có tên trường (`Startup Cost`, `Plan Rows`, `Actual Loops`...).
- Từ PostgreSQL 18, `EXPLAIN ANALYZE` tự kèm `BUFFERS`.
- Với plan hàng triệu dòng, `TIMING OFF` giảm overhead đo giờ mà vẫn giữ số dòng.
- Dataset chạy trong Docker, cách tạo ở [bài 2](/posts/explain-analyze-postgres-thuc-hanh); thời gian trên máy bạn sẽ khác.
- Dù rollback, câu lệnh vẫn giữ lock lúc chạy, sinh WAL và dead tuple (dòng chết chờ dọn), trigger vẫn chạy. Trên production, làm với bản sao dữ liệu hoặc lúc thấp điểm.

:::til[Prepared statement có thể đổi sang generic plan sau 5 lần chạy]{level=senior}
- JDBC driver của PostgreSQL chuyển `PreparedStatement` sang server-side prepare sau `prepareThreshold` lần (mặc định 5).
- Phía server, sau 5 lần dùng custom plan (tính theo giá trị tham số cụ thể), PostgreSQL có thể chuyển sang **generic plan** dùng chung cho mọi giá trị, nếu thấy chi phí trung bình không tệ hơn.
- Với dữ liệu lệch (một `status` chiếm 95% bảng), generic plan có thể thảm hoạ cho giá trị phổ biến.
- Triệu chứng: query nhanh lúc đầu rồi đột nhiên chậm dù không ai đổi gì.
- Kiểm bằng `PREPARE` + `EXPLAIN EXECUTE`. Xử lý bằng `plan_cache_mode = force_custom_plan` cho role hoặc session liên quan.
:::
::::

## 6. Các kiểu scan

**Ý chính:** cần phần lớn bảng thì Seq Scan rẻ nhất, ít dòng thì Index Scan, lượng vừa thì Bitmap.

| Kiểu scan | Hợp khi | Cái giá | Đo trên dataset |
| --- | --- | --- | --- |
| Seq Scan / Parallel Seq Scan | Cần phần lớn bảng, bảng nhỏ | Đọc cả bảng dù chỉ cần 1 dòng | Tìm 1 vé không index: gần 30.000 page, 98 ms |
| Index Scan | Ít dòng, cần thứ tự index | Mỗi dòng một lần đọc ngẫu nhiên | Cùng việc đó: 4 page, khoảng 0,5 ms |
| Index Only Scan | Covering index, bảng đã VACUUM | Vẫn đọc heap nếu page chưa all-visible | |
| Bitmap Index Scan + Bitmap Heap Scan | Lượng dòng vừa, kết hợp nhiều index (`BitmapAnd`/`BitmapOr`) | Mất thứ tự index, `ORDER BY` phải sort lại | 5.404 booking một ngày: 4.458 page, 17 ms |

`Index Cond` dùng để đi trong index; `Filter` kiểm sau khi đã lấy dòng.

:::pitfall[Index Only Scan vẫn đọc heap nếu visibility map chưa được cập nhật]{level=senior}
Thấy `Index Only Scan` chưa chắc khỏi chạm bảng: nhìn `Heap Fetches`; trên `bookings0`, 1.820 page sau update, 58 page sau `VACUUM`.
:::

::::deep[Cách từng scan chạy, visibility map và output thật]
- Seq Scan đọc mọi page theo thứ tự vật lý, kiểm điều kiện từng dòng; bảng lớn thì chia cho nhiều worker. Nó không xấu: đọc tuần tự, không nhảy qua lại giữa index và bảng.
- Index Scan đi xuống B-tree, với **mỗi** entry khớp nhảy sang heap lấy dòng; 4 page là ba tầng B-tree + một page heap.
- Index Only Scan trả kết quả từ index khi index chứa đủ mọi cột cần.
- Bitmap đánh dấu các page heap có thể chứa dòng khớp vào bitmap, rồi đọc **theo thứ tự vật lý**, mỗi page một lần.
- Index của PostgreSQL không lưu thông tin MVCC, nên executor phải hỏi **visibility map** (bản đồ ghi page nào mọi transaction đều thấy hết, gọi là all-visible). Page chưa all-visible thì vẫn đọc heap, đếm ở `Heap Fetches`.
- `VACUUM` là thứ đánh dấu page all-visible; sau `VACUUM` nhanh gần 10 lần. Bảng ghi nhiều mà dựa vào covering index thì chỉnh autovacuum riêng: `autovacuum_vacuum_scale_factor` nhỏ lại; PostgreSQL 13+ có `autovacuum_vacuum_insert_scale_factor` cho bảng chủ yếu insert.

**Seq Scan**: tìm một vé trên bảng không có index. 1.033.333 dòng bị bỏ × 3 tiến trình = 3,1 triệu dòng.

```text
Gather  (cost=1000.00..46777.93 rows=1 width=46) (actual time=97.307..97.876 rows=0 loops=1)
  Workers Launched: 2
  Buffers: shared hit=2080 read=27552
  ->  Parallel Seq Scan on tickets0  (cost=0.00..45777.83 rows=1 width=46) (actual time=93.640..93.640 rows=0 loops=3)
        Filter: (ticket_no = '0005435703703'::bpchar)
        Rows Removed by Filter: 1033333
```

**Index Scan**: bốn page thay vì 30.000.

```text
Index Scan using tickets0_ticket_no_idx on tickets0  (cost=0.43..8.45 rows=1 width=46) (actual time=0.517..0.518 rows=1 loops=1)
  Index Cond: (ticket_no = '0005434508964'::bpchar)
  Buffers: shared hit=1 read=3
```

**Index Only Scan**: update 5.404 dòng của một ngày rồi chạy cùng một câu trước và sau `VACUUM`.

```text
-- Ngay sau UPDATE
Index Only Scan using bookings0_date_ref_amount on bookings0 (actual time=0.016..2.334 rows=881 loops=1)
  Heap Fetches: 1762
  Buffers: shared hit=1820
-- Sau VACUUM bookings0
Index Only Scan using bookings0_date_ref_amount on bookings0 (actual time=0.015..0.242 rows=881 loops=1)
  Heap Fetches: 0
  Buffers: shared hit=58
```

**Bitmap Index Scan + Bitmap Heap Scan**: biến I/O ngẫu nhiên thành gần tuần tự.

```text
Bitmap Heap Scan on bookings0  (actual time=0.608..17.179 rows=5404 loops=1)
  Recheck Cond: ((book_date >= '2017-03-01') AND (book_date < '2017-03-02'))
  Heap Blocks: exact=4458
  ->  Bitmap Index Scan on bookings0_book_date_idx  (actual time=0.330..0.330 rows=5404 loops=1)
```

`Recheck Cond` cần vì khi bitmap vượt `work_mem` (bộ nhớ cho mỗi phép sort/hash) nó thành **lossy**: chỉ nhớ page chứ không nhớ dòng (`Heap Blocks: lossy=...`), nên phải kiểm lại điều kiện.
::::

## 7. Đọc một execution plan

**Ý chính:** node thụt sâu nhất chạy trước; đọc từ trong ra ngoài và nhân `actual time` với `loops` trước khi kết luận.

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT b.book_ref, t.ticket_no
FROM bookings b JOIN tickets t ON t.book_ref = b.book_ref
WHERE b.book_date >= '2017-03-01 10:00' AND b.book_date < '2017-03-01 10:10';
```

```text
Gather  (cost=1000.43..27693.57 rows=53 width=21) (actual time=1.280..54.726 rows=50 loops=1)
  Workers Launched: 2
  Buffers: shared hit=132 read=13394
  ->  Nested Loop  (cost=0.43..26688.27 rows=22 width=21) (actual time=5.045..48.992 rows=17 loops=3)
        ->  Parallel Seq Scan on bookings b  (cost=0.00..26501.00 rows=15 width=7) (actual time=4.967..48.562 rows=12 loops=3)
              Filter: ((book_date >= '2017-03-01 10:00') AND (book_date < '2017-03-01 10:10'))
              Rows Removed by Filter: 699988
              Buffers: shared hit=74 read=13302
        ->  Index Scan using tickets_book_ref_idx on tickets t  (cost=0.43..12.46 rows=2 width=21) (actual time=0.031..0.032 rows=1 loops=37)
              Index Cond: (book_ref = b.book_ref)
              Buffers: shared hit=58 read=92
Execution Time: 54.745 ms
```

| Node | Đọc ra |
| --- | --- |
| `Parallel Seq Scan on bookings` | `loops=3`, mỗi tiến trình bỏ ~700.000 dòng để tìm ~12; gần hết 13.400 page |
| `Index Scan on tickets` | Chạy **37 lần**, mỗi lần ~0,03 ms: đã ổn |
| `Nested Loop`, `Gather` | Ghép hai phía, gom kết quả từ worker |

Kết luận: thiếu index `bookings(book_date)`.

:::pitfall[actual time và rows trong plan là số của MỘT vòng lặp]{level=mid}
Không phải 0,032 ms mà ≈ 0,032 × 37 ≈ 1,2 ms; với `loops=100000`, "0,01 ms" là 1 giây.
:::

**Checklist:** node tốn nhất sau khi nhân `loops` · `rows` lệch trên 10 lần · `Filter` lẽ ra là `Index Cond` · `temp written`, `Heap Fetches` lớn.

::::deep[Giải thích checklist và bảng tra các trường]
- Node `Index Scan ... (actual time=0.031..0.032 rows=1 loops=37)` trả tổng ~37 dòng chứ không phải 1.
- Với mỗi node, hỏi: lấy dữ liệu bằng cách nào, ước lượng bao nhiêu dòng, thực tế bao nhiêu.
- Index trên `tickets.book_ref` làm phía `tickets` nhanh; `bookings` không có index trên `book_date`.
- Với node song song, `loops` gồm cả leader lẫn worker. explain.dalibo.com làm giúp phép nhân `loops`.
- `rows` lệch trên 10 lần ở node dưới thường giải thích vì sao node trên chọn sai thuật toán.
- Sort/Hash có `temp written` là tràn đĩa. Lần chạy thứ hai nhanh hẳn (`read` thành `hit`) thì câu hỏi thật là dữ liệu nóng có vừa RAM không.

| Trường | Ý nghĩa |
| --- | --- |
| `cost=0.43..8.45` | Startup cost (trước dòng đầu tiên; Sort có startup cao) .. total cost, **đã gồm node con** |
| `rows=` / `width=` ước lượng | Số dòng dự kiến mỗi lần chạy / số byte trung bình mỗi dòng |
| `actual time=a..b` | ms đến dòng đầu .. đến dòng cuối, **cho một vòng lặp** |
| `rows=` thực tế, `loops=` | Số dòng trung bình mỗi vòng / số lần node được chạy |
| `Rows Removed by Filter` | Dòng đọc lên rồi bỏ: đọc thừa, ứng viên cho index |
| `shared hit` / `read` | Page lấy từ `shared_buffers` / phải đọc từ OS hoặc đĩa |
| `temp read/written` | Sort/Hash vượt `work_mem` và tràn ra đĩa |
::::

## 8. Tìm câu query nào đáng tối ưu

**Ý chính:** xếp hạng theo **tổng thời gian**: câu 20 ms chạy 5.000 lần mỗi phút đáng sửa hơn câu 2 giây chạy mỗi ngày một lần.

```sql
-- postgresql.conf: shared_preload_libraries = 'pg_stat_statements' (cần restart)
CREATE EXTENSION IF NOT EXISTS pg_stat_statements;

SELECT left(query, 60) AS query, calls,
       round(total_exec_time::numeric, 1) AS total_ms,
       round(mean_exec_time::numeric, 2)  AS mean_ms,
       rows, shared_blks_read
FROM pg_stat_statements
ORDER BY total_exec_time DESC
LIMIT 10;
```

:::pitfall[Đừng tin SQL do ORM sinh ra khi chưa xem plan của nó]{level=mid}
`findByEmailIgnoreCase` sinh `lower(email) = lower(?)` và mất index trên `email`; lấy SQL thật rồi `EXPLAIN (ANALYZE, BUFFERS)` trên dữ liệu cỡ production.
:::

::::deep[Bẫy ORM khác và các nguồn tìm query chậm]
- `pg_stat_statements` gom thống kê theo câu lệnh đã chuẩn hoá (hằng số thành `$1`).
- Sửa `lower(email)` bằng expression index `lower(email)` hoặc kiểu `citext`.
- `@ManyToOne(fetch = EAGER)` kéo theo join thừa. `Page<T>` chạy thêm một câu `count(*)` cho mỗi trang; `Slice<T>` bỏ được câu count.
- Bật log SQL ở dev (logger `org.hibernate.SQL`) để lấy câu SQL kèm tham số; thêm test đếm số query cho luồng quan trọng.
- `log_min_duration_statement = 500ms` ghi log câu chậm kèm tham số.
- Extension `auto_explain` ghi luôn **plan** của câu chậm. Quý vì plan lúc sự cố có thể khác plan bạn chạy lại sau.
- MySQL có slow query log và `sys.statements_with_runtimes_in_95th_percentile`.
- Phía ứng dụng: APM/tracing, `hibernate.generate_statistics`, `hibernate.session.events.log.LOG_QUERIES_SLOWER_THAN_MS`, hoặc datasource-proxy để đếm query mỗi request.
::::

## 9. Case study: API chậm dần sau một đợt import

**Ý chính:** query chậm đột ngột sau đợt load dữ liệu mà không có deploy thì nghi statistics cũ trước.

| Giai đoạn | Chi tiết |
| --- | --- |
| Triệu chứng | p95 từ 40 ms lên 2,5 giây sau import 3 triệu booking |
| Manh mối | mean 3 ms lên 1.800 ms; `tickets` đoán `rows=1`, thực tế `rows=48000` |
| Gốc | Dữ liệu cũ ghi `'0000 000000'` cho khách không khai giấy tờ |
| Xử lý | `ANALYZE tickets`, placeholder thành `NULL`, `ANALYZE` cuối job import |

:::tradeoff[Sửa statistics, ép plan hay sửa dữ liệu khi planner ước lượng sai]{level=senior}
`ANALYZE` là phản xạ đầu; ép plan chỉ là thuốc giảm đau; sửa dữ liệu hoặc query mới làm vấn đề không quay lại.
:::

::::deep[Diễn biến điều tra và so sánh các cách chữa]
API "lịch sử đặt chỗ của khách", số liệu từ `pg_stat_statements`, có cảnh báo sau khi sửa. Kịch bản minh hoạ dựa trên một kiểu sự cố hay gặp. p95: 95% request nhanh hơn mức này. Ràng buộc: không downtime, sửa trong ngày.

- Câu đứng đầu theo tổng thời gian: `... WHERE t.passenger_id = $1 ORDER BY b.book_date DESC LIMIT 20`. Plan lấy từ `auto_explain`.
- Tin chỉ có 1 dòng, planner chọn nested loop rồi sort; thực tế 48.000 vòng lặp.
- `pg_stat_user_tables.last_autoanalyze` của `tickets` có từ trước đợt import.
- Ép plan (tắt nested loop, hint) tác dụng tức thì nhưng ảnh hưởng mọi câu khác và che giấu vấn đề dữ liệu. Thêm index mới chưa chắc được chọn khi ước lượng vẫn sai.
- Đội chọn: (1) `ANALYZE tickets` ngay, vài giây, không chặn ghi; (2) migration đổi placeholder thành `NULL`; (3) thêm `ANALYZE` cuối job import; (4) cảnh báo khi `mean_exec_time` của top query tăng gấp 3 so với tuần trước.

| Cách | Khi nào, cái giá |
| --- | --- |
| **`ANALYZE`** | Rẻ, an toàn, khi `rows` lệch xa sau batch load. Không sửa được ước lượng sai do tương quan cột hay giá trị lệch cực đoan |
| **`CREATE STATISTICS` / tăng statistics target** | Sửa ước lượng cho cột tương quan hoặc lệch; `ANALYZE` chậm hơn một chút |
| **Ép plan** (`enable_nestloop = off`, `pg_hint_plan`, hint MySQL) | Tạm thời, thành nợ kỹ thuật khi dữ liệu đổi |
| **Sửa dữ liệu hoặc query** (bỏ placeholder, tách đường đi cho giá trị "nóng") | Tốn công nhất, nhưng là cách duy nhất làm vấn đề không quay lại |
::::

## Bài tập

### Bài 1: Đọc plan nested loop

**Đề:** với plan ở mục 7, node nào tốn nhất, tổng thời gian của `Index Scan on tickets` là bao nhiêu, và khi thêm index `bookings(book_date)` thì plan nhiều khả năng đổi thế nào?

::::deep[Lời giải Bài 1]
- Tốn nhất là `Parallel Seq Scan on bookings` (~48,5 ms mỗi tiến trình, 13.302 page).
- `Index Scan on tickets` tốn khoảng 0,032 × 37 ≈ 1,2 ms.
- Có index `book_date` thì phía `bookings` thành Index Scan vài page cho ~37 dòng, `Gather` biến mất vì không cần song song, và tổng thời gian xuống dưới 1 ms.
- Phía `tickets` vẫn là Index Scan bên trong nested loop.
::::

### Bài 2: Tối ưu một câu query trong dự án của bạn

**Đề:** chọn một câu query thật trong dự án, tối ưu nó, trình bày giải pháp và giải thích vì sao nó nhanh hơn.

::::deep[Lời giải Bài 2: khung trình bày]
1. Câu SQL, tham số thật và tần suất gọi.
2. Plan trước khi sửa, đánh dấu node tốn nhất và chỗ ước lượng lệch.
3. Giả thuyết: thiếu index, không sargable (điều kiện không dùng được index), ước lượng sai, sort tràn đĩa.
4. Một thay đổi mỗi lần.
5. Plan sau khi sửa với cùng tham số, so `Execution Time` và `Buffers`.
6. Cái giá: dung lượng index, tốc độ ghi, câu khác có bị đổi plan không.
::::

## Ghi nhớ

- [ ] Kể được các bước một câu SQL đi qua và planner dựa vào statistics để chọn plan.
- [ ] Giải thích được vì sao alias của `SELECT` không dùng được trong `WHERE`.
- [ ] Biết khi nào planner chọn Seq Scan, Index Scan, Index Only Scan, Bitmap Heap Scan.
- [ ] `Heap Fetches` cao ở Index Only Scan là dấu hiệu thiếu VACUUM.
- [ ] Đọc plan: nhân `loops`, so `rows` ước lượng với thực tế.
- [ ] Query chậm sau đợt import: `ANALYZE` trước, không ép plan.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| execution plan | /ˌeksɪˈkjuːʃn plæn/ | kế hoạch thực thi | "The execution plan shows a sequential scan on a two-million-row table." |
| query planner | /ˈkwɪəri ˈplænə/ | bộ lập kế hoạch truy vấn | "The planner picked a nested loop because it expected a single row." |
| sequential scan | /sɪˈkwenʃl skæn/ | quét tuần tự toàn bảng | "For ninety percent of the table a sequential scan is actually cheaper." |
| index-only scan | /ˈɪndeks ˈəʊnli skæn/ | quét chỉ trên index | "It's an index-only scan, but heap fetches are high because the table hasn't been vacuumed." |
| visibility map | /ˌvɪzəˈbɪləti mæp/ | bản đồ page đã hiển thị với mọi transaction | "The visibility map tells Postgres which heap pages it can skip." |
| bitmap heap scan | /ˈbɪtmæp hiːp skæn/ | đọc heap theo bitmap page | "A bitmap heap scan turns random reads into mostly sequential ones." |
| spill to disk | /spɪl tə dɪsk/ | tràn ra đĩa | "The sort spilled to disk because it exceeded work_mem." |
| generic plan | /dʒəˈnerɪk plæn/ | plan dùng chung cho mọi tham số | "After five executions the prepared statement switched to a generic plan." |
