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

Một câu SQL đúng có thể chạy 0,5 ms hoặc 900 ms tuỳ vào **cách database quyết định thực thi nó**. Muốn tối ưu thì phải nhìn thấy quyết định đó: execution plan. Bài này đi qua đường đi của câu SQL bên trong database, thứ tự logic của các mệnh đề, `EXPLAIN` trong PostgreSQL, các kiểu scan, ý nghĩa từng con số trong plan, và cách tìm câu nào đáng tối ưu trên production.

Nền tảng nên đọc trước: [Index, EXPLAIN, N+1 và phân trang](/posts/database-phan-3) (B+tree, clustered/secondary, composite, covering, sargable, `EXPLAIN` của MySQL). Bài đó dùng MySQL; cụm này dùng **PostgreSQL 16**. Các plan dưới đây là output thật mình chạy trong Docker trên một dataset mô phỏng hãng bay (2,1 triệu `bookings`, 3,1 triệu `tickets`; cách tạo ở [bài 2](/posts/explain-analyze-postgres-thuc-hanh)). Thời gian trên máy bạn sẽ khác; tỉ lệ giữa các phương án mới là thứ đáng nhớ.

## 1. Tối ưu truy vấn có hai hướng

Tối ưu **trực tiếp** là đổi câu query hoặc index; tối ưu **gián tiếp** là đổi dữ liệu hoặc cách truy cập: archive dữ liệu cũ, denormalize, partition, cache, read replica, chống phân mảnh (`VACUUM`, `OPTIMIZE TABLE`).

:::tradeoff[Tối ưu trực tiếp trước, gián tiếp sau]{level=mid}
- **Trực tiếp** (viết lại query, thêm index): phạm vi nhỏ, dễ đo, dễ rollback, thường chỉ là một migration. Cái giá: mỗi index làm chậm ghi và tốn dung lượng.
- **Gián tiếp** (archive, partition, cache, replica): giải quyết được khi chính lượng dữ liệu là vấn đề, nhưng đổi kiến trúc, thêm thành phần phải vận hành và thường kéo theo bài toán nhất quán dữ liệu.
- Quy tắc: luôn thử hướng trực tiếp trước và đo bằng `EXPLAIN ANALYZE`. Chỉ leo lên hướng gián tiếp khi plan đã tốt mà vẫn chậm vì dữ liệu quá lớn hoặc tải quá cao.
:::

## 2. Một câu SQL đi qua những bước nào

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

1. **Connection**: PostgreSQL tạo một **process** cho mỗi kết nối, nên mở kết nối rất đắt; vì thế luôn cần pool (HikariCP phía Spring Boot, PgBouncer phía database).
2. **Parser** kiểm cú pháp, ra parse tree. **Analyzer/Rewriter** tra catalog xem bảng, cột, kiểu có tồn tại, thay view bằng định nghĩa của nó, áp row-level security.
3. **Planner** liệt kê các cách chạy (scan kiểu gì, join thứ tự nào, thuật toán nào), ước lượng chi phí dựa trên **statistics** và chọn cách rẻ nhất. Các plan bị loại bạn không bao giờ thấy.
4. **Executor** chạy cây plan theo kiểu "kéo": node cha xin dòng từ node con.
5. **Access methods + buffer manager** đọc page 8 KB từ `shared_buffers`, thiếu thì đọc từ OS/đĩa. Ghi đi qua WAL; MVCC và lock manager giữ ACID.

MySQL cùng ý tưởng nhưng tách **server layer** (connector → parser → preprocessor → optimizer → executor) khỏi **storage engine** (InnoDB...). Khác biệt quan trọng khi đọc plan: PostgreSQL lưu bảng dạng **heap** không theo thứ tự, mọi index trỏ về heap bằng địa chỉ dòng (TID); InnoDB lưu bảng **trong clustered index theo PK**, secondary index chứa giá trị PK.

