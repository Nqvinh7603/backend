---
title: "Lab index PostgreSQL trên dataset hãng bay: B-tree, hash, LIKE, composite và covering"
description: "Thực hành với EXPLAIN ANALYZE trên PostgreSQL 18 và 2 triệu booking: có và không có index, B-tree và hash, LIKE với collation và pg_trgm, khi nào planner bỏ index, thứ tự cột composite và skip scan, ORDER BY, covering index INCLUDE; cách duyệt index do AI đề xuất."
date: 2026-11-18
area: database
level: senior
kind: practice
series: backend-advanced
tags: [composite-index, covering-index, hash-index, pg-trgm, index-selectivity, explain-analyze]
---

> Cụm bài **Tối ưu truy vấn**: [1. SQL chạy thế nào và đọc execution plan](/posts/sql-chay-the-nao-va-execution-plan) · **2. Lab index PostgreSQL trên dataset hãng bay** · [3. Thuật toán JOIN và partition](/posts/join-algorithm-va-partition)

:::summary
```mermaid
flowchart LR
  Q["Câu truy vấn"] --> P["Lấy bao nhiêu % bảng?"]
  P -->|"phần nhỏ"| I["Index: cột bằng trước, range sau"]
  P -->|"phần lớn"| S["Seq Scan là đúng"]
  I --> B["Đo bằng Buffers, không bằng ms"]
```

- Đo index bằng số page (`Buffers`), không bằng mili giây; PostgreSQL 18 tự in `Buffers` trong `EXPLAIN ANALYZE`.
- B-tree tra một dòng trong 3,1 triệu dòng: 4 page thay vì ~29.000; hash chỉ nhỉnh một page và chỉ phục vụ `=`.
- Lấy 94% bảng thì Seq Scan đúng; ép index đọc 1,97 triệu page, chậm hơn 9 lần.
- Composite: cột **bằng** trước, **range/sort** sau cùng; "high cardinality trước" là quy tắc sai.
- Skip scan của PostgreSQL 18 cứu được cột đầu ít giá trị, không cứu được thứ tự cột sai.

**Đọc tiếp nếu:** bạn sắp thêm index cho một câu chậm, hoặc duyệt `CREATE INDEX` do AI viết.
:::

::::sheet
### Đo bằng page, không bằng mili giây
`EXPLAIN ANALYZE` in plan thật kèm **số page** (khối 8 KB) đã đọc; từ PostgreSQL 18 không cần ghi `BUFFERS`. Tin `Buffers` hơn thời gian, vì thời gian đổi theo cache.

```sql
EXPLAIN ANALYZE
SELECT * FROM tickets0
WHERE ticket_no = '0005434508964';
-- Không index: Parallel Seq Scan
--   ~29.000 page, 55–72 ms
-- B-tree: Index Scan, 4 page, 0,07 ms
-- Bảng gấp 10: B-tree cao thêm ~1 tầng
```

### Hash index và LIKE
Hash chỉ phục vụ `=` và chỉ nhỉnh hơn B-tree một page, nên mặc định chọn **B-tree**. Với **collation** ngôn ngữ như `en_US.utf8`, B-tree thường không phục vụ `LIKE 'abc%'`.

- `LIKE 'abc%'`: index `COLLATE "C"` hoặc `text_pattern_ops`
- `LIKE '%abc'`: không B-tree nào cứu, dùng `pg_trgm` + GIN
- Hash với `>=`: không dùng được, rơi về Seq Scan
- MySQL InnoDB dùng index cho `LIKE 'abc%'` bình thường

### Khi nào planner bỏ index
Index chỉ có lợi khi lấy **phần nhỏ** của bảng. Dữ liệu rải rác (**correlation** gần 0) thì Index Scan đọc lại cùng page hàng trăm lần.

| Khoảng `book_date` | Plan | Thời gian |
| --- | --- | --- |
| 1 ngày (0,26%) | Bitmap Heap Scan | 19 ms |
| 1 năm (94%) | Seq Scan | 132 ms |
| 1 năm, ép index | Index Scan, 1,97 triệu page | 1.194 ms |

### Thứ tự cột composite index
B-tree chỉ dùng range trên một cột để khoanh vùng; cột sau range chỉ còn lọc. Cột **bằng** trước, cột **range/sort** sau cùng, không theo cardinality.

```mermaid
flowchart TD
  Q["total_amount >= 400000 AND book_date trong 1 ngày"]
  Q --> A["(book_date, total_amount)"]
  Q --> B["(total_amount, book_date)"]
  A --> A1["Khoanh 0,26% index: 33 page"]
  B --> B1["Khoanh 16% index: 1.370 page"]
```

### ORDER BY và covering index
Index `(a, b)` chỉ trả theo thứ tự `b` khi `a` là điều kiện **bằng**; range trên `a` vẫn phải Sort. **`INCLUDE`** thêm cột vào lá để có Index Only Scan.

```sql
CREATE UNIQUE INDEX seats0_pk
  ON seats0 (aircraft_code, seat_no)
  INCLUDE (fare_conditions);
-- Index Only Scan, Heap Fetches: 0, 4 page
-- UNIQUE vẫn chỉ trên (aircraft_code, seat_no)
```

### Ghi nhớ
- Mỗi index gắn với một truy vấn có thật.
- PostgreSQL không tự tạo index cho foreign key.
- Mỗi index thêm là thêm một lần ghi mỗi `INSERT`.
- Báo cáo quét phần lớn bảng: bảng tổng hợp hoặc BRIN.
### Điểm phỏng vấn
- Khi nào Seq Scan tốt hơn index? → Lấy phần lớn bảng, dữ liệu rải rác.
- Thứ tự cột composite? → Cột bằng trước, range hoặc sort sau cùng.
- Vì sao `LIKE 'abc%'` không dùng index? → Collation khác `C`, cần `text_pattern_ops`.
### Lỗi thường gặp
- "High cardinality trước": đo trên dữ liệu thật thì sai.
- Tin `Index Cond` đủ cột mà không nhìn `Buffers`.
- Đọc plan của bảng khác: luôn kiểm tên bảng trong plan.
::::

