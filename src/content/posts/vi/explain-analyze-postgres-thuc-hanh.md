---
title: "Lab index PostgreSQL trên dataset hãng bay: B-tree, hash, LIKE, composite và covering"
description: "Thực hành từng bước với EXPLAIN ANALYZE trên 2 triệu booking: có và không có index, B-tree và hash, LIKE với collation và pg_trgm, khi nào planner bỏ index, thứ tự cột composite, ORDER BY và covering index INCLUDE."
date: 2026-11-18
area: database
level: senior
kind: practice
series: backend-advanced
tags: [composite-index, covering-index, hash-index, pg-trgm, index-selectivity, explain-analyze]
---

> Cụm bài **Tối ưu truy vấn**: [1. SQL chạy thế nào và đọc execution plan](/posts/sql-chay-the-nao-va-execution-plan) · **2. Lab index PostgreSQL trên dataset hãng bay** · [3. Thuật toán JOIN và partition](/posts/join-algorithm-va-partition)

Tự chạy thì mới thấy những thứ sách nói "tuỳ trường hợp" thực ra là bao nhiêu mili giây, bao nhiêu page. Bài này là một lab bảy bước trên dataset kiểu hãng bay, mỗi bước theo cùng nhịp: **đặt câu hỏi, tự dự đoán, chạy `EXPLAIN (ANALYZE, BUFFERS)`, giải thích**. Một số "quy tắc" phổ biến sẽ được sửa lại bằng chính số liệu.

Nên đọc trước: [Index, EXPLAIN, N+1 và phân trang](/posts/database-phan-3) cho nền tảng B+tree, composite và covering index, và [bài 1](/posts/sql-chay-the-nao-va-execution-plan) để đọc được plan (cost, rows, loops, buffers, các kiểu scan). Phần lý thuyết bên dưới lab (heap và TID, HOT update, bloat, các loại index GIN/GiST) nằm ở cụm [Index chuyên sâu](/posts/index-ben-trong-b-tree-clustered-heap).

## 0. Chuẩn bị

PostgreSQL 16 trong Docker:

```bash
docker run -d --name pg-lab -e POSTGRES_USER=lab -e POSTGRES_PASSWORD=lab -e POSTGRES_DB=demo \
  postgres:16 -c shared_preload_libraries=pg_stat_statements
docker exec -it pg-lab psql -U lab -d demo
```

Có hai cách lấy dữ liệu. Cách một là dùng bộ **Airlines demo database** của Postgres Pro (bản "big", một năm dữ liệu, khoảng 2,1 triệu booking): tải file `.sql` từ trang demodb của họ, `docker cp` vào container rồi `psql -U lab -f demo-big-en.sql`. Cách hai, cũng là cách mình dùng để có các số liệu bên dưới, là tự sinh dữ liệu cùng hình dạng (vài chục giây):

```sql
CREATE TABLE bookings (
  book_ref     char(6) PRIMARY KEY,
  book_date    timestamptz NOT NULL,
  total_amount numeric(10,2) NOT NULL
);
INSERT INTO bookings
SELECT upper(lpad(to_hex(g::bigint * 7919 % 16777216), 6, '0')),       -- mã 6 ký tự hex, không trùng
       timestamptz '2016-07-20 00:00+00' + random() * interval '390 days',
       3000 + floor(power(random(), 2) * 5667) * 100                      -- 5.667 mức giá, lệch về giá thấp
FROM generate_series(1, 2100000) g;

CREATE TABLE tickets (
  ticket_no      char(13) PRIMARY KEY,
  book_ref       char(6) NOT NULL REFERENCES bookings,
  passenger_id   varchar(20) NOT NULL,                                    -- dạng '6074 127932'
  passenger_name text NOT NULL
);
INSERT INTO tickets
SELECT lpad((5432000000 + b.rn * 3 + s)::text, 13, '0'), b.book_ref,
       lpad(floor(random() * 10000)::text, 4, '0') || ' ' || lpad(floor(random() * 1000000)::text, 6, '0'),
       (array['IVAN','OLGA','ANNA','PETR'])[1 + floor(random() * 4)] || ' ' || (array['IVANOV','POPOV'])[1 + floor(random() * 2)]
FROM (SELECT book_ref, row_number() OVER () AS rn FROM bookings) b
CROSS JOIN LATERAL generate_series(1, 1 + (b.rn % 3 = 0)::int + (b.rn % 7 = 0)::int) s;   -- 1-3 vé mỗi booking

CREATE TABLE seats (
  aircraft_code   char(3) NOT NULL,
  seat_no         varchar(4) NOT NULL,
  fare_conditions varchar(10) NOT NULL,
  PRIMARY KEY (aircraft_code, seat_no)
);
INSERT INTO seats
SELECT a, r || l, CASE WHEN r <= 3 THEN 'Business' WHEN r <= 8 THEN 'Comfort' ELSE 'Economy' END
FROM unnest(array['319','320','321','733','763','773','CN1','CR2','SU9']) a,
     generate_series(1, 40) r, unnest(array['A','B','C','D','E','F']) l;

VACUUM ANALYZE;   -- 2.100.000 bookings, 3.100.000 tickets, 2.160 seats
```