:::pitfall[MySQL 8.0 đã bỏ hẳn query cache]{level=mid}
Nhiều sơ đồ kiến trúc MySQL cũ vẽ bước "query cache" trước parser: câu SQL giống hệt câu đã chạy thì trả kết quả có sẵn. Tính năng này deprecated từ 5.7.20 và **bị xoá ở MySQL 8.0**, vì mọi thao tác ghi vào bảng đều xoá cache của bảng đó và mutex toàn cục của nó thành nút cổ chai khi nhiều core. Đừng trả lời phỏng vấn rằng "MySQL tự cache kết quả query". Thứ MySQL vẫn cache là **page dữ liệu** trong buffer pool; muốn cache kết quả thì làm ở ứng dụng (Redis, Caffeine) với chiến lược invalidation rõ ràng.
:::

## 3. Thứ tự logic của các mệnh đề

```mermaid
flowchart LR
  F["FROM / JOIN"] --> ON["ON"] --> W["WHERE"] --> G["GROUP BY"] --> H["HAVING"] --> S["SELECT"] --> D["DISTINCT"] --> O["ORDER BY"] --> L["LIMIT"]
```

- Alias đặt ở `SELECT` **không dùng được trong `WHERE`** vì lúc đó `SELECT` chưa chạy; dùng được ở `ORDER BY`.
- `WHERE` lọc dòng trước khi gom nhóm, `HAVING` lọc nhóm sau khi gom.
- `LIMIT` chạy cuối, nên `ORDER BY ... LIMIT 10` vẫn phải có thứ tự trước khi cắt.

Đây là thứ tự **logic**, không phải vật lý. Planner được đẩy điều kiện xuống lúc scan, đổi thứ tự join, dùng index để khỏi sort, miễn kết quả giống hệt. Execution plan chính là thứ tự vật lý.

:::pitfall[Đặt điều kiện lọc dòng vào HAVING làm database gom nhóm thừa]{level=junior}
`SELECT book_ref, count(*) FROM tickets GROUP BY book_ref HAVING book_ref LIKE 'A%'` vẫn đúng kết quả, nhưng theo thứ tự logic thì toàn bộ 3,1 triệu vé được gom nhóm rồi mới bỏ phần lớn nhóm. PostgreSQL thường tự đẩy điều kiện không chứa hàm tổng hợp xuống dưới, nhưng không phải database nào, câu nào cũng được. Điều kiện trên cột thường đặt ở `WHERE`; `HAVING` dành cho điều kiện trên kết quả tổng hợp như `count(*) > 3`.
:::

## 4. Planner chọn plan dựa vào đâu

PostgreSQL dùng **cost-based optimizer**. Chi phí tính bằng đơn vị trừu tượng: đọc một page tuần tự `seq_page_cost = 1`, đọc ngẫu nhiên `random_page_cost = 4`, xử lý một dòng `cpu_tuple_cost = 0.01`, và vài đơn giá CPU nhỏ hơn. Để nhân đơn giá với số lượng, planner cần biết **mỗi bước trả ra bao nhiêu dòng**, dựa trên statistics mà `ANALYZE` (hoặc autovacuum) thu thập trong `pg_stats`: `n_distinct`, các giá trị phổ biến nhất (MCV), histogram, và `correlation` (thứ tự vật lý của dòng khớp thứ tự giá trị đến đâu).

```sql
SELECT attname, n_distinct, correlation FROM pg_stats
WHERE tablename = 'bookings0' AND attname = 'book_date';
-- n_distinct = -1 (mọi giá trị khác nhau), correlation ≈ -0.007
```

`correlation` gần 0 nghĩa là các dòng có `book_date` liền nhau nằm rải rác trên đĩa, đi theo index sẽ nhảy page liên tục. Đó là lý do ở bài 2, truy vấn một năm dữ liệu chọn Seq Scan.

:::tradeoff[Hạ random_page_cost trên SSD]{level=senior}
- Mặc định `random_page_cost = 4` giả định đọc ngẫu nhiên đắt gấp 4 lần đọc tuần tự, hợp với ổ quay. Trên SSD/NVMe và khi dữ liệu nóng nằm trong RAM, nhiều hệ thống đặt **1.1–1.5**.
- Lợi: planner dám chọn index scan cho các range vừa phải thay vì seq scan.
- Hại: đặt quá thấp khi dữ liệu không nằm trong cache khiến planner chọn index cho range lớn; ở bài 2, ép index scan cho 94% bảng chậm hơn seq scan khoảng **7,5 lần**.
- Đổi ở mức database hoặc role và đo lại các query chính trước/sau. Không đổi tham số planner để "chữa" một câu đơn lẻ.
:::