## 1. Vấn đề thật

Màn hình "đơn đặt vé trong ngày, giá từ 4 triệu" đọc 1.370 page index dù đã có index trên cả hai cột. Đổi thứ tự hai cột, cùng câu đó còn 33 page. Index "có" chưa chắc là index "đúng".

## 2. Vì sao index nhanh hay vô dụng

**Ý chính:** B-tree là danh sách đã sắp xếp; nó chỉ nhanh khi câu truy vấn khoanh được một **đoạn liền** nhỏ trong danh sách đó.

Hình dung danh bạ xếp theo họ rồi tên: tìm "Nguyễn An" là lật thẳng tới một trang; tìm "họ A tới M, tên An" phải lật nửa cuốn.

```mermaid
flowchart LR
  W["WHERE"] --> E["Cột bằng: nhảy tới một điểm"]
  E --> R["Cột range: đọc một đoạn liền"]
  R --> F["Cột sau range: chỉ còn lọc từng entry"]
  F --> H["Đọc heap cho mỗi dòng khớp"]
```

Không riêng PostgreSQL: InnoDB, SQL Server, MongoDB đều dùng cây sắp theo khoá ghép.

| Hiện tượng | Gốc rễ |
| --- | --- |
| Có index mà vẫn Seq Scan | lấy phần lớn bảng, hoặc collation làm `LIKE` không thành range |
| Index đúng cột mà đọc hàng nghìn page | cột range đứng trước cột bằng |
| Vẫn còn Sort dù index có cột sort | cột trước nó là range, không phải bằng |
| Index Scan chậm hơn Seq Scan | dữ liệu rải rác, mỗi dòng một lần đọc heap |

## 3. Mô hình tư duy

**Ý chính:** trước khi tạo index, viết ra câu truy vấn, tỉ lệ dòng nó lấy và loại từng điều kiện (bằng, range, sort); thứ tự cột đi theo loại điều kiện.

| Công cụ | Dùng khi | Không dùng khi |
| --- | --- | --- |
| B-tree một cột | tra bằng, range, `ORDER BY ... LIMIT` trên phần nhỏ bảng | lấy phần lớn bảng |
| Composite `(bằng, range)` | nhiều điều kiện cùng lúc, một câu nóng | sắp cột theo cardinality |
| `INCLUDE` | bỏ bước đọc heap cho câu nóng, giữ nghĩa `UNIQUE` | cột hay đổi (mất HOT update) |
| Hash | chỉ tra bằng, khoá dài, đã đo | range, sort, unique |
| `pg_trgm` + GIN | `LIKE '%abc'`, tìm chuỗi con | cần chấm điểm, tìm kiếm ngôn ngữ |
| BRIN | cột thời gian ghi theo thứ tự | dữ liệu lộn xộn, tra một dòng |
| Không index (bảng tổng hợp, replica) | báo cáo quét phần lớn bảng | câu trong request |

Index không có câu truy vấn nào đi kèm là index thừa: nó chỉ thêm một lần ghi cho mọi `INSERT`.

::::deep[Case study: thiết kế index cho schema đặt vé máy bay]
**Đề:** schema đặt vé kiểu bộ demo; đọc nhiều hơn ghi khoảng 20 lần, đặt vé phải nhanh lúc mở bán, báo cáo doanh thu chạy ban đêm, không thêm index "phòng khi cần".

| # | Truy vấn | Index |
| --- | --- | --- |
| Q1 | Tìm chuyến: `departure_airport = ? AND arrival_airport = ? AND scheduled_departure` trong một ngày, sắp theo giờ | `flights (departure_airport, arrival_airport, scheduled_departure)`: hai cột bằng trước, range và sort sau cùng |
| Q2 | Danh sách vé của một booking | `tickets (book_ref)`: PostgreSQL **không tự tạo** index cho foreign key |
| Q3 | Hành khách trên một chuyến (check-in, xếp ghế) | `ticket_flights (flight_id)`: PK bắt đầu bằng `ticket_no` không giúp được |
| Q4 | Ghế đã được gán trên chuyến, chống gán trùng | `UNIQUE boarding_passes (flight_id, seat_no)`: vừa là ràng buộc nghiệp vụ, vừa là index |
| Q5 | Tra cứu theo giấy tờ hành khách | `tickets (passenger_id)`; nếu cần tìm theo một phần chuỗi thì thêm `pg_trgm` có cân nhắc |
| Q6 | Báo cáo doanh thu theo ngày đặt | Không thêm B-tree cho báo cáo đêm; dùng bảng tổng hợp theo ngày, hoặc BRIN nếu dữ liệu ghi theo thời gian |

**Đã chọn:** năm index cho Q1–Q5; Q6 quét phần lớn dữ liệu (bước 4) nên đi đường gián tiếp. Pull request thêm index phải kèm câu truy vấn và plan trước/sau.

Đây là dữ liệu demo để đo. Bài [Thiết kế database đặt vé máy bay](/posts/thiet-ke-database-dat-ve-may-bay) thiết kế schema từ đầu (sơ đồ ghế, ghế trống theo từng ghế hay bộ đếm, overbooking) và chọn index, có cả partial index trên ghế trống.

`bookings(book_ref PK, book_date, total_amount)`, `tickets(ticket_no PK, book_ref FK, passenger_id, passenger_name)`, `flights(flight_id PK, flight_no, scheduled_departure, departure_airport, arrival_airport, status, aircraft_code)`, `ticket_flights(ticket_no, flight_id, fare_conditions, amount, PK (ticket_no, flight_id))`, `boarding_passes(ticket_no, flight_id, seat_no, boarding_no)`.

:::pitfall[PostgreSQL không tự tạo index cho foreign key]{level=mid}
`REFERENCES bookings` chỉ tạo ràng buộc; index tự động chỉ có ở phía được tham chiếu (PK của `bookings`). Thiếu index trên `tickets.book_ref` thì "vé của một booking" phải seq scan. Tệ hơn, mỗi lần xoá hoặc đổi khoá một dòng `bookings`, PostgreSQL phải quét `tickets` để kiểm ràng buộc.