Mỗi bước tạo một **bản sao không có index** (`CREATE TABLE tickets0 AS TABLE tickets` không chép index hay constraint). Thời gian là lần chạy đầu trên laptop; hãy tin số page (`Buffers`) hơn số mili giây.

## Bước 1: Không có index và có B-tree

**Câu hỏi:** tìm một vé theo `ticket_no` trên bảng 3,1 triệu dòng, có và không có index.

```sql
CREATE TABLE tickets0 AS TABLE tickets;
VACUUM ANALYZE tickets0;
EXPLAIN (ANALYZE, BUFFERS) SELECT * FROM tickets0 WHERE ticket_no = '0005434508964';
CREATE INDEX tickets0_ticket_no_idx ON tickets0 (ticket_no);   -- 1,1 giây
EXPLAIN (ANALYZE, BUFFERS) SELECT * FROM tickets0 WHERE ticket_no = '0005434508964';
```

| | Plan | Buffers | Thời gian |
| --- | --- | --- | --- |
| Không index | Parallel Seq Scan, 2 worker, bỏ 1.033.333 dòng mỗi tiến trình | ~29.600 page | ~98 ms |
| B-tree | Index Scan, `cost=0.43..8.45` | 4 page | ~0,5 ms |

Hai trăm lần nhanh hơn, và quan trọng hơn: số page đọc **không tăng theo kích thước bảng**. Bảng gấp 10 lần thì B-tree chỉ cao thêm khoảng một tầng.

## Bước 2: B-tree và hash index

**Câu hỏi:** với điều kiện bằng, hash index có nhanh hơn B-tree không? Với điều kiện range thì sao?

```sql
CREATE TABLE tickets1 AS TABLE tickets;
CREATE INDEX tickets1_ticket_no_hash ON tickets1 USING hash (ticket_no);
VACUUM ANALYZE tickets1;
EXPLAIN (ANALYZE, BUFFERS) SELECT * FROM tickets1 WHERE ticket_no = '0005434508964';
EXPLAIN ANALYZE SELECT * FROM tickets1 WHERE ticket_no >= '0005438299000';
EXPLAIN ANALYZE SELECT * FROM tickets0 WHERE ticket_no >= '0005438299000';
```

| Truy vấn | B-tree (`tickets0`) | Hash (`tickets1`) |
| --- | --- | --- |
| `=` | Index Scan, cost 8.45, 4 page | Index Scan, cost 8.02, 3 page |
| `>=` (494 dòng) | Index Scan, 0,4 ms | **không dùng được**, Parallel Seq Scan 164 ms |
| Kích thước index | 93 MB | 97 MB |

:::tradeoff[Hash index hay B-tree trong PostgreSQL]{level=mid}
- **Hash**: tra bằng nhỉnh hơn B-tree một chút (trong lab: 3 page so với 4, cost 8.02 so với 8.45). Kích thước có thể nhỏ hơn với khoá dài (chỉ lưu mã hash 4 byte), nhưng với khoá ngắn như `char(13)` thì không (97 MB so với 93 MB). Không hỗ trợ range, sắp xếp, `UNIQUE`, index nhiều cột hay index-only scan. Chỉ an toàn từ PostgreSQL 10, khi hash index bắt đầu được ghi WAL (trước đó không crash-safe và không replicate).
- **B-tree**: phục vụ cả `=`, range, `ORDER BY`, prefix `LIKE`, unique, composite.
- Mặc định chọn B-tree. Chỉ cân nhắc hash cho cột chỉ bao giờ tra bằng, khoá dài (URL, token) và bảng rất lớn, sau khi đã đo.
:::

## Bước 3: LIKE, collation và pg_trgm

**Câu hỏi:** index thường trên `passenger_id` có phục vụ `LIKE '6074 12%'` không? Còn `LIKE '%53 429919'`?