:::pitfall[Statistics cũ làm planner chọn plan tệ]{level=mid}
Sau khi import hàng triệu dòng hoặc xoá hàng loạt, autovacuum có thể chưa kịp `ANALYZE`. Planner tin bảng có 1.000 dòng trong khi thực tế 5 triệu, rồi chọn nested loop với hàng triệu vòng lặp. Dấu hiệu: `rows=` ước lượng lệch thực tế hàng chục, hàng trăm lần. Cách xử lý: chạy `ANALYZE ten_bang` ngay cuối các job load lớn; tăng statistics target (`ALTER TABLE ... ALTER COLUMN ... SET STATISTICS 1000`) cho cột phân bố lệch; dùng `CREATE STATISTICS` khi hai cột tương quan (ví dụ `city` và `zip_code`), vì mặc định planner coi các cột độc lập và nhân xác suất.
:::

## 5. EXPLAIN và các option

```sql
EXPLAIN SELECT ...;                                 -- chỉ ước lượng, không chạy
EXPLAIN (ANALYZE) SELECT ...;                       -- chạy thật, có thời gian, số dòng, số vòng lặp
EXPLAIN (ANALYZE, BUFFERS) SELECT ...;              -- thêm số page đọc từ cache (hit) và từ OS/đĩa (read)
EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT ...; -- trường có tên, đưa vào tool như explain.dalibo.com
```

`FORMAT YAML/JSON` dễ đọc cho người mới vì mỗi con số có tên trường (`Startup Cost`, `Plan Rows`, `Actual Loops`...). Từ PostgreSQL 18, `EXPLAIN ANALYZE` tự kèm `BUFFERS`. Với plan hàng triệu dòng, `TIMING OFF` giảm overhead đo giờ mà vẫn giữ số dòng.

:::pitfall[EXPLAIN ANALYZE chạy thật câu lệnh, kể cả UPDATE và DELETE]{level=mid}
`EXPLAIN ANALYZE DELETE FROM bookings WHERE book_date < '2017-01-01'` **xoá dữ liệu thật**. Muốn xem plan thực tế của câu ghi mà không đổi dữ liệu, bọc trong transaction:

```sql
BEGIN;
EXPLAIN (ANALYZE, BUFFERS) DELETE FROM bookings WHERE book_date < '2017-01-01';
ROLLBACK;
```

Dù rollback, câu lệnh vẫn giữ lock lúc chạy, sinh WAL và dead tuple, trigger vẫn chạy. Trên production, làm với bản sao dữ liệu hoặc lúc thấp điểm.
:::

:::til[Prepared statement có thể đổi sang generic plan sau 5 lần chạy]{level=senior}
JDBC driver của PostgreSQL chuyển `PreparedStatement` sang server-side prepare sau `prepareThreshold` lần (mặc định 5). Phía server, sau 5 lần dùng custom plan (tính theo giá trị tham số cụ thể), PostgreSQL có thể chuyển sang **generic plan** dùng chung cho mọi giá trị nếu thấy chi phí trung bình không tệ hơn. Với dữ liệu lệch (một `status` chiếm 95% bảng), generic plan có thể thảm hoạ cho giá trị phổ biến. Triệu chứng: query nhanh lúc đầu rồi đột nhiên chậm dù không ai đổi gì. Kiểm bằng `PREPARE` + `EXPLAIN EXECUTE`, xử lý bằng `plan_cache_mode = force_custom_plan` cho role hoặc session liên quan.
:::

## 6. Các kiểu scan

**Seq Scan / Parallel Seq Scan**: đọc mọi page theo thứ tự vật lý, kiểm điều kiện từng dòng; bảng lớn thì chia cho nhiều worker. Tìm một vé trên bảng không có index:

```text
Gather  (cost=1000.00..46777.93 rows=1 width=46) (actual time=97.307..97.876 rows=0 loops=1)
  Workers Launched: 2
  Buffers: shared hit=2080 read=27552
  ->  Parallel Seq Scan on tickets0  (cost=0.00..45777.83 rows=1 width=46) (actual time=93.640..93.640 rows=0 loops=3)
        Filter: (ticket_no = '0005435703703'::bpchar)
        Rows Removed by Filter: 1033333
```

Gần 30.000 page, bỏ 3,1 triệu dòng (1.033.333 × 3 tiến trình), 98 ms. Seq scan không xấu: khi cần phần lớn bảng nó rẻ nhất, vì đọc tuần tự và không nhảy qua lại giữa index và bảng.

**Index Scan**: đi xuống B-tree tìm entry khớp, rồi với **mỗi** entry nhảy sang heap lấy dòng.

```text
Index Scan using tickets0_ticket_no_idx on tickets0  (cost=0.43..8.45 rows=1 width=46) (actual time=0.517..0.518 rows=1 loops=1)
  Index Cond: (ticket_no = '0005434508964'::bpchar)
  Buffers: shared hit=1 read=3
```

Bốn page (ba tầng B-tree + một page heap) thay vì 30.000. Phân biệt `Index Cond` (điều kiện dùng để đi trong index) với `Filter` (kiểm sau khi đã lấy dòng).

**Index Only Scan**: index chứa đủ mọi cột câu query cần thì khỏi đọc heap. Nhưng index của PostgreSQL không lưu thông tin MVCC, nên executor phải hỏi **visibility map**: page heap chứa dòng này đã "all-visible" chưa. Chưa thì vẫn đọc heap, đếm ở `Heap Fetches`. Thử nghiệm: update 5.404 dòng của một ngày rồi chạy cùng một câu trước và sau `VACUUM`:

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

:::pitfall[Index Only Scan vẫn đọc heap nếu visibility map chưa được cập nhật]{level=senior}
Thấy `Index Only Scan` chưa có nghĩa là không chạm bảng; hãy nhìn `Heap Fetches`. Trong thử nghiệm trên bảng `bookings0`, cùng một plan đọc 1.820 page ngay sau khi update 5.404 dòng, và chỉ 58 page sau `VACUUM` (nhanh gần 10 lần). `VACUUM` là thứ đánh dấu page all-visible. Bảng ghi nhiều mà dựa vào covering index thì chỉnh autovacuum riêng cho bảng đó (`autovacuum_vacuum_scale_factor` nhỏ lại; PostgreSQL 13+ có `autovacuum_vacuum_insert_scale_factor` cho bảng chủ yếu insert).
:::

**Bitmap Index Scan + Bitmap Heap Scan**: bước một đi index và đánh dấu các page heap có thể chứa dòng khớp vào một bitmap; bước hai đọc các page đó **theo thứ tự vật lý**, mỗi page một lần.

```text
Bitmap Heap Scan on bookings0  (actual time=0.608..17.179 rows=5404 loops=1)
  Recheck Cond: ((book_date >= '2017-03-01') AND (book_date < '2017-03-02'))
  Heap Blocks: exact=4458
  ->  Bitmap Index Scan on bookings0_book_date_idx  (actual time=0.330..0.330 rows=5404 loops=1)
```

Lợi: biến I/O ngẫu nhiên thành gần tuần tự, và kết hợp được nhiều index bằng `BitmapAnd`/`BitmapOr`. Giá: mất thứ tự index nên `ORDER BY` phải sort lại. `Recheck Cond` cần vì khi bitmap vượt `work_mem` nó thành **lossy**, chỉ nhớ page chứ không nhớ dòng (`Heap Blocks: lossy=...`), nên phải kiểm lại điều kiện.

## 7. Đọc một execution plan

Plan là một cây; node thụt sâu nhất chạy trước và trả dòng lên cha. Đọc **từ trong ra ngoài**, mỗi node hỏi: lấy dữ liệu bằng cách nào, ước lượng bao nhiêu dòng, thực tế bao nhiêu.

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