MySQL InnoDB thì tự tạo index cho cột FK nếu chưa có. Thói quen tốt: mọi cột FK đều có index, trừ khi bảng rất nhỏ hoặc không bao giờ join/xoá theo cột đó.
:::

:::tradeoff[Mỗi index thêm vào là thêm một lần ghi cho mọi INSERT]{level=senior}
- Lợi: một truy vấn đọc cụ thể nhanh hơn nhiều lần.
- Giá: mỗi `INSERT` và mỗi `UPDATE` chạm cột được index phải ghi thêm vào cây đó và sinh WAL. Index chiếm `shared_buffers`, đẩy dữ liệu khác khỏi cache; cột được index bị đổi làm mất HOT update; thêm việc cho `VACUUM`.
- Cách quyết định: gắn mỗi index với truy vấn và tần suất của nó; ưu tiên một composite phục vụ nhiều câu hơn nhiều index đơn; định kỳ xoá index có `idx_scan = 0` (sau khi chắc nó không phục vụ unique hay job hiếm). Dùng `CREATE INDEX CONCURRENTLY` để thêm index không chặn ghi trên production.
:::
::::

## 4. Trong PostgreSQL 18: bảy bước lab

**Ý chính:** mỗi bước so bản sao không index với bản có index, đoán trước rồi mới chạy `EXPLAIN ANALYZE`; số đo trên PostgreSQL 18.7.

```bash
docker run -d --name pg-lab -e POSTGRES_USER=lab -e POSTGRES_PASSWORD=lab -e POSTGRES_DB=demo postgres:18
docker exec -it pg-lab psql -U lab -d demo
```

```sql
CREATE TABLE tickets0 AS TABLE tickets;          -- bản sao không index, không constraint
VACUUM ANALYZE tickets0;
EXPLAIN ANALYZE SELECT * FROM tickets0 WHERE ticket_no = '0005434508964';
-- PostgreSQL 18 tự in Buffers và "Index Searches", không cần ghi BUFFERS
```

| Bước | Câu hỏi | Kết quả |
| --- | --- | --- |
| 1 | Tra một vé, có và không có B-tree | ~29.000 page so với 4 page |
| 2 | Hash hay B-tree | `=`: 3 page so với 4; `>=`: hash không dùng được |
| 3 | `LIKE 'abc%'`, `LIKE '%abc'` | cần `COLLATE "C"`; hậu tố cần `pg_trgm` |
| 4 | 1 ngày, 1 tháng, 1 năm | 94% bảng: Seq Scan đúng, ép index chậm 9 lần |
| 5 | Thứ tự cột composite | 33 page so với 1.370 page |
| 6 | `ORDER BY` cùng range | range trên cột đầu vẫn phải Sort |
| 7 | Covering index `INCLUDE` | Index Only Scan, 4 page |

Database khác: MySQL InnoDB cùng quy tắc thứ tự cột, có skip scan từ 8.0.13 và không có bitmap scan; SQL Server có `INCLUDE` từ lâu.

::::deep[Chuẩn bị: hai cách lấy dữ liệu và script sinh dữ liệu]
- `CREATE TABLE tickets0 AS TABLE tickets` không chép index hay constraint.
- Thời gian là lần chạy đầu trên laptop: tin `Buffers` (số khối 8 KB đã đọc) hơn mili giây.
- Image `postgres:18` dùng collation `en_US.utf8` và `io_method = worker` (async I/O mới của bản 18, dùng cho seq scan, bitmap heap scan, `VACUUM`). Dữ liệu sinh bằng `random()` nên số dòng từng khoảng lệch vài phần trăm giữa các lần chạy.
- Trên PostgreSQL 17 trở về trước, ghi `EXPLAIN (ANALYZE, BUFFERS)` để có cùng thông tin. PostgreSQL 18 còn in `rows` có phần thập phân (`rows=0.33` khi chia cho 3 tiến trình song song).

Cách một: bộ **Airlines demo database** của Postgres Pro (bản "big", một năm dữ liệu, khoảng 2,1 triệu booking). Tải file `.sql` từ trang demodb của họ, `docker cp` vào container rồi `psql -U lab -f demo-big-en.sql`.

Cách hai, cũng là cách cho ra các số liệu trong bài: tự sinh dữ liệu cùng hình dạng (khoảng 30 giây).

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
::::

::::deep[Bước 1: không có index và có B-tree]
**Câu hỏi:** tìm một vé theo `ticket_no` trên bảng 3,1 triệu dòng, có và không có index.

```sql
EXPLAIN ANALYZE SELECT * FROM tickets0 WHERE ticket_no = '0005434508964';
CREATE INDEX tickets0_ticket_no_idx ON tickets0 (ticket_no);   -- 1,0 giây
EXPLAIN ANALYZE SELECT * FROM tickets0 WHERE ticket_no = '0005434508964';
```

| | Plan | Buffers | Thời gian |
| --- | --- | --- | --- |
| Không index | Parallel Seq Scan, 2 worker, bỏ 1.033.333 dòng mỗi tiến trình | ~29.000 page | 55–72 ms |
| B-tree | Index Scan, `cost=0.43..8.45`, `Index Searches: 1` | 4 page | 0,07 ms |

Nhanh hơn hàng trăm lần. Bảng gấp 10 lần thì B-tree chỉ cao thêm khoảng một tầng, nên số page gần như không đổi.
::::

::::deep[Bước 2: B-tree và hash index]
**Câu hỏi:** điều kiện bằng thì hash có nhanh hơn B-tree không? Range thì sao?

```sql
CREATE TABLE tickets1 AS TABLE tickets;
CREATE INDEX tickets1_ticket_no_hash ON tickets1 USING hash (ticket_no);   -- 3,5 giây (B-tree: 1,0 giây)
VACUUM ANALYZE tickets1;
EXPLAIN ANALYZE SELECT * FROM tickets1 WHERE ticket_no = '0005434508964';
EXPLAIN ANALYZE SELECT * FROM tickets1 WHERE ticket_no >= '0005438299000';
EXPLAIN ANALYZE SELECT * FROM tickets0 WHERE ticket_no >= '0005438299000';
```