```sql
CREATE INDEX tickets0_pid_idx ON tickets0 (passenger_id);
EXPLAIN SELECT * FROM tickets0 WHERE passenger_id = '3453 429919';     -- Index Scan
EXPLAIN SELECT * FROM tickets0 WHERE passenger_id LIKE '6074 12%';     -- Parallel Seq Scan!
```

Database dùng collation `en_US.utf8` (mặc định của image Docker): thứ tự sắp xếp không phải thứ tự byte, nên PostgreSQL không biến được prefix `LIKE` thành range trên index thường. Cần một index theo thứ tự byte:

```sql
CREATE INDEX tickets0_pid_c_idx ON tickets0 (passenger_id COLLATE "C");
-- hoặc: CREATE INDEX ... ON tickets0 (passenger_id text_pattern_ops);
EXPLAIN ANALYZE SELECT * FROM tickets0 WHERE passenger_id LIKE '6074 12%';
```

```text
Index Scan using tickets0_pid_c_idx on tickets0  (actual time=0.273..0.465 rows=5 loops=1)
  Index Cond: (((passenger_id)::text >= '6074 12'::text) AND ((passenger_id)::text < '6074 13'::text))
  Filter: ((passenger_id)::text ~~ '6074 12%'::text)
```

Planner tự biến prefix thành range `>= '6074 12' AND < '6074 13'`. Còn `LIKE '%53 429919'` (wildcard đứng đầu) thì không có điểm bắt đầu trong cây, nên vẫn Parallel Seq Scan 105 ms. Muốn tìm theo hậu tố hoặc chuỗi con, dùng **trigram index**:

```sql
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX tickets0_pid_trgm ON tickets0 USING gin (passenger_id gin_trgm_ops);  -- 4,2 giây, 74 MB
EXPLAIN ANALYZE SELECT * FROM tickets0 WHERE passenger_id LIKE '%53 429919';
-- Bitmap Index Scan on tickets0_pid_trgm → Bitmap Heap Scan, 5,8 ms
```

:::pitfall[Index B-tree thường không phục vụ LIKE 'abc%' khi database dùng collation khác C]{level=mid}
Với database tạo bằng `en_US.UTF-8` (mặc định của nhiều image và bản cài), `CREATE INDEX ON t (col)` phục vụ `col = ?` nhưng **không** phục vụ `col LIKE 'abc%'`; plan rơi về Seq Scan mà không báo lỗi gì. Cần index riêng với `COLLATE "C"` hoặc operator class `text_pattern_ops`, và index đó lại không phục vụ `ORDER BY col` theo collation ngôn ngữ. Wildcard đứng đầu (`'%abc'`) không B-tree nào cứu được: dùng `pg_trgm` với GIN (đọc nhanh, ghi chậm hơn) hoặc GiST, hoặc expression index trên `reverse(col)` nếu chỉ cần tìm hậu tố. MySQL InnoDB thì dùng được index cho `LIKE 'abc%'` với collation thông thường.
:::

`pg_trgm` giải quyết được tìm chuỗi con, nhưng không chấm điểm độ liên quan, không có analyzer cho tiếng Việt có dấu hay gợi ý khi gõ. Khi tìm kiếm cần những thứ đó, hoặc tải tìm kiếm bắt đầu ảnh hưởng tới database giao dịch, xem bài [Elasticsearch: analyzer, inverted index và mapping](/posts/elasticsearch-indexing-co-ban), mở đầu bằng trade-off "tìm kiếm bằng PostgreSQL hay thêm Elasticsearch".

## Bước 4: Khi nào planner bỏ index

**Câu hỏi:** có index trên `book_date`. Truy vấn một ngày, một tháng, một năm sẽ dùng plan gì? Hãy tự đoán trước khi chạy.

```sql
CREATE TABLE bookings0 AS TABLE bookings;
CREATE INDEX bookings0_book_date_idx ON bookings0 (book_date);
VACUUM ANALYZE bookings0;
EXPLAIN (ANALYZE, BUFFERS) SELECT * FROM bookings0
WHERE book_date >= '2017-03-01' AND book_date < '2017-03-02';     -- đổi khoảng: 1 ngày / 1 tháng / 1 năm
```

| Khoảng | Số dòng (tỉ lệ bảng) | Plan | Buffers | Thời gian |
| --- | --- | --- | --- | --- |
| 1 ngày | 5.404 (0,26%) | Bitmap Heap Scan, 4.458 heap block | ~4.500 | 17 ms |
| 1 tháng | 167.029 (8%) | Bitmap Heap Scan, 13.376 heap block | ~13.800 | 51 ms |
| 1 năm | 1.965.143 (94%) | **Seq Scan** | 13.376 | 122 ms |
| 1 năm, ép index (`enable_seqscan`, `enable_bitmapscan` = off) | 1.965.143 | Index Scan | **1.970.356** | 922 ms |