| Trường | Ý nghĩa |
| --- | --- |
| `cost=0.43..8.45` | Startup cost (trước dòng đầu tiên; Sort có startup cao) .. total cost, **đã gồm node con** |
| `rows=` / `width=` ước lượng | Số dòng dự kiến mỗi lần chạy / số byte trung bình mỗi dòng |
| `actual time=a..b` | ms đến dòng đầu .. đến dòng cuối, **cho một vòng lặp** |
| `rows=` thực tế, `loops=` | Số dòng trung bình mỗi vòng / số lần node được chạy |
| `Rows Removed by Filter` | Dòng đọc lên rồi bỏ: đọc thừa, ứng viên cho index |
| `shared hit` / `read` | Page lấy từ `shared_buffers` / phải đọc từ OS hoặc đĩa |
| `temp read/written` | Sort/Hash vượt `work_mem` và tràn ra đĩa |

:::pitfall[actual time và rows trong plan là số của MỘT vòng lặp]{level=mid}
Node `Index Scan ... (actual time=0.031..0.032 rows=1 loops=37)` không tốn 0,032 ms mà khoảng 0,032 × 37 ≈ 1,2 ms, và trả tổng ~37 dòng chứ không phải 1. Trong nested loop có `loops=100000`, một con số "0,01 ms" trông vô hại thực ra là 1 giây. Với node song song, `loops` gồm cả leader lẫn worker. Khi tìm node tốn nhất, luôn nhân `actual time` với `loops` (explain.dalibo.com làm giúp phép nhân này).
:::

Checklist khi đọc plan: (1) node nào tốn nhất sau khi nhân `loops`; (2) `rows` ước lượng lệch thực tế bao nhiêu lần (trên 10 lần ở node dưới thường giải thích vì sao node trên chọn sai thuật toán); (3) điều kiện nào nằm ở `Filter` mà lẽ ra nên ở `Index Cond`; (4) có Sort/Hash với `temp written`, có `Heap Fetches` lớn không; (5) lần chạy thứ hai có nhanh hẳn không (`read` thành `hit`), nếu có thì câu hỏi thật là dữ liệu nóng có vừa RAM không.

## 8. Tìm câu query nào đáng tối ưu

Một câu chạy 5.000 lần mỗi phút mất 20 ms đáng tối ưu hơn một câu chạy mỗi ngày một lần mất 2 giây. Cần số liệu theo **tổng thời gian**. `pg_stat_statements` gom thống kê theo câu lệnh đã chuẩn hoá (hằng số thành `$1`):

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

Các nguồn khác: `log_min_duration_statement = 500ms` ghi log câu chậm kèm tham số; extension `auto_explain` ghi luôn **plan** của câu chậm (quý vì plan lúc sự cố có thể khác plan bạn chạy lại sau); MySQL có slow query log và `sys.statements_with_runtimes_in_95th_percentile`; phía ứng dụng có APM/tracing, `hibernate.generate_statistics`, `hibernate.session.events.log.LOG_QUERIES_SLOWER_THAN_MS`, hoặc datasource-proxy để đếm query mỗi request.

:::pitfall[Đừng tin SQL do ORM sinh ra khi chưa xem plan của nó]{level=mid}
Spring Data JPA với method như `findByEmailIgnoreCase` sinh `lower(email) = lower(?)`, làm mất index thường trên `email`; `@ManyToOne(fetch = EAGER)` kéo theo join thừa; `Page<T>` chạy thêm một câu `count(*)` cho mỗi trang. Bật log SQL ở dev (logger `org.hibernate.SQL`), lấy câu SQL thật kèm tham số, chạy `EXPLAIN (ANALYZE, BUFFERS)` trên dữ liệu cỡ production, và thêm test đếm số query cho luồng quan trọng. Expression index `lower(email)` hoặc kiểu `citext` sửa được trường hợp đầu; `Slice<T>` bỏ được câu count.
:::

## 9. Case study: API chậm dần sau một đợt import