| Truy vấn | B-tree (`tickets0`) | Hash (`tickets1`) |
| --- | --- | --- |
| `=` | Index Scan, cost 8.45, 4 page | Index Scan, cost 8.02, 3 page |
| `>=` (494 dòng) | Index Scan, 10 page, 0,2 ms | **không dùng được**, Parallel Seq Scan 163 ms |
| Kích thước index | 93 MB | 97 MB |

:::tradeoff[Hash index hay B-tree trong PostgreSQL]{level=mid}
- **Hash**: tra bằng nhỉnh hơn chút (3 page so với 4, cost 8.02 so với 8.45). Chỉ lưu mã hash 4 byte nên có thể nhỏ hơn với khoá dài, nhưng không với khoá ngắn như `char(13)` (97 MB so với 93 MB). Không hỗ trợ range, sắp xếp, `UNIQUE`, nhiều cột hay index-only scan. Chỉ an toàn từ PostgreSQL 10, khi hash index được ghi WAL (trước đó không crash-safe, không replicate).
- **B-tree**: phục vụ `=`, range, `ORDER BY`, prefix `LIKE`, unique, composite.
- Mặc định B-tree. Chỉ cân nhắc hash cho cột chỉ tra bằng, khoá dài (URL, token), bảng rất lớn, và sau khi đã đo.
:::
::::

::::deep[Bước 3: LIKE, collation và pg_trgm]
**Câu hỏi:** index thường trên `passenger_id` có phục vụ `LIKE '6074 12%'` không? Còn `LIKE '%57 003177'`?

Collation (quy tắc so sánh chuỗi) ngôn ngữ như `en_US.utf8`, mặc định của image Docker, không sắp theo thứ tự byte, nên B-tree thường không đổi được prefix `LIKE` thành range.

```sql
CREATE INDEX tickets0_pid_idx ON tickets0 (passenger_id);
EXPLAIN SELECT * FROM tickets0 WHERE passenger_id = '3453 429919';     -- Index Scan
EXPLAIN SELECT * FROM tickets0 WHERE passenger_id LIKE '6074 12%';     -- Parallel Seq Scan!
```

Cần index theo thứ tự byte; planner sẽ tự đổi prefix thành range:

```sql
CREATE INDEX tickets0_pid_c_idx ON tickets0 (passenger_id COLLATE "C");
-- hoặc: CREATE INDEX ... ON tickets0 (passenger_id text_pattern_ops);
EXPLAIN ANALYZE SELECT * FROM tickets0 WHERE passenger_id LIKE '6074 12%';
```

```text
Index Scan using tickets0_pid_c_idx on tickets0  (actual time=0.107..0.225 rows=3.00 loops=1)
  Index Cond: (((passenger_id)::text >= '6074 12'::text) AND ((passenger_id)::text < '6074 13'::text))
  Filter: ((passenger_id)::text ~~ '6074 12%'::text)
  Index Searches: 1
  Buffers: shared read=6
```

Wildcard đứng đầu (`'%57 003177'`) không cho cây điểm bắt đầu: vẫn Parallel Seq Scan 114 ms. Tìm hậu tố hay chuỗi con thì dùng **trigram index** (index trên từng bộ ba ký tự):

```sql
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX tickets0_pid_trgm ON tickets0 USING gin (passenger_id gin_trgm_ops);  -- 3,1 giây, 74 MB
EXPLAIN ANALYZE SELECT * FROM tickets0 WHERE passenger_id LIKE '%57 003177';
-- Bitmap Index Scan on tickets0_pid_trgm → Bitmap Heap Scan, 285 page, 7 ms
```

:::pitfall[Index B-tree thường không phục vụ LIKE 'abc%' khi database dùng collation khác C]{level=mid}
Với `en_US.UTF-8` (mặc định của nhiều bản cài), `CREATE INDEX ON t (col)` phục vụ `col = ?` nhưng **không** phục vụ `col LIKE 'abc%'`; plan lặng lẽ rơi về Seq Scan.

- Cần index riêng với `COLLATE "C"` hoặc `text_pattern_ops`. Index đó lại không phục vụ `ORDER BY col` theo collation ngôn ngữ.
- `'%abc'` thì không B-tree nào cứu được: dùng `pg_trgm` với GIN (đọc nhanh, ghi chậm hơn) hoặc GiST, hoặc expression index trên `reverse(col)` nếu chỉ tìm hậu tố.
- MySQL InnoDB dùng được index cho `LIKE 'abc%'` với collation thông thường.
:::

`pg_trgm` không chấm điểm độ liên quan, không có analyzer tiếng Việt có dấu, không gợi ý khi gõ. Cần những thứ đó, hoặc tải tìm kiếm bắt đầu ảnh hưởng database giao dịch, thì xem [Elasticsearch: analyzer, inverted index và mapping](/posts/elasticsearch-indexing-co-ban) (mở đầu bằng trade-off "PostgreSQL hay thêm Elasticsearch").
::::

::::deep[Bước 4: khi nào planner bỏ index]
**Câu hỏi:** có index trên `book_date`. Một ngày, một tháng, một năm dùng plan gì? Tự đoán trước.

```sql
CREATE TABLE bookings0 AS TABLE bookings;
CREATE INDEX bookings0_book_date_idx ON bookings0 (book_date);
VACUUM ANALYZE bookings0;
EXPLAIN ANALYZE SELECT * FROM bookings0
WHERE book_date >= '2017-03-01' AND book_date < '2017-03-02';     -- đổi khoảng: 1 ngày / 1 tháng / 1 năm
```