5.404 dòng của một ngày nằm rải trên 4.458 page, vì `correlation` của `book_date` gần 0. Với một năm, Index Scan chạm page heap gần 2 triệu lần (mỗi page bị đọc lại hàng trăm lần), còn Seq Scan đọc 13.376 page đúng một lần. Planner đúng.

:::pitfall[Index chỉ có lợi khi lấy một phần nhỏ của bảng]{level=mid}
Có index không có nghĩa là truy vấn sẽ dùng nó. Với `book_date` có correlation gần 0, truy vấn một năm (94% bảng) chạy Seq Scan 122 ms; ép dùng index thì chạm khoảng 1,97 triệu page buffer và mất 922 ms, chậm hơn 7,5 lần. Ngưỡng chuyển plan phụ thuộc correlation, độ rộng dòng, `random_page_cost` và lượng dữ liệu trong cache; thường là vài phần trăm bảng với dữ liệu rải rác, có thể cao hơn nhiều khi dữ liệu được ghi theo thứ tự. Báo cáo cần quét phần lớn bảng thì cần cách khác: bảng tổng hợp, partition theo thời gian, hoặc chạy trên replica.
:::

:::til[BRIN index: vài trăm KB cho cột thời gian ghi theo thứ tự]{level=senior}
Nếu dữ liệu được insert theo thời gian (log, event, giao dịch), `correlation` của cột thời gian gần 1. Khi đó **BRIN** (`CREATE INDEX ... USING brin (created_at)`) chỉ lưu min/max của mỗi khối 128 page, nên index cho hàng trăm triệu dòng chỉ cỡ vài trăm KB thay vì vài GB như B-tree, và range scan theo thời gian vẫn hiệu quả. Đổi lại, BRIN vô dụng khi dữ liệu nằm lộn xộn (như `book_date` ngẫu nhiên trong lab này) và không phục vụ tra cứu một dòng.
:::

## Bước 5: Thứ tự cột trong composite index

**Câu hỏi:** truy vấn `total_amount >= 400000 AND book_date` trong một ngày. Index `(book_date, total_amount)` hay `(total_amount, book_date)` tốt hơn? Một "quy tắc" phổ biến nói: cột nhiều giá trị khác nhau (high cardinality) đặt trước.

```sql
SELECT count(DISTINCT book_date), count(DISTINCT total_amount) FROM bookings;   -- 2.100.000 và 5.667
SELECT count(*) FROM bookings WHERE total_amount >= 400000;                      -- 341.131 (16%)

CREATE INDEX bookings0_date_amount ON bookings0 (book_date, total_amount);
CREATE TABLE bookings1 AS TABLE bookings;
CREATE INDEX bookings1_amount_date ON bookings1 (total_amount, book_date);
-- cùng một câu trên hai bảng:
-- WHERE total_amount >= 400000 AND book_date >= '2017-03-01' AND book_date < '2017-03-02'
```

| Index | Plan | Page index đọc | Thời gian |
| --- | --- | --- | --- |
| `(book_date, total_amount)` | Bitmap Index Scan | **24** | 0,8 ms |
| `(total_amount, book_date)` | Bitmap Index Scan | **1.309** | 17 ms (8,7 ms khi cache nóng) |

Cả hai plan đều in **cả hai điều kiện** trong `Index Cond`, nên nhìn qua tưởng như nhau. Khác biệt nằm ở số page: B-tree chỉ dùng được điều kiện range trên **cột đầu tiên** để khoanh vùng cần đọc. Với `(total_amount, book_date)`, vùng đọc là mọi entry có `total_amount >= 400000` (16% index), rồi lọc `book_date` trong vùng đó. Với `(book_date, total_amount)`, vùng đọc chỉ là một ngày (0,26%).

Giờ đổi điều kiện thành **bằng** trên `total_amount`: `total_amount = 450000` và `book_date` trong một tháng.

| Index | Page đọc | Thời gian |
| --- | --- | --- |
| `(total_amount, book_date)` | 4 page index + 10 page heap | 0,05 ms |
| `(book_date, total_amount)` | 653 page | 5,1 ms |

Thứ hạng đảo ngược, dù cardinality của từng cột không đổi. Cái quyết định là **loại điều kiện**, không phải cardinality.