**Bối cảnh** (kịch bản minh hoạ dựa trên một kiểu sự cố hay gặp). API "lịch sử đặt chỗ của khách" có p95 khoảng 40 ms. Sau khi import 3 triệu booking từ hệ thống cũ, p95 lên 2,5 giây; không có deploy nào. Ràng buộc: không downtime, sửa trong ngày.

**Điều tra.** `pg_stat_statements` cho thấy câu `... WHERE t.passenger_id = $1 ORDER BY b.book_date DESC LIMIT 20` đứng đầu theo tổng thời gian, mean từ 3 ms lên 1.800 ms. Plan từ `auto_explain`: node `tickets` ước lượng `rows=1` nhưng thực tế `rows=48000`, vì hệ thống cũ ghi `'0000 000000'` cho mọi khách không khai báo giấy tờ. Tin rằng chỉ có 1 dòng, planner chọn nested loop rồi sort; thực tế là 48.000 vòng lặp. `pg_stat_user_tables.last_autoanalyze` của `tickets` có từ trước đợt import.

**Lựa chọn và quyết định.** Ép plan (tắt nested loop, hint) tác dụng tức thì nhưng ảnh hưởng mọi câu khác và che giấu vấn đề dữ liệu. Thêm index mới chưa chắc được chọn khi ước lượng vẫn sai. Đội chọn: chạy `ANALYZE tickets` ngay (vài giây, không chặn ghi) để cầm máu, sau đó migration đổi giá trị placeholder thành `NULL`, thêm `ANALYZE` vào cuối job import, và cảnh báo khi `mean_exec_time` của top query tăng gấp 3 so với tuần trước.

:::tradeoff[Sửa statistics, ép plan hay sửa dữ liệu khi planner ước lượng sai]{level=senior}
- **`ANALYZE`**: rẻ, an toàn, là phản xạ đầu tiên khi `rows` ước lượng lệch xa thực tế sau batch load. Không sửa được ước lượng sai do tương quan giữa các cột hay giá trị lệch cực đoan.
- **`CREATE STATISTICS` / tăng statistics target**: sửa ước lượng cho cột tương quan hoặc lệch; `ANALYZE` chậm hơn một chút.
- **Ép plan** (`enable_nestloop = off`, `pg_hint_plan`, hint MySQL): thuốc giảm đau tạm thời, thành nợ kỹ thuật khi dữ liệu đổi.
- **Sửa dữ liệu hoặc query** (bỏ placeholder, tách đường đi cho giá trị "nóng"): tốn công nhất nhưng là cách duy nhất làm vấn đề không quay lại.
:::

## Bài tập

### Bài 1: Đọc plan nested loop

**Đề:** với plan ở mục 7, node nào tốn nhất, tổng thời gian của `Index Scan on tickets` là bao nhiêu, và khi thêm index `bookings(book_date)` thì plan nhiều khả năng đổi thế nào?

**Lời giải:** tốn nhất là `Parallel Seq Scan on bookings` (~48,5 ms mỗi tiến trình, 13.302 page). `Index Scan on tickets` tốn khoảng 0,032 × 37 ≈ 1,2 ms. Có index `book_date` thì phía `bookings` thành Index Scan vài page cho ~37 dòng, `Gather` biến mất vì không cần song song, và tổng thời gian xuống dưới 1 ms; phía `tickets` vẫn là Index Scan bên trong nested loop.

### Bài 2: Tối ưu một câu query trong dự án của bạn

**Đề (bài về nhà của khoá, diễn đạt lại):** chọn một câu query thật trong dự án, tối ưu nó, trình bày giải pháp và giải thích vì sao nó nhanh hơn.

**Lời giải (khung trình bày):** (1) câu SQL, tham số thật và tần suất gọi; (2) plan trước khi sửa, đánh dấu node tốn nhất và chỗ ước lượng lệch; (3) giả thuyết (thiếu index, không sargable, ước lượng sai, sort tràn đĩa); (4) một thay đổi mỗi lần; (5) plan sau khi sửa với cùng tham số, so `Execution Time` và `Buffers`; (6) cái giá: dung lượng index, tốc độ ghi, câu khác có bị đổi plan không.

## Câu hỏi phỏng vấn

