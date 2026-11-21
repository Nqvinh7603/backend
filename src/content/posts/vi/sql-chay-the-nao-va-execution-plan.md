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

Một câu SQL đúng có thể chạy 0,5 ms hoặc 900 ms tuỳ vào **cách database quyết định thực thi nó**, và quyết định đó nằm trong execution plan. Đọc xong, bạn đọc được một plan PostgreSQL, tìm ra node tốn nhất và biết câu nào trên production đáng tối ưu. Nên đọc trước [Index, EXPLAIN, N+1 và phân trang](/posts/database-phan-3) (B+tree, clustered/secondary, composite, covering, sargable, `EXPLAIN` của MySQL); bài đó dùng MySQL, cụm này dùng **PostgreSQL 16**.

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

**Ý chính:** tối ưu trực tiếp là đổi query hoặc index; tối ưu gián tiếp là đổi dữ liệu hoặc cách truy cập. Luôn thử trực tiếp trước.

Hướng gián tiếp gồm: archive dữ liệu cũ, denormalize, partition, cache, read replica, chống phân mảnh (`VACUUM`, `OPTIMIZE TABLE`).

:::tradeoff[Tối ưu trực tiếp trước, gián tiếp sau]{level=mid}
- **Trực tiếp** (viết lại query, thêm index): phạm vi nhỏ, dễ đo, dễ rollback, thường chỉ là một migration. Cái giá: mỗi index làm chậm ghi và tốn dung lượng.
- **Gián tiếp** (archive, partition, cache, replica): giải quyết được khi chính lượng dữ liệu là vấn đề. Cái giá: đổi kiến trúc, thêm thành phần phải vận hành, thường kéo theo bài toán nhất quán dữ liệu.
- Quy tắc: thử trực tiếp trước và đo bằng `EXPLAIN ANALYZE`. Chỉ leo lên gián tiếp khi plan đã tốt mà vẫn chậm vì dữ liệu quá lớn hoặc tải quá cao.
:::

## 2. Một câu SQL đi qua những bước nào

**Ý chính:** câu SQL đi qua connection → parser → analyzer/rewriter → planner → executor → tầng lưu trữ. Planner là nơi quyết định nhanh hay chậm.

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

1. **Connection**: PostgreSQL tạo một **process** cho mỗi kết nối, nên mở kết nối rất đắt. Vì thế luôn cần pool (HikariCP phía Spring Boot, PgBouncer phía database).
2. **Parser** kiểm cú pháp, ra parse tree. **Analyzer/Rewriter** tra catalog xem bảng, cột, kiểu có tồn tại, thay view bằng định nghĩa của nó, áp row-level security.
3. **Planner** liệt kê các cách chạy (scan kiểu gì, join thứ tự nào, thuật toán nào), ước lượng chi phí từ **statistics** và chọn cách rẻ nhất. Các plan bị loại bạn không bao giờ thấy.
4. **Executor** chạy cây plan theo kiểu "kéo": node cha xin dòng từ node con.
5. **Access methods + buffer manager** đọc page 8 KB từ `shared_buffers` (vùng cache của PostgreSQL), thiếu thì đọc từ OS/đĩa. Ghi đi qua WAL (log ghi trước khi ghi dữ liệu); MVCC (giữ nhiều phiên bản của một dòng) và lock manager giữ ACID.

Khác biệt quan trọng khi đọc plan:

- PostgreSQL lưu bảng dạng **heap**: các dòng nằm không theo thứ tự, mọi index trỏ về heap bằng địa chỉ dòng (TID).
- InnoDB lưu bảng **trong clustered index theo PK**; secondary index chứa giá trị PK.

::::deep[MySQL: server layer, storage engine và query cache đã bị bỏ]
MySQL cùng ý tưởng nhưng tách **server layer** (connector → parser → preprocessor → optimizer → executor) khỏi **storage engine** (InnoDB...).

:::pitfall[MySQL 8.0 đã bỏ hẳn query cache]{level=mid}
Nhiều sơ đồ kiến trúc MySQL cũ vẽ bước "query cache" trước parser: câu SQL giống hệt câu đã chạy thì trả kết quả có sẵn.