| Khoảng | Số dòng (tỉ lệ bảng) | Plan | Buffers | Thời gian |
| --- | --- | --- | --- | --- |
| 1 ngày | 5.461 (0,26%) | Bitmap Heap Scan, 4.523 heap block | ~4.540 | 19 ms |
| 1 tháng | 166.448 (8%) | Bitmap Heap Scan, 13.376 heap block | ~13.830 | 72 ms |
| 1 năm | 1.965.028 (94%) | **Seq Scan** | 13.385 | 132 ms |
| 1 năm, ép index (`enable_seqscan`, `enable_bitmapscan` = off) | 1.965.028 | Index Scan | **1.970.265** | 1.194 ms |

`correlation` đo thứ tự dòng trên đĩa khớp thứ tự cột tới đâu (1 = khớp, 0 = lộn xộn). `book_date` là 0,005: 5.461 dòng của một ngày rải trên 4.523 page.

Một năm: Index Scan chạm heap gần 2 triệu lần, Seq Scan đọc 13.385 page đúng một lần. Planner đúng.

:::pitfall[Index chỉ có lợi khi lấy một phần nhỏ của bảng]{level=mid}
Một năm: Seq Scan 132 ms, ép index 1.194 ms. Ngưỡng chuyển plan phụ thuộc correlation, độ rộng dòng, `random_page_cost` và lượng dữ liệu trong cache. Thường là vài phần trăm bảng với dữ liệu rải rác, có thể cao hơn nhiều khi dữ liệu ghi theo thứ tự. Báo cáo quét phần lớn bảng thì dùng cách khác: bảng tổng hợp, partition theo thời gian, hoặc chạy trên replica.
:::

:::til[BRIN index: vài trăm KB cho cột thời gian ghi theo thứ tự]{level=senior}
Dữ liệu insert theo thời gian (log, event, giao dịch) có `correlation` gần 1. Khi đó **BRIN** (`CREATE INDEX ... USING brin (created_at)`) chỉ lưu min/max của mỗi khối 128 page: vài trăm KB cho hàng trăm triệu dòng, thay vì vài GB như B-tree, mà range scan theo thời gian vẫn hiệu quả. Đổi lại, BRIN vô dụng khi dữ liệu lộn xộn (như `book_date` ngẫu nhiên ở đây) và không phục vụ tra một dòng.
:::
::::

::::deep[Bước 5: thứ tự cột trong composite index]
Range trên một cột chỉ khoanh vùng tới cột đó, cột sau chỉ còn lọc. Loại điều kiện quyết định thứ tự, không phải cardinality (số giá trị khác nhau).

**Câu hỏi:** `total_amount >= 400000 AND book_date` trong một ngày: `(book_date, total_amount)` hay `(total_amount, book_date)`?

```sql
SELECT count(DISTINCT book_date), count(DISTINCT total_amount) FROM bookings;   -- 2.100.000 và 5.667
SELECT count(*) FROM bookings WHERE total_amount >= 400000;                      -- 342.393 (16%)

CREATE INDEX bookings0_date_amount ON bookings0 (book_date, total_amount);
CREATE TABLE bookings1 AS TABLE bookings;
CREATE INDEX bookings1_amount_date ON bookings1 (total_amount, book_date);
-- cùng một câu trên hai bảng:
-- WHERE total_amount >= 400000 AND book_date >= '2017-03-01' AND book_date < '2017-03-02'
```

| Index | Plan | Page index đọc | Thời gian |
| --- | --- | --- | --- |
| `(book_date, total_amount)` | Bitmap Index Scan, `Index Searches: 1` | **33** | 4,9 ms |
| `(total_amount, book_date)` | Bitmap Index Scan, `Index Searches: 28` | **1.370** | 10,8 ms (5,7 ms khi cache nóng) |

Cả hai plan đều in **cả hai điều kiện** trong `Index Cond`; khác ở vùng phải đọc: mọi entry `total_amount >= 400000` (16% index) so với chỉ một ngày (0,26%). `Index Searches: 28` là skip scan của PostgreSQL 18 nhảy qua vài đoạn, nhưng vẫn phải đọc gần hết 16% index.

Đổi thành `total_amount = 450000`, `book_date` trong một tháng: thứ hạng đảo ngược.

| Index | Page đọc | Thời gian |
| --- | --- | --- |
| `(total_amount, book_date)` | 3 page index + 22 page heap | 0,16 ms |
| `(book_date, total_amount)` | 663 page | 5,8 ms |

:::pitfall["Cột high cardinality đặt trước" là quy tắc sai cho composite index]{level=senior}
1. Cột so sánh **bằng** đặt trước.
2. Cột **range** hoặc sort đặt sau cùng: sau range trên cột thứ k, cột k+1 trở đi chỉ lọc.
3. Nhiều range: range **hẹp nhất trên dữ liệu thật** trước.

Đừng tin `Index Cond` liệt kê đủ cột: nhìn `Buffers`.
:::

Cardinality chỉ gợi ý selectivity (tỉ lệ dòng mà điều kiện giữ lại) của điều kiện bằng; selectivity của điều kiện thật mới cần đo.

Điểm tốt: điều kiện cột thứ hai vẫn được kiểm **ngay trong index**, trước khi đọc heap (MySQL gọi là **index condition pushdown**, `Using index condition`; PostgreSQL làm tương tự). Nhờ vậy một composite index phục vụ được nhiều câu.
::::

::::deep[Skip scan của PostgreSQL 18: khi nào cứu, khi nào hại]
PostgreSQL 18 thêm **skip scan** cho B-tree: thiếu điều kiện trên cột đầu, planner vẫn dùng index bằng cách nhảy qua từng giá trị của cột đầu. MySQL có từ 8.0.13 (`Using index for skip scan`). PostgreSQL 17 trở về trước chỉ có thể quét toàn bộ index hoặc bỏ index.

| Index | Câu | Plan trên PostgreSQL 18.7 |
| --- | --- | --- |
| `tickets2 (passenger_name, ticket_no)`, cột đầu 8 giá trị | `WHERE ticket_no = ?` | Index Scan, `Index Searches: 17`, 69 page, 0,05 ms |
| `bookings1 (total_amount, book_date)`, cột đầu 5.667 giá trị | `WHERE book_date` trong một ngày | Bitmap Index Scan, `Index Searches: 1958`, 10.522 page index + 4.523 page heap; cache lạnh 212–316 ms, cache nóng 38 ms |