:::pitfall["Cột high cardinality đặt trước" là quy tắc sai cho composite index]{level=senior}
Quy tắc đúng: (1) cột so sánh **bằng** đặt trước; (2) cột **range** hoặc cột sắp xếp đặt sau cùng, vì sau một range trên cột thứ k, các cột k+1 trở đi không còn dùng để khoanh vùng, chỉ để lọc trong vùng đã đọc; (3) nếu có nhiều range, đặt range **hẹp nhất trên dữ liệu thật** trước. Trong lab, với hai điều kiện range, `(book_date, total_amount)` đọc 24 page còn `(total_amount, book_date)` đọc 1.309 page; đổi `total_amount` sang điều kiện bằng thì thứ hạng đảo ngược (4 page so với 653). Cardinality chỉ là gợi ý về selectivity của điều kiện bằng; selectivity của điều kiện thực tế mới là thứ cần đo. Và đừng tin `Index Cond` liệt kê cả hai cột: hãy nhìn `Buffers`.
:::

Điểm tốt: điều kiện trên cột thứ hai được kiểm **ngay trong index**, trước khi đọc heap. MySQL gọi đó là **index condition pushdown** (`Using index condition`); PostgreSQL làm tương tự với các cột sau của B-tree. Nhờ vậy một composite index phục vụ được nhiều câu, giúp giới hạn số index.

## Bước 6: ORDER BY cùng với range

**Câu hỏi:** thêm `ORDER BY book_ref` vào câu ở bước 5. Index nào giúp bỏ bước Sort?

```sql
-- Với (book_date, total_amount): Sort (quicksort 66kB) trên 881 dòng phía trên Bitmap Heap Scan, 11,4 ms
DROP INDEX bookings0_date_amount;
CREATE INDEX bookings0_date_ref_amount ON bookings0 (book_date, book_ref, total_amount);
VACUUM ANALYZE bookings0;
EXPLAIN (ANALYZE, BUFFERS) SELECT * FROM bookings0
WHERE book_date >= '2017-03-01' AND book_date < '2017-03-02' AND total_amount >= 400000
ORDER BY book_ref;
```

```text
Sort  (actual time=0.561..0.578 rows=881 loops=1)
  Sort Key: book_ref
  Sort Method: quicksort  Memory: 66kB
  ->  Index Only Scan using bookings0_date_ref_amount on bookings0  (actual time=0.014..0.263 rows=881 loops=1)
        Heap Fetches: 0
        Buffers: shared hit=1 read=30
```

Truy vấn nhanh hơn 20 lần (vì thành Index Only Scan: index chứa đủ ba cột của bảng), nhưng **Sort vẫn còn**. Lý do: index sắp xếp theo `(book_date, book_ref)`, tức là theo `book_ref` **trong từng giá trị `book_date`**. Khi `book_date` là một range gồm hàng nghìn timestamp khác nhau, kết quả ra theo thứ tự `book_date` chứ không theo `book_ref`. Chỉ khi cột đầu là điều kiện bằng thì cột tiếp theo mới ra đúng thứ tự. Kiểm chứng: `ORDER BY book_date LIMIT 20` trên cùng index không có Sort, dừng sau 5 page.

Với hai index riêng `(book_date)` và `(book_ref)` cộng `LIMIT 20`, planner chọn đi index `book_ref` theo thứ tự rồi lọc `book_date`: bỏ 6.777 dòng, ~6.800 page, 3,8 ms. Plan này chỉ tốt khi dòng khớp rải đều; với một ngày hiếm dữ liệu, nó có thể đi gần hết index.

:::pitfall[Range trên cột đầu làm mất thứ tự của cột thứ hai trong composite index]{level=senior}
Index `(book_date, book_ref)` **không** giúp `WHERE book_date BETWEEN ... ORDER BY book_ref` bỏ bước Sort: trong range nhiều giá trị `book_date`, kết quả ra theo `book_date` trước. Index chỉ cho thứ tự của cột k+1 khi các cột 1..k đều là điều kiện bằng, ví dụ `(customer_id, created_at)` cho `WHERE customer_id = ? ORDER BY created_at DESC LIMIT 20`. Với range + sort theo cột khác, chọn một trong hai: index phục vụ range rồi chấp nhận sort (rẻ khi kết quả nhỏ, như 881 dòng ở đây), hoặc index theo cột sort rồi lọc (chỉ tốt khi có `LIMIT` nhỏ và điều kiện không quá hiếm). Hai index riêng không kết hợp được để vừa lọc vừa giữ thứ tự: BitmapAnd làm mất thứ tự.
:::

## Bước 7: Covering index với INCLUDE