- Tính năng này deprecated từ 5.7.20 và **bị xoá ở MySQL 8.0**.
- Lý do: mọi thao tác ghi vào bảng đều xoá cache của bảng đó, và mutex toàn cục của nó thành nút cổ chai khi nhiều core.
- Đừng trả lời phỏng vấn rằng "MySQL tự cache kết quả query". Thứ MySQL vẫn cache là **page dữ liệu** trong buffer pool.
- Muốn cache kết quả thì làm ở ứng dụng (Redis, Caffeine) với chiến lược invalidation rõ ràng.
:::
::::

## 3. Thứ tự logic của các mệnh đề

**Ý chính:** về mặt logic, `FROM` chạy đầu và `SELECT` chạy gần cuối. Đây không phải thứ tự vật lý: planner được đổi thứ tự, miễn kết quả giống hệt.

```mermaid
flowchart LR
  F["FROM / JOIN"] --> ON["ON"] --> W["WHERE"] --> G["GROUP BY"] --> H["HAVING"] --> S["SELECT"] --> D["DISTINCT"] --> O["ORDER BY"] --> L["LIMIT"]
```

- Alias đặt ở `SELECT` **không dùng được trong `WHERE`** vì lúc đó `SELECT` chưa chạy; dùng được ở `ORDER BY`.
- `WHERE` lọc dòng trước khi gom nhóm, `HAVING` lọc nhóm sau khi gom.
- `LIMIT` chạy cuối, nên `ORDER BY ... LIMIT 10` vẫn phải có thứ tự trước khi cắt.

Planner được đẩy điều kiện xuống lúc scan, đổi thứ tự join, dùng index để khỏi sort. Execution plan chính là thứ tự vật lý.

:::pitfall[Đặt điều kiện lọc dòng vào HAVING làm database gom nhóm thừa]{level=junior}
`SELECT book_ref, count(*) FROM tickets GROUP BY book_ref HAVING book_ref LIKE 'A%'` vẫn đúng kết quả. Nhưng theo thứ tự logic, toàn bộ 3,1 triệu vé được gom nhóm rồi mới bỏ phần lớn nhóm.

PostgreSQL thường tự đẩy điều kiện không chứa hàm tổng hợp xuống dưới, nhưng không phải database nào, câu nào cũng được. Điều kiện trên cột thường đặt ở `WHERE`; `HAVING` dành cho điều kiện trên kết quả tổng hợp như `count(*) > 3`.
:::

## 4. Planner chọn plan dựa vào đâu

**Ý chính:** PostgreSQL dùng cost-based optimizer: chi phí = đơn giá × số lượng. Số lượng (mỗi bước trả bao nhiêu dòng) lấy từ statistics, nên statistics sai thì plan sai.

Đơn giá tính bằng đơn vị trừu tượng:

| Tham số | Mặc định | Ý nghĩa |
| --- | --- | --- |
| `seq_page_cost` | 1 | đọc một page tuần tự |
| `random_page_cost` | 4 | đọc một page ngẫu nhiên |
| `cpu_tuple_cost` | 0.01 | xử lý một dòng (còn vài đơn giá CPU nhỏ hơn) |

Statistics do `ANALYZE` (hoặc autovacuum, tiến trình dọn dẹp tự động) thu thập vào `pg_stats`:

- `n_distinct`: số giá trị khác nhau.
- MCV: các giá trị phổ biến nhất.
- Histogram: phân bố các giá trị còn lại.
- `correlation`: thứ tự vật lý của dòng khớp thứ tự giá trị đến đâu.

:::pitfall[Statistics cũ làm planner chọn plan tệ]{level=mid}
Sau khi import hàng triệu dòng hoặc xoá hàng loạt, autovacuum có thể chưa kịp `ANALYZE`. Planner tin bảng có 1.000 dòng trong khi thực tế 5 triệu, rồi chọn nested loop (với mỗi dòng bên này, tra một lần bên kia) với hàng triệu vòng lặp.

Dấu hiệu: `rows=` ước lượng lệch thực tế hàng chục, hàng trăm lần. Cách xử lý:

- Chạy `ANALYZE ten_bang` ngay cuối các job load lớn.
- Tăng statistics target (`ALTER TABLE ... ALTER COLUMN ... SET STATISTICS 1000`) cho cột phân bố lệch.
- Dùng `CREATE STATISTICS` khi hai cột tương quan (ví dụ `city` và `zip_code`), vì mặc định planner coi các cột độc lập và nhân xác suất.
:::