Dòng hai đọc **nhiều page hơn** cả bảng (15.045 so với 13.385), và đọc ngẫu nhiên: mỗi lần nhảy là một lần đi từ gốc cây. Cùng dữ liệu, PostgreSQL 17.12 chọn Parallel Seq Scan, 41–53 ms.

Skip scan hợp khi cột đầu ít giá trị (trạng thái, tenant nhỏ, loại); nó không thay việc đặt đúng thứ tự cột. Đọc dòng `Index Searches` để biết có skip scan và nó nhảy bao nhiêu lần.
::::

::::deep[Bước 6: ORDER BY cùng với range]
**Câu hỏi:** thêm `ORDER BY book_ref` vào câu ở bước 5. Index nào giúp bỏ Sort?

```sql
-- Với (book_date, total_amount): Sort (quicksort 58kB) trên 853 dòng phía trên Bitmap Heap Scan, 7,3 ms
DROP INDEX bookings0_date_amount;
CREATE INDEX bookings0_date_ref_amount ON bookings0 (book_date, book_ref, total_amount);
VACUUM ANALYZE bookings0;
EXPLAIN ANALYZE SELECT * FROM bookings0
WHERE book_date >= '2017-03-01' AND book_date < '2017-03-02' AND total_amount >= 400000
ORDER BY book_ref;
```

```text
Sort  (actual time=0.704..0.723 rows=853.00 loops=1)
  Sort Key: book_ref
  Sort Method: quicksort  Memory: 58kB
  ->  Index Only Scan using bookings0_date_ref_amount on bookings0  (actual time=0.037..0.366 rows=853.00 loops=1)
        Heap Fetches: 0
        Index Searches: 1
        Buffers: shared hit=3 read=30
```

Index Only Scan nhanh hơn gần 10 lần (index chứa đủ ba cột), nhưng **Sort vẫn còn**: index xếp `book_ref` **trong từng giá trị `book_date`**, mà một ngày có hàng nghìn timestamp. Kiểm chứng: `ORDER BY book_date LIMIT 20` trên cùng index không có Sort, dừng sau 5 page.

Index `(book_date, book_ref)` **không** giúp `WHERE book_date BETWEEN ... ORDER BY book_ref` bỏ Sort. Index chỉ cho thứ tự cột k+1 khi cột 1..k đều là bằng, ví dụ `(customer_id, created_at)` cho `WHERE customer_id = ? ORDER BY created_at DESC LIMIT 20`.

Range + sort theo cột khác thì chọn: index cho range rồi sort (rẻ khi kết quả nhỏ, như 853 dòng), hoặc index theo cột sort rồi lọc (chỉ tốt với `LIMIT` nhỏ, điều kiện không quá hiếm). Hai index riêng không kết hợp được để vừa lọc vừa giữ thứ tự: BitmapAnd làm mất thứ tự.

Với hai index riêng `(book_date)` và `(book_ref)` cộng `LIMIT 20`, planner đi index `book_ref` theo thứ tự rồi lọc `book_date`: bỏ 6.777 dòng, ~6.800 page, 3,8 ms (đo trên PostgreSQL 16). Plan này chỉ tốt khi dòng khớp rải đều; với một ngày hiếm dữ liệu, nó có thể đi gần hết index.
::::

::::deep[Bước 7: covering index với INCLUDE]
Covering index chứa đủ cột câu query cần nên bỏ được bước đọc bảng (Index Only Scan); `INCLUDE` thêm cột vào lá mà không đổi khoá.

**Câu hỏi:** `SELECT seat_no, fare_conditions FROM seats0 WHERE aircraft_code = '733'` với unique index `(aircraft_code, seat_no)`. Làm sao bỏ bước đọc bảng?

```sql
CREATE TABLE seats0 AS TABLE seats;
CREATE UNIQUE INDEX seats0_pk ON seats0 (aircraft_code, seat_no);
VACUUM ANALYZE seats0;
EXPLAIN ANALYZE SELECT seat_no, fare_conditions FROM seats0 WHERE aircraft_code = '733';
-- Bitmap Heap Scan: 3 page index + 12 page heap (cần fare_conditions)

DROP INDEX seats0_pk;
CREATE UNIQUE INDEX seats0_pk ON seats0 (aircraft_code, seat_no) INCLUDE (fare_conditions);
VACUUM ANALYZE seats0;
EXPLAIN ANALYZE SELECT seat_no, fare_conditions FROM seats0 WHERE aircraft_code = '733';
-- Index Only Scan using seats0_pk, Heap Fetches: 0, 4 page
```

Luôn kiểm tên bảng trong plan (`on seats0`), kẻo đọc nhầm plan của `seats`.

:::tradeoff[INCLUDE hay thêm cột vào khoá của index]{level=senior}
- **`INCLUDE (col)`** (PostgreSQL 11+, SQL Server có từ lâu): cột chỉ nằm ở lá, không tham gia sắp xếp. Giữ nguyên nghĩa `UNIQUE` của khoá (thêm `fare_conditions` vào khoá thì unique thành trên ba cột, sai nghĩa). Tầng trong của cây nhỏ hơn. Không tìm hay sắp xếp được theo cột đó.
- **Thêm vào khoá `(a, b, c)`**: phục vụ cả lọc và `ORDER BY c` khi `a`, `b` là điều kiện bằng; nhưng đổi unique và tăng kích thước mọi tầng.
- Cả hai làm index to hơn và phải cập nhật mỗi khi cột đổi (mất HOT update, kiểu update không phải sửa index, nếu cột hay đổi). Chỉ "cover" các câu nóng nhất. InnoDB không có `INCLUDE`, nhưng PK luôn có sẵn trong secondary index, nên chỉ thêm cột vào khoá.
:::
::::

::::deep[Bước 5 trên MySQL 8.4 và số đo cũ trên PostgreSQL 16]
**MySQL 8.4, 1 triệu dòng.** `EXPLAIN ANALYZE` cho thấy MySQL không có bitmap scan; cả hai index đều là `Covering index range scan`.