**Câu hỏi:** `SELECT seat_no, fare_conditions FROM seats0 WHERE aircraft_code = '733'` với unique index `(aircraft_code, seat_no)`. Làm sao bỏ bước đọc bảng?

```sql
CREATE TABLE seats0 AS TABLE seats;
CREATE UNIQUE INDEX seats0_pk ON seats0 (aircraft_code, seat_no);
VACUUM ANALYZE seats0;
EXPLAIN (ANALYZE, BUFFERS) SELECT seat_no, fare_conditions FROM seats0 WHERE aircraft_code = '733';
-- Bitmap Heap Scan: 3 page index + 12 page heap (cần fare_conditions)

DROP INDEX seats0_pk;
CREATE UNIQUE INDEX seats0_pk ON seats0 (aircraft_code, seat_no) INCLUDE (fare_conditions);
VACUUM ANALYZE seats0;
EXPLAIN (ANALYZE, BUFFERS) SELECT seat_no, fare_conditions FROM seats0 WHERE aircraft_code = '733';
-- Index Only Scan using seats0_pk, Heap Fetches: 0, 4 page
```

Lưu ý khi chạy lại script mẫu của khoá: câu `EXPLAIN` cuối cùng truy vấn `seats` thay vì `seats0`, nên plan in ra không phản ánh index vừa tạo. Luôn kiểm tên bảng trong plan (`on seats0`).

:::tradeoff[INCLUDE hay thêm cột vào khoá của index]{level=senior}
- **`INCLUDE (col)`** (PostgreSQL 11+, SQL Server có từ lâu): cột chỉ nằm ở lá, không tham gia sắp xếp. Giữ nguyên ngữ nghĩa `UNIQUE` của khoá (thêm `fare_conditions` vào khoá thì unique thành trên ba cột, sai nghĩa). Các tầng trong của cây nhỏ hơn. Không dùng để tìm kiếm hay sắp xếp theo cột đó.
- **Thêm vào khoá `(a, b, c)`**: phục vụ được cả lọc và `ORDER BY` theo `c` khi `a`, `b` là điều kiện bằng; nhưng làm thay đổi unique và tăng kích thước mọi tầng.
- Cả hai đều làm index to hơn và bị cập nhật mỗi khi cột đó đổi (mất HOT update nếu cột hay đổi). Chỉ "cover" cho các câu nóng nhất; với InnoDB không có `INCLUDE`, PK luôn có sẵn trong secondary index nên chỉ thêm cột vào khoá.
:::

## Case study: Thiết kế index cho schema đặt vé máy bay

**Đề (bài về nhà của khoá, diễn đạt lại):** thiết kế index cho schema đặt vé. Schema theo kiểu bộ demo: `bookings(book_ref PK, book_date, total_amount)`, `tickets(ticket_no PK, book_ref FK, passenger_id, passenger_name)`, `flights(flight_id PK, flight_no, scheduled_departure, departure_airport, arrival_airport, status, aircraft_code)`, `ticket_flights(ticket_no, flight_id, fare_conditions, amount, PK (ticket_no, flight_id))`, `boarding_passes(ticket_no, flight_id, seat_no, boarding_no)`.

**Ràng buộc.** Đọc nhiều hơn ghi khoảng 20 lần; đặt vé phải nhanh lúc mở bán; báo cáo doanh thu chạy ban đêm. Không thêm index "phòng khi cần".

**Bắt đầu từ truy vấn chính, không phải từ bảng:**

| # | Truy vấn | Index |
| --- | --- | --- |
| Q1 | Tìm chuyến: `departure_airport = ? AND arrival_airport = ? AND scheduled_departure` trong một ngày, sắp theo giờ | `flights (departure_airport, arrival_airport, scheduled_departure)`: hai cột bằng trước, range và sort sau cùng |
| Q2 | Danh sách vé của một booking | `tickets (book_ref)`: PostgreSQL **không tự tạo** index cho foreign key |
| Q3 | Hành khách trên một chuyến (check-in, xếp ghế) | `ticket_flights (flight_id)`: PK bắt đầu bằng `ticket_no` không giúp được |
| Q4 | Ghế đã được gán trên chuyến, chống gán trùng | `UNIQUE boarding_passes (flight_id, seat_no)`: vừa là ràng buộc nghiệp vụ, vừa là index |
| Q5 | Tra cứu theo giấy tờ hành khách | `tickets (passenger_id)`; nếu cần tìm theo một phần chuỗi thì thêm `pg_trgm` có cân nhắc |
| Q6 | Báo cáo doanh thu theo ngày đặt | Không thêm B-tree cho báo cáo đêm; dùng bảng tổng hợp theo ngày, hoặc BRIN nếu dữ liệu ghi theo thời gian |