::::deep[Xem correlation trong pg_stats và chuyện hạ random_page_cost trên SSD]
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

**Ý chính:** `EXPLAIN` chỉ in plan dự kiến; thêm `ANALYZE` thì câu lệnh chạy thật và có số đo thực tế; thêm `BUFFERS` thì biết đọc bao nhiêu page từ cache, bao nhiêu từ đĩa.

```sql
EXPLAIN SELECT ...;                                 -- chỉ ước lượng, không chạy
EXPLAIN (ANALYZE) SELECT ...;                       -- chạy thật, có thời gian, số dòng, số vòng lặp
EXPLAIN (ANALYZE, BUFFERS) SELECT ...;              -- thêm số page đọc từ cache (hit) và từ OS/đĩa (read)
EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT ...; -- trường có tên, đưa vào tool như explain.dalibo.com
```

- `FORMAT YAML/JSON` dễ đọc cho người mới vì mỗi con số có tên trường (`Startup Cost`, `Plan Rows`, `Actual Loops`...).
- Từ PostgreSQL 18, `EXPLAIN ANALYZE` tự kèm `BUFFERS`.
- Với plan hàng triệu dòng, `TIMING OFF` giảm overhead đo giờ mà vẫn giữ số dòng.

Mọi plan trong bài là output thật mình chạy trong Docker trên một dataset mô phỏng hãng bay: 2,1 triệu `bookings`, 3,1 triệu `tickets` (cách tạo ở [bài 2](/posts/explain-analyze-postgres-thuc-hanh)). Thời gian trên máy bạn sẽ khác; tỉ lệ giữa các phương án mới là thứ đáng nhớ.

:::pitfall[EXPLAIN ANALYZE chạy thật câu lệnh, kể cả UPDATE và DELETE]{level=mid}
`EXPLAIN ANALYZE DELETE FROM bookings WHERE book_date < '2017-01-01'` **xoá dữ liệu thật**. Muốn xem plan thực tế của câu ghi mà không đổi dữ liệu, bọc trong transaction:

```sql
BEGIN;
EXPLAIN (ANALYZE, BUFFERS) DELETE FROM bookings WHERE book_date < '2017-01-01';
ROLLBACK;
```

Dù rollback, câu lệnh vẫn giữ lock lúc chạy, sinh WAL và dead tuple (dòng chết chờ dọn), trigger vẫn chạy. Trên production, làm với bản sao dữ liệu hoặc lúc thấp điểm.
:::

::::deep[Prepared statement và generic plan: query đột nhiên chậm dù không ai đổi gì]
:::til[Prepared statement có thể đổi sang generic plan sau 5 lần chạy]{level=senior}
- JDBC driver của PostgreSQL chuyển `PreparedStatement` sang server-side prepare sau `prepareThreshold` lần (mặc định 5).
- Phía server, sau 5 lần dùng custom plan (tính theo giá trị tham số cụ thể), PostgreSQL có thể chuyển sang **generic plan** dùng chung cho mọi giá trị, nếu thấy chi phí trung bình không tệ hơn.
- Với dữ liệu lệch (một `status` chiếm 95% bảng), generic plan có thể thảm hoạ cho giá trị phổ biến.
- Triệu chứng: query nhanh lúc đầu rồi đột nhiên chậm dù không ai đổi gì.
- Kiểm bằng `PREPARE` + `EXPLAIN EXECUTE`. Xử lý bằng `plan_cache_mode = force_custom_plan` cho role hoặc session liên quan.
:::
::::

## 6. Các kiểu scan

**Ý chính:** scan là cách lấy dòng từ một bảng. Cần phần lớn bảng thì Seq Scan rẻ nhất, cần ít dòng thì Index Scan, lượng dòng vừa thì Bitmap; Index Only Scan khỏi đọc bảng nhưng phụ thuộc VACUUM.