- `(book_date, total_amount)`: range scan đọc **2.532** entry để ra 402 dòng (0,36 ms).
- `(total_amount, book_date)`: đọc **162.557** entry cho cùng 402 dòng (21 ms).

Thứ hạng giống PostgreSQL vì cùng là B+tree khoanh vùng theo cột đầu. Plan ghi "Covering index" dù câu là `SELECT *`, vì bảng chỉ có ba cột và secondary index của InnoDB luôn chứa PK (`book_ref`). Khi index không cover, cột `Extra` của `EXPLAIN` hiện `Using index condition` cho điều kiện cột thứ hai (ICP). Chưa chạy lại trên MySQL 9.7 LTS.

**PostgreSQL 16.** Bản đầu của lab chạy trên PostgreSQL 16 với cùng script; số page gần như trùng bản 18, thời gian khác vì máy và cache:

| Đo | PostgreSQL 16 | PostgreSQL 18.7 |
| --- | --- | --- |
| Bước 1, không index | ~29.600 page, ~98 ms | ~29.000 page, 55–72 ms |
| Bước 1, B-tree | 4 page, ~0,5 ms | 4 page, 0,07 ms |
| Bước 4, 1 năm ép index | 1.970.356 page, 922 ms | 1.970.265 page, 1.194 ms |
| Bước 5, `(book_date, total_amount)` | 24 page, 0,8 ms | 33 page, 4,9 ms |
| Bước 5, `(total_amount, book_date)` | 1.309 page, 17 ms | 1.370 page, 10,8 ms |
| Bước 5 đảo, `(book_date, total_amount)` | 653 page, 5,1 ms | 663 page, 5,8 ms |
::::

## 5. Làm việc với AI

**Ý chính:** AI viết `CREATE INDEX` rất nhanh và hay sắp cột theo "cardinality cao trước"; phần bạn giữ là câu truy vấn thật, plan trước/sau và giá ghi.

**Giao cho AI:** sinh dữ liệu giả cùng hình dạng, viết script `EXPLAIN ANALYZE` cho từng biến thể, tóm tắt plan dài thành bảng, liệt kê index có `idx_scan = 0`.

**Tự kiểm trong code AI viết:**

- [ ] Mỗi index mới đi kèm câu truy vấn nó phục vụ và plan trước/sau.
- [ ] Thứ tự cột: điều kiện bằng trước, range hoặc sort sau cùng.
- [ ] So `Buffers` (nhất là phần `read`), không chỉ so mili giây của một lần chạy.
- [ ] Tên bảng trong plan đúng bảng bạn định đo.
- [ ] Migration dùng `CREATE INDEX CONCURRENTLY` và không nằm trong transaction.
- [ ] Không trùng với index đã có (index `(a)` thừa khi đã có `(a, b)`).
- [ ] `LIKE 'abc%'` trên database collation khác `C` có `text_pattern_ops` hoặc `COLLATE "C"`.

**Prompt mẫu:**

```text
Câu dưới đây chạy 200 lần/giây trên PostgreSQL 18, bảng bookings 2 triệu dòng.
1. Phân loại từng điều kiện: bằng, range hay sort; ước lượng tỉ lệ dòng mỗi điều kiện giữ lại.
2. Đề xuất tối đa hai index, nêu thứ tự cột và lý do theo loại điều kiện, không theo cardinality.
3. Viết script tạo bản sao bảng, tạo từng index, chạy EXPLAIN ANALYZE và in Buffers.
4. Nêu giá ghi: index nào làm chậm INSERT, index nào làm mất HOT update.
Chưa viết migration cho tới khi tôi xem số page.
```

## 6. Bài tập thời AI

**Ý chính:** luyện đọc plan và chọn index, không luyện gõ `CREATE INDEX`.

### Bài 1: Duyệt index AI đề xuất

AI đề xuất index dưới đây, kèm giải thích "đặt `created_at` trước vì cardinality cao hơn `status` (3 giá trị)":

```sql
-- WHERE status = 'PAID' AND created_at >= now() - interval '1 day'
-- ORDER BY created_at DESC LIMIT 50
CREATE INDEX orders_created_status ON orders (created_at, status);
```

Tìm lỗi, nêu cách chứng minh bằng plan, rồi sửa.

::::deep[Lời giải Bài 1]
Lỗi: `created_at` là range nên `status` đứng sau chỉ còn lọc. Index đọc mọi đơn trong một ngày của cả ba trạng thái rồi bỏ hai phần ba.

Sửa: `CREATE INDEX CONCURRENTLY orders_status_created ON orders (status, created_at DESC)`. Cột bằng trước, nên index trả đúng thứ tự `created_at DESC` cho một `status`: plan là Index Scan có `Limit`, không Sort, dừng sau vài page.

Chứng minh: chạy `EXPLAIN ANALYZE` với cả hai index trên bản sao bảng, so `Buffers` của node index và sự có mặt của node `Sort`. Index cũ chỉ giữ lại khi có câu thật cần nó.
::::

### Bài 2: Chọn trong ba index AI đề xuất cho màn hình "chuyến bay khởi hành hôm nay"

Câu cần phục vụ:

```sql
SELECT flight_no, scheduled_departure, status FROM flights
WHERE departure_airport = 'SGN'
  AND scheduled_departure >= current_date AND scheduled_departure < current_date + 1
ORDER BY scheduled_departure;
-- (a) (scheduled_departure, departure_airport)
-- (b) (departure_airport, scheduled_departure) INCLUDE (flight_no, status)
-- (c) hai index riêng (departure_airport) và (scheduled_departure)
```

Chọn một, loại hai cái kia có lý do, và nói khi nào bỏ `status` khỏi `INCLUDE`.

::::deep[Lời giải Bài 2]
Chọn (b): `CREATE INDEX ON flights (departure_airport, scheduled_departure) INCLUDE (flight_no, status)`.