### Junior

:::interview[EXPLAIN và EXPLAIN ANALYZE khác nhau thế nào?]{level=junior}
`EXPLAIN` chỉ in plan dự kiến và chi phí ước lượng, không chạy câu lệnh. `EXPLAIN ANALYZE` chạy thật và in thêm thời gian, số dòng, số vòng lặp thực tế, nên với câu ghi phải bọc trong `BEGIN ... ROLLBACK`. Thêm `BUFFERS` để biết số page đọc từ cache và từ đĩa.
:::

:::interview[Vì sao không dùng alias của SELECT trong WHERE được?]{level=junior}
Thứ tự logic là FROM/JOIN → ON → WHERE → GROUP BY → HAVING → SELECT → DISTINCT → ORDER BY → LIMIT. `WHERE` được đánh giá trước `SELECT` nên alias chưa tồn tại; `ORDER BY` chạy sau nên dùng được. Plan vật lý có thể khác thứ tự này miễn kết quả giống.
:::

:::interview[Seq Scan có phải luôn là dấu hiệu xấu?]{level=junior}
Không. Khi cần phần lớn bảng hoặc bảng nhỏ, đọc tuần tự rẻ hơn đi index rồi nhảy ngẫu nhiên sang bảng. Đáng lo khi Seq Scan trên bảng lớn trả rất ít dòng so với `Rows Removed by Filter`.
:::

### Mid

:::interview[Index Scan, Index Only Scan và Bitmap Heap Scan khác nhau ra sao?]{level=mid}
Index Scan đi index rồi lấy từng dòng từ heap theo thứ tự index, hợp với ít dòng hoặc khi cần thứ tự. Index Only Scan trả kết quả từ index, chỉ đọc heap khi page chưa all-visible. Bitmap scan gom page cần đọc thành bitmap rồi đọc theo thứ tự vật lý, hợp với lượng dòng trung bình và kết hợp được nhiều index, nhưng mất thứ tự.
:::

:::interview[cost=0.43..8.45 và actual time=0.5..0.6 rows=1 loops=37 nghĩa là gì?]{level=mid}
Cost là đơn vị trừu tượng: 0.43 trước dòng đầu, 8.45 tổng chi phí của node kể cả node con. Actual time là ms cho một vòng lặp; node chạy 37 lần nên tổng khoảng 22 ms và trả khoảng 37 dòng.
:::

:::interview[Vì sao rows ước lượng lệch xa thực tế là dấu hiệu quan trọng nhất trong plan?]{level=mid}
Mọi quyết định của planner (kiểu scan, thuật toán và thứ tự join, có song song không) dựa trên ước lượng số dòng. Sai ở node dưới lan lên cả cây: tưởng 1 dòng nên chọn nested loop, thực tế 50.000 dòng thành 50.000 lần lookup. Sửa bằng `ANALYZE`, tăng statistics target, `CREATE STATISTICS`.
:::

### Senior

:::interview[Query nhanh trong psql nhưng chậm khi chạy từ ứng dụng Java. Nguyên nhân có thể là gì?]{level=senior}
Prepared statement chuyển sang generic plan và plan đó tệ với giá trị phổ biến (kiểm bằng `EXPLAIN EXECUTE`, thử `plan_cache_mode`). Kiểu tham số khác kiểu cột gây ép kiểu và mất index. Ứng dụng kéo cả result set về RAM do fetch size. Hoặc thời gian thực ra nằm ở chờ lock, chờ connection trong pool, mạng, mapping ORM. Dùng `auto_explain` và tracing để tách.
:::

:::interview[Bạn có tắt enable_seqscan hoặc hạ random_page_cost để planner dùng index không?]{level=senior}
`enable_seqscan = off` chỉ để thử nghiệm xem plan thay thế tốn bao nhiêu, không dùng trên production. Hạ `random_page_cost` về 1.1–1.5 hợp lý với SSD và dữ liệu nằm trong RAM, đổi ở mức database và đo lại các câu chính. Planner chọn sai cho một câu thường do ước lượng sai hoặc index không khớp; sửa chỗ đó trước.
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