| Kiểu scan | Làm gì | Hợp khi | Cái giá |
| --- | --- | --- | --- |
| Seq Scan / Parallel Seq Scan | đọc mọi page theo thứ tự vật lý, kiểm điều kiện từng dòng; bảng lớn thì chia cho nhiều worker | cần phần lớn bảng, hoặc bảng nhỏ | đọc cả bảng dù chỉ cần 1 dòng |
| Index Scan | đi xuống B-tree, với **mỗi** entry khớp nhảy sang heap lấy dòng | ít dòng, hoặc cần thứ tự index | mỗi dòng một lần đọc ngẫu nhiên |
| Index Only Scan | trả kết quả từ index khi index chứa đủ mọi cột cần | covering index trên bảng đã VACUUM | vẫn đọc heap nếu page chưa all-visible |
| Bitmap Index Scan + Bitmap Heap Scan | đánh dấu các page heap có thể chứa dòng khớp vào bitmap, rồi đọc **theo thứ tự vật lý**, mỗi page một lần | lượng dòng vừa, kết hợp nhiều index (`BitmapAnd`/`BitmapOr`) | mất thứ tự index, `ORDER BY` phải sort lại |

Số đo trên dataset hãng bay:

- **Seq Scan** tìm một vé trên bảng không index: gần 30.000 page, bỏ 3,1 triệu dòng, 98 ms.
- **Index Scan** cho cùng việc đó: 4 page (ba tầng B-tree + một page heap), khoảng 0,5 ms.
- **Bitmap Heap Scan** lấy 5.404 booking của một ngày: 4.458 page heap, 17 ms.

Seq scan không xấu: nó đọc tuần tự và không nhảy qua lại giữa index và bảng. Trong plan, phân biệt `Index Cond` (điều kiện dùng để đi trong index) với `Filter` (kiểm sau khi đã lấy dòng).

Index Only Scan có một điều kiện ngầm. Index của PostgreSQL không lưu thông tin MVCC, nên executor phải hỏi **visibility map** (bản đồ ghi page nào mọi transaction đều thấy hết, gọi là all-visible). Page chưa all-visible thì vẫn phải đọc heap, đếm ở `Heap Fetches`.

:::pitfall[Index Only Scan vẫn đọc heap nếu visibility map chưa được cập nhật]{level=senior}
Thấy `Index Only Scan` chưa có nghĩa là không chạm bảng; hãy nhìn `Heap Fetches`.

- Thử nghiệm trên `bookings0`: cùng một plan đọc 1.820 page ngay sau khi update 5.404 dòng, và chỉ 58 page sau `VACUUM` (nhanh gần 10 lần).
- `VACUUM` là thứ đánh dấu page all-visible.
- Bảng ghi nhiều mà dựa vào covering index thì chỉnh autovacuum riêng cho bảng đó: `autovacuum_vacuum_scale_factor` nhỏ lại; PostgreSQL 13+ có `autovacuum_vacuum_insert_scale_factor` cho bảng chủ yếu insert.
:::

::::deep[Output thật của bốn kiểu scan, Recheck Cond và bitmap lossy]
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

**Ý chính:** plan là một cây; node thụt sâu nhất chạy trước và trả dòng lên cha. Đọc từ trong ra ngoài, và luôn nhân `actual time` với `loops` trước khi kết luận node nào tốn nhất.

Với mỗi node, hỏi ba câu: lấy dữ liệu bằng cách nào, ước lượng bao nhiêu dòng, thực tế bao nhiêu.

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

1. `Parallel Seq Scan on bookings`: ba tiến trình (`loops=3`), mỗi tiến trình bỏ ~700.000 dòng để tìm ~12 dòng, chiếm gần hết 13.400 page. Bảng `bookings` không có index trên `book_date`.
2. `Index Scan on tickets` chạy **37 lần**, mỗi lần ~0,03 ms nhờ index trên `tickets.book_ref`.
3. `Nested Loop` ghép hai phía, `Gather` gom kết quả từ worker.

Kết luận: index `bookings(book_date)` là thứ có tác dụng; phía `tickets` đã ổn.

:::pitfall[actual time và rows trong plan là số của MỘT vòng lặp]{level=mid}
Node `Index Scan ... (actual time=0.031..0.032 rows=1 loops=37)` không tốn 0,032 ms mà khoảng 0,032 × 37 ≈ 1,2 ms, và trả tổng ~37 dòng chứ không phải 1.

- Trong nested loop có `loops=100000`, một con số "0,01 ms" trông vô hại thực ra là 1 giây.
- Với node song song, `loops` gồm cả leader lẫn worker.
- Khi tìm node tốn nhất, luôn nhân `actual time` với `loops` (explain.dalibo.com làm giúp phép nhân này).
:::