- Cột bằng `departure_airport` trước, range/sort `scheduled_departure` sau. Cột đầu là bằng nên thứ tự `scheduled_departure` được giữ, không cần Sort.
- `INCLUDE` cho Index Only Scan nếu bảng được vacuum đều.
- (a) đặt range trước: đọc mọi chuyến trong ngày của mọi sân bay rồi lọc.
- (c) phải BitmapAnd hai index, mất thứ tự nên vẫn Sort, và ghi hai cây cho mỗi `INSERT`.
- Nếu `status` đổi liên tục trong ngày (DELAYED, BOARDING...), cân nhắc bỏ nó khỏi `INCLUDE` để giữ HOT update, chấp nhận đọc heap cho vài chục dòng.
::::

### Bài 3: Đọc một sự cố sau khi nâng cấp

Nâng từ PostgreSQL 17 lên 18 xong, job báo cáo lúc 2 giờ sáng chậm từ ~50 ms lên 200–300 ms; chạy lại ngay thì 38 ms. Plan lần chậm:

```text
Bitmap Heap Scan on bookings1  (actual time=126.051..315.726 rows=5461.00 loops=1)
  Buffers: shared hit=3904 read=11141
  ->  Bitmap Index Scan on bookings1_amount_date  (actual time=...)
        Index Cond: ((book_date >= '2017-03-01') AND (book_date < '2017-03-02'))
        Index Searches: 1958
        Buffers: shared hit=3904 read=6618
```

Chẩn đoán, giải thích vì sao lần hai nhanh, việc làm trong 15 phút và cách sửa gốc.

::::deep[Lời giải Bài 3]
- **Chẩn đoán:** câu không có điều kiện trên `total_amount`, cột đầu của index. PostgreSQL 17 không dùng được index này nên chọn Seq Scan (đọc tuần tự 13.385 page). PostgreSQL 18 dùng skip scan: `Index Searches: 1958` là gần 2.000 lần đi từ gốc cây, tổng ~15.000 page đọc ngẫu nhiên.
- **Vì sao lần hai nhanh:** lần hai mọi page đã ở `shared_buffers` (`read` về 0), đọc ngẫu nhiên không còn tốn. Job ban đêm luôn gặp cache lạnh, nên đo bằng `Buffers` và phần `read`, không đo bằng lần chạy thứ hai.
- **15 phút tới:** xác nhận bằng `EXPLAIN ANALYZE` trên replica; nếu cần cứu ngay, `SET enable_bitmapscan = off` (và `enable_indexscan`) trong phiên của job báo cáo, không đặt toàn server.
- **Sửa gốc:** thêm index đúng cho câu này, `(book_date)` hoặc `(book_date, total_amount)` (bước 5), hoặc chuyển báo cáo sang bảng tổng hợp. Sau nâng cấp, kiểm cả thống kê: `pg_upgrade` của bản 18 giữ thống kê thường nhưng không giữ extended statistics, cần `ANALYZE` lại các bảng có `CREATE STATISTICS`.
::::

## Ghi nhớ

- [ ] Tin `Buffers` hơn mili giây; số page B-tree gần như không tăng theo bảng.
- [ ] Mặc định B-tree; hash chỉ cho `=`, khoá dài, và sau khi đã đo.
- [ ] Collation khác `C`: `LIKE 'abc%'` cần `text_pattern_ops`; `'%abc'` cần `pg_trgm`.
- [ ] Lấy phần lớn bảng, `correlation` thấp: Seq Scan là đúng.
- [ ] Composite: bằng trước, range/sort sau cùng; "high cardinality trước" là sai.
- [ ] Đọc `Index Searches` để biết skip scan có đang giúp hay đang hại.
- [ ] Range trên cột đầu vẫn phải Sort; `INCLUDE` giữ nghĩa `UNIQUE`, khác thêm cột vào khoá.
- [ ] Duyệt index AI đề xuất theo mục 5, đòi plan trước/sau.

## Tham khảo

- [PostgreSQL 18 release notes](https://www.postgresql.org/docs/18/release-18.html): skip scan, `BUFFERS` mặc định trong `EXPLAIN ANALYZE`, số lần tra index, async I/O, `pg_upgrade` giữ thống kê.
- [PostgreSQL 18: Using EXPLAIN](https://www.postgresql.org/docs/18/using-explain.html)
- [PostgreSQL 18: Multicolumn indexes](https://www.postgresql.org/docs/18/indexes-multicolumn.html)
- [MySQL 8.4: Skip Scan Range Access Method](https://dev.mysql.com/doc/refman/8.4/en/range-optimization.html#range-access-skip-scan)

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| selectivity | /səˌlekˈtɪvəti/ | độ chọn lọc của điều kiện | "What matters is the selectivity of the actual predicate, not the column's cardinality." |
| leading column | /ˈliːdɪŋ ˈkɒləm/ | cột đầu của index | "A range on the leading column means the second column can't narrow the scan." |
| equality predicate | /iˈkwɒləti ˈpredɪkət/ | điều kiện so sánh bằng | "Equality predicates go first, the range column goes last." |
| covering index | /ˈkʌvərɪŋ ˈɪndeks/ | index chứa đủ cột cần | "With INCLUDE it becomes a covering index and we get an index-only scan." |
| collation | /kəˈleɪʃn/ | quy tắc so sánh và sắp xếp chuỗi | "The database uses a linguistic collation, so a plain B-tree can't serve LIKE prefixes." |
| trigram | /ˈtraɪɡræm/ | bộ ba ký tự | "For a leading wildcard I'd use a trigram GIN index." |
| skip scan | /skɪp skæn/ | quét index nhảy qua từng giá trị cột đầu | "Skip scan only pays off when the leading column has few distinct values." |
| write amplification | /raɪt ˌæmplɪfɪˈkeɪʃn/ | một lần ghi kéo theo nhiều lần ghi | "Every extra index adds write amplification to the booking transaction." |
| foreign key index | /ˈfɒrən kiː ˈɪndeks/ | index trên cột khoá ngoại | "Postgres doesn't create foreign key indexes for you." |