**Đã chọn.** Năm index cho Q1–Q5, mỗi index gắn với một truy vấn có thật (Q4 còn là bất biến nghiệp vụ). Q6 đi đường gián tiếp vì quét phần lớn dữ liệu, như bước 4 cho thấy. Pull request thêm index phải kèm câu truy vấn và plan trước/sau.

Schema ở đây là bộ dữ liệu demo để đo. Bài [Thiết kế database đặt vé máy bay](/posts/thiet-ke-database-dat-ve-may-bay) thiết kế một schema đặt vé từ đầu (chuyến bay, sơ đồ ghế, ghế trống theo từng ghế hay theo bộ đếm, overbooking) và chọn index cho schema đó, trong đó có partial index trên ghế còn trống.

:::pitfall[PostgreSQL không tự tạo index cho foreign key]{level=mid}
`REFERENCES bookings` chỉ tạo ràng buộc; index tự động chỉ có ở phía được tham chiếu (PK của `bookings`). Thiếu index trên `tickets.book_ref` thì truy vấn "vé của một booking" phải seq scan, và tệ hơn, mỗi lần xoá hoặc đổi khoá một dòng `bookings`, PostgreSQL phải quét `tickets` để kiểm tra ràng buộc. MySQL InnoDB thì tự tạo index cho cột foreign key nếu chưa có. Thói quen tốt: mọi cột FK đều có index, trừ khi bảng rất nhỏ hoặc không bao giờ join/xoá theo cột đó.
:::

:::tradeoff[Mỗi index thêm vào là thêm một lần ghi cho mọi INSERT]{level=senior}
- Lợi: một truy vấn đọc cụ thể nhanh hơn nhiều lần.
- Giá: mỗi `INSERT` và mỗi `UPDATE` chạm cột được index đều phải ghi thêm vào cây đó và sinh WAL; index chiếm `shared_buffers`, đẩy dữ liệu khác ra khỏi cache; cột được index bị đổi làm mất HOT update; thêm việc cho `VACUUM`.
- Cách quyết định: gắn mỗi index với truy vấn và tần suất của nó; ưu tiên một composite index phục vụ nhiều câu hơn nhiều index đơn; định kỳ xoá index có `idx_scan = 0` (sau khi chắc nó không phục vụ unique hay một job hiếm). `CREATE INDEX CONCURRENTLY` để thêm index không chặn ghi trên production.
:::

## Bài tập

### Bài 1: Lặp lại bước 5 trên MySQL

**Đề:** tạo bảng `bookings` tương tự trên MySQL 8 và so sánh hai thứ tự index. Plan khác PostgreSQL ở đâu?

**Lời giải** (mình chạy trên MySQL 8.4 với 1 triệu dòng): `EXPLAIN ANALYZE` cho thấy MySQL không có bitmap scan, cả hai index đều là `Covering index range scan`. Với `(book_date, total_amount)`, range scan đọc **2.532** entry để ra 402 dòng; với `(total_amount, book_date)` nó đọc **162.557** entry cho cùng 402 dòng (0,36 ms so với 21 ms). Thứ hạng giống PostgreSQL vì cùng là B+tree khoanh vùng theo cột đầu. Khác biệt đáng chú ý: plan ghi "Covering index" dù câu là `SELECT *`, vì bảng chỉ có ba cột và secondary index của InnoDB luôn chứa PK (`book_ref`). Khi index không cover, cột `Extra` của `EXPLAIN` sẽ hiện `Using index condition` cho điều kiện cột thứ hai (ICP).

### Bài 2: Index cho màn hình "chuyến bay khởi hành hôm nay"

**Đề:** `SELECT flight_no, scheduled_departure, status FROM flights WHERE departure_airport = 'SGN' AND scheduled_departure >= current_date AND scheduled_departure < current_date + 1 ORDER BY scheduled_departure`. Thiết kế index và cho biết plan mong đợi.

**Lời giải:** `CREATE INDEX ON flights (departure_airport, scheduled_departure) INCLUDE (flight_no, status)`. Cột bằng `departure_airport` trước, range/sort `scheduled_departure` sau; vì cột đầu là bằng nên thứ tự `scheduled_departure` được giữ và không cần Sort. `INCLUDE` cho Index Only Scan nếu bảng được vacuum đều. Nếu `status` thay đổi liên tục trong ngày (DELAYED, BOARDING...), cân nhắc bỏ `status` khỏi `INCLUDE` để không mất HOT update và chấp nhận đọc heap cho vài chục dòng.