Checklist khi đọc plan:

1. Node nào tốn nhất sau khi nhân `loops`?
2. `rows` ước lượng lệch thực tế bao nhiêu lần? Trên 10 lần ở node dưới thường giải thích vì sao node trên chọn sai thuật toán.
3. Điều kiện nào nằm ở `Filter` mà lẽ ra nên ở `Index Cond`?
4. Có Sort/Hash với `temp written`, có `Heap Fetches` lớn không?
5. Lần chạy thứ hai có nhanh hẳn không (`read` thành `hit`)? Nếu có, câu hỏi thật là dữ liệu nóng có vừa RAM không.

::::deep[Bảng tra: ý nghĩa từng trường trong plan]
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

**Ý chính:** xếp hạng theo **tổng thời gian**, không theo lần chạy chậm nhất. Một câu chạy 5.000 lần mỗi phút mất 20 ms đáng tối ưu hơn một câu chạy mỗi ngày một lần mất 2 giây.

`pg_stat_statements` gom thống kê theo câu lệnh đã chuẩn hoá (hằng số thành `$1`):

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
Ba ví dụ với Spring Data JPA:

- `findByEmailIgnoreCase` sinh `lower(email) = lower(?)`, làm mất index thường trên `email`. Sửa bằng expression index `lower(email)` hoặc kiểu `citext`.
- `@ManyToOne(fetch = EAGER)` kéo theo join thừa.
- `Page<T>` chạy thêm một câu `count(*)` cho mỗi trang. `Slice<T>` bỏ được câu count.

Cách làm: bật log SQL ở dev (logger `org.hibernate.SQL`), lấy câu SQL thật kèm tham số, chạy `EXPLAIN (ANALYZE, BUFFERS)` trên dữ liệu cỡ production, và thêm test đếm số query cho luồng quan trọng.
:::

::::deep[Các nguồn khác để tìm query chậm: log, auto_explain, MySQL, Hibernate]
- `log_min_duration_statement = 500ms` ghi log câu chậm kèm tham số.
- Extension `auto_explain` ghi luôn **plan** của câu chậm. Quý vì plan lúc sự cố có thể khác plan bạn chạy lại sau.
- MySQL có slow query log và `sys.statements_with_runtimes_in_95th_percentile`.
- Phía ứng dụng: APM/tracing, `hibernate.generate_statistics`, `hibernate.session.events.log.LOG_QUERIES_SLOWER_THAN_MS`, hoặc datasource-proxy để đếm query mỗi request.
::::

## 9. Case study: API chậm dần sau một đợt import

**Ý chính:** khi query chậm đột ngột sau một đợt load dữ liệu mà không có deploy, nghi statistics cũ trước. `ANALYZE` để cầm máu, rồi sửa dữ liệu để vấn đề không quay lại.

**Bối cảnh** (kịch bản minh hoạ dựa trên một kiểu sự cố hay gặp). API "lịch sử đặt chỗ của khách" có p95 khoảng 40 ms (95% request nhanh hơn mức này). Sau khi import 3 triệu booking từ hệ thống cũ, p95 lên 2,5 giây; không có deploy nào. Ràng buộc: không downtime, sửa trong ngày.

**Điều tra.**

- `pg_stat_statements`: câu `... WHERE t.passenger_id = $1 ORDER BY b.book_date DESC LIMIT 20` đứng đầu theo tổng thời gian, mean từ 3 ms lên 1.800 ms.
- Plan từ `auto_explain`: node `tickets` ước lượng `rows=1` nhưng thực tế `rows=48000`. Hệ thống cũ ghi `'0000 000000'` cho mọi khách không khai báo giấy tờ.
- Tin rằng chỉ có 1 dòng, planner chọn nested loop rồi sort; thực tế là 48.000 vòng lặp.
- `pg_stat_user_tables.last_autoanalyze` của `tickets` có từ trước đợt import.

**Lựa chọn và quyết định.** Ép plan (tắt nested loop, hint) tác dụng tức thì nhưng ảnh hưởng mọi câu khác và che giấu vấn đề dữ liệu. Thêm index mới chưa chắc được chọn khi ước lượng vẫn sai. Đội chọn:

1. Chạy `ANALYZE tickets` ngay (vài giây, không chặn ghi) để cầm máu.
2. Migration đổi giá trị placeholder thành `NULL`.
3. Thêm `ANALYZE` vào cuối job import.
4. Cảnh báo khi `mean_exec_time` của top query tăng gấp 3 so với tuần trước.

:::tradeoff[Sửa statistics, ép plan hay sửa dữ liệu khi planner ước lượng sai]{level=senior}
- **`ANALYZE`**: rẻ, an toàn, là phản xạ đầu tiên khi `rows` ước lượng lệch xa thực tế sau batch load. Không sửa được ước lượng sai do tương quan giữa các cột hay giá trị lệch cực đoan.
- **`CREATE STATISTICS` / tăng statistics target**: sửa ước lượng cho cột tương quan hoặc lệch; `ANALYZE` chậm hơn một chút.
- **Ép plan** (`enable_nestloop = off`, `pg_hint_plan`, hint MySQL): thuốc giảm đau tạm thời, thành nợ kỹ thuật khi dữ liệu đổi.
- **Sửa dữ liệu hoặc query** (bỏ placeholder, tách đường đi cho giá trị "nóng"): tốn công nhất nhưng là cách duy nhất làm vấn đề không quay lại.
:::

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

**Đề (bài về nhà của khoá, diễn đạt lại):** chọn một câu query thật trong dự án, tối ưu nó, trình bày giải pháp và giải thích vì sao nó nhanh hơn.

::::deep[Lời giải Bài 2: khung trình bày]
1. Câu SQL, tham số thật và tần suất gọi.
2. Plan trước khi sửa, đánh dấu node tốn nhất và chỗ ước lượng lệch.
3. Giả thuyết: thiếu index, không sargable (điều kiện không dùng được index), ước lượng sai, sort tràn đĩa.
4. Một thay đổi mỗi lần.
5. Plan sau khi sửa với cùng tham số, so `Execution Time` và `Buffers`.
6. Cái giá: dung lượng index, tốc độ ghi, câu khác có bị đổi plan không.
::::

## Ghi nhớ

- Kể được các bước một câu SQL đi qua, và planner dựa vào gì để chọn plan.
- Giải thích được vì sao alias của `SELECT` không dùng được trong `WHERE`, và vì sao plan vật lý vẫn được phép khác thứ tự logic.
- Biết khi nào planner chọn Seq Scan, Index Scan, Index Only Scan, Bitmap Heap Scan, và vì sao `Heap Fetches` cao là dấu hiệu thiếu VACUUM.
- Đọc được một plan: tìm node tốn nhất sau khi nhân `loops`, so `rows` ước lượng với thực tế.
- Biết phản xạ đầu tiên khi query chậm sau một đợt import, và vì sao không ép plan.

## Câu hỏi phỏng vấn

### Junior

:::interview[EXPLAIN và EXPLAIN ANALYZE khác nhau thế nào?]{level=junior}
**`EXPLAIN` chỉ in plan dự kiến và chi phí ước lượng, không chạy câu lệnh; `EXPLAIN ANALYZE` chạy thật.**

`EXPLAIN ANALYZE` in thêm thời gian, số dòng, số vòng lặp thực tế, nên với câu ghi phải bọc trong `BEGIN ... ROLLBACK`. Thêm `BUFFERS` để biết số page đọc từ cache và từ đĩa.
:::

:::interview[Vì sao không dùng alias của SELECT trong WHERE được?]{level=junior}
**Vì theo thứ tự logic, `WHERE` được đánh giá trước `SELECT`, nên lúc đó alias chưa tồn tại.**

Thứ tự logic là FROM/JOIN → ON → WHERE → GROUP BY → HAVING → SELECT → DISTINCT → ORDER BY → LIMIT. `ORDER BY` chạy sau `SELECT` nên dùng được alias. Plan vật lý có thể khác thứ tự này miễn kết quả giống.
:::

:::interview[Seq Scan có phải luôn là dấu hiệu xấu?]{level=junior}
**Không. Khi cần phần lớn bảng hoặc bảng nhỏ, đọc tuần tự rẻ hơn đi index rồi nhảy ngẫu nhiên sang bảng.**

Đáng lo khi Seq Scan trên bảng lớn trả rất ít dòng so với `Rows Removed by Filter`.
:::

### Mid

:::interview[Index Scan, Index Only Scan và Bitmap Heap Scan khác nhau ra sao?]{level=mid}
**Khác ở cách chạm vào bảng: từng dòng một, không chạm, hay gom theo page.**

- Index Scan đi index rồi lấy từng dòng từ heap theo thứ tự index; hợp với ít dòng hoặc khi cần thứ tự.
- Index Only Scan trả kết quả từ index, chỉ đọc heap khi page chưa all-visible.
- Bitmap scan gom page cần đọc thành bitmap rồi đọc theo thứ tự vật lý; hợp với lượng dòng trung bình và kết hợp được nhiều index, nhưng mất thứ tự.
:::

:::interview[cost=0.43..8.45 và actual time=0.5..0.6 rows=1 loops=37 nghĩa là gì?]{level=mid}
**Cost là ước lượng theo đơn vị trừu tượng; actual time và rows là số đo thật của một vòng lặp.**

Cost: 0.43 trước dòng đầu, 8.45 tổng chi phí của node kể cả node con. Actual time là ms cho một vòng lặp; node chạy 37 lần nên tổng khoảng 22 ms và trả khoảng 37 dòng.
:::

:::interview[Vì sao rows ước lượng lệch xa thực tế là dấu hiệu quan trọng nhất trong plan?]{level=mid}
**Vì mọi quyết định của planner (kiểu scan, thuật toán và thứ tự join, có song song không) đều dựa trên ước lượng số dòng.**

Sai ở node dưới lan lên cả cây: tưởng 1 dòng nên chọn nested loop, thực tế 50.000 dòng thành 50.000 lần lookup. Sửa bằng `ANALYZE`, tăng statistics target, `CREATE STATISTICS`.
:::

### Senior

:::interview[Query nhanh trong psql nhưng chậm khi chạy từ ứng dụng Java. Nguyên nhân có thể là gì?]{level=senior}
**Thường là plan khác (generic plan, ép kiểu tham số), hoặc thời gian không nằm ở database.**

- Prepared statement chuyển sang generic plan và plan đó tệ với giá trị phổ biến (kiểm bằng `EXPLAIN EXECUTE`, thử `plan_cache_mode`).
- Kiểu tham số khác kiểu cột gây ép kiểu và mất index.
- Ứng dụng kéo cả result set về RAM do fetch size.
- Thời gian thực ra nằm ở chờ lock, chờ connection trong pool, mạng, mapping ORM.

Dùng `auto_explain` và tracing để tách.
:::

:::interview[Bạn có tắt enable_seqscan hoặc hạ random_page_cost để planner dùng index không?]{level=senior}
**`enable_seqscan = off` thì không trên production; hạ `random_page_cost` thì có, nếu chạy SSD, và đo lại.**

- `enable_seqscan = off` chỉ để thử nghiệm xem plan thay thế tốn bao nhiêu.
- Hạ `random_page_cost` về 1.1–1.5 hợp lý với SSD và dữ liệu nằm trong RAM; đổi ở mức database và đo lại các câu chính.
- Planner chọn sai cho một câu thường do ước lượng sai hoặc index không khớp; sửa chỗ đó trước.
:::

:::interview[Chọn kích thước InnoDB buffer pool thế nào? Dấu hiệu nào cho thấy nó quá nhỏ?]{level=senior}
**Đặt `innodb_buffer_pool_size` đủ chứa working set (dữ liệu và index hay dùng), thường 50–75% RAM trên máy chỉ chạy MySQL, chừa phần còn lại cho OS và bộ nhớ theo connection.**

- Dấu hiệu quá nhỏ: `Innodb_buffer_pool_reads` (đọc từ đĩa) chiếm tỉ lệ đáng kể so với `Innodb_buffer_pool_read_requests`; IOPS đọc cao dù tải không đổi; `Innodb_buffer_pool_wait_free` > 0; query cũ chậm dần khi dữ liệu lớn lên; latency vọt lên sau mỗi lần báo cáo quét bảng lớn.
- Quá lớn cũng hại: máy bị swap còn tệ hơn đọc đĩa.
- Đổi được online từ 5.7; `innodb_dedicated_server=ON` tự tính theo RAM. PostgreSQL thì khác: `shared_buffers` thường chỉ khoảng 25% RAM vì nó dựa cả vào page cache của OS.
:::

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

---

*Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