## Câu hỏi phỏng vấn

### Junior

:::interview[Vì sao có index mà truy vấn vẫn Seq Scan?]{level=junior}
Thường vì truy vấn lấy phần lớn bảng nên đọc tuần tự rẻ hơn; hoặc điều kiện không dùng được index (bọc cột trong hàm, ép kiểu, `LIKE '%x'`, collation không khớp); hoặc statistics cũ làm planner ước lượng sai; hoặc bảng quá nhỏ.
:::

:::interview[Hash index khác B-tree index thế nào?]{level=junior}
Hash chỉ phục vụ so sánh bằng, nhỉnh hơn B-tree một chút ở trường hợp đó. B-tree phục vụ bằng, range, sắp xếp, prefix `LIKE`, unique và nhiều cột. Mặc định chọn B-tree.
:::

### Mid

:::interview[Composite index nên xếp thứ tự cột thế nào?]{level=mid}
Cột so sánh bằng trước, cột range hoặc sắp xếp sau cùng. Sau một range, các cột còn lại chỉ dùng để lọc trong vùng đã đọc chứ không khoanh vùng. Có nhiều range thì đặt range hẹp nhất trên dữ liệu thật trước. "High cardinality trước" không phải quy tắc đúng; phải đo bằng `Buffers`.
:::

:::interview[Làm sao để index phục vụ LIKE 'abc%' và LIKE '%abc' trong PostgreSQL?]{level=mid}
Prefix: B-tree với `COLLATE "C"` hoặc `text_pattern_ops` nếu database dùng collation ngôn ngữ, planner sẽ đổi thành range. Wildcard đầu: trigram index `pg_trgm` với GIN hoặc GiST; nếu chỉ tìm hậu tố thì expression index trên `reverse(col)`.
:::

:::interview[Covering index là gì, INCLUDE khác gì thêm cột vào khoá?]{level=mid}
Index chứa đủ cột câu query cần để có Index Only Scan. `INCLUDE` để cột ở lá, không tham gia sắp xếp và không đổi ngữ nghĩa unique; thêm vào khoá thì dùng được để lọc và sắp xếp nhưng đổi unique và làm cây to hơn.
:::

### Senior

:::interview[Index (a, b) có giúp WHERE a BETWEEN x AND y ORDER BY b bỏ Sort không?]{level=senior}
Không. Trong range nhiều giá trị `a`, kết quả ra theo `a` trước rồi mới tới `b`. Thứ tự của `b` chỉ được giữ khi `a` là điều kiện bằng. Lựa chọn là sort kết quả nhỏ, hoặc index theo `b` rồi lọc khi có `LIMIT` nhỏ.
:::

:::interview[Bạn quyết định thêm một index trên production thế nào?]{level=senior}
Gắn với một truy vấn cụ thể có số liệu (tần suất, tổng thời gian từ `pg_stat_statements`), kiểm tra xem index hiện có mở rộng được không, đo plan trước/sau trên dữ liệu cỡ production, ước lượng ảnh hưởng ghi và dung lượng, tạo bằng `CREATE INDEX CONCURRENTLY`, rồi theo dõi `idx_scan` và độ trễ ghi.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| selectivity | /səˌlekˈtɪvəti/ | độ chọn lọc của điều kiện | "What matters is the selectivity of the actual predicate, not the column's cardinality." |
| leading column | /ˈliːdɪŋ ˈkɒləm/ | cột đầu của index | "A range on the leading column means the second column can't narrow the scan." |
| equality predicate | /iˈkwɒləti ˈpredɪkət/ | điều kiện so sánh bằng | "Equality predicates go first, the range column goes last." |
| covering index | /ˈkʌvərɪŋ ˈɪndeks/ | index chứa đủ cột cần | "With INCLUDE it becomes a covering index and we get an index-only scan." |
| collation | /kəˈleɪʃn/ | quy tắc so sánh và sắp xếp chuỗi | "The database uses a linguistic collation, so a plain B-tree can't serve LIKE prefixes." |
| trigram | /ˈtraɪɡræm/ | bộ ba ký tự | "For a leading wildcard I'd use a trigram GIN index." |
| write amplification | /raɪt ˌæmplɪfɪˈkeɪʃn/ | một lần ghi kéo theo nhiều lần ghi | "Every extra index adds write amplification to the booking transaction." |
| foreign key index | /ˈfɒrən kiː ˈɪndeks/ | index trên cột khoá ngoại | "Postgres doesn't create foreign key indexes for you." |

---

*Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
