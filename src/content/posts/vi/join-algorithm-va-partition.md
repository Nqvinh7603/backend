---
title: "JOIN chạy thế nào (nested loop, hash join, merge join) và khi nào partition bảng"
description: "Ba thuật toán join và khi nào database chọn từng cái, hash join tràn đĩa, bẫy LEFT JOIN với WHERE, join decomposition, partition khác sharding ra sao, giới hạn của MySQL partitioning, và các bậc xử lý một bảng quá lớn."
date: 2026-11-18
area: database
level: senior
kind: concept
series: backend-advanced
tags: [nested-loop-join, hash-join, merge-join, table-partitioning, partition-pruning, sharding]
---

> Cụm bài **Tối ưu truy vấn**: [1. SQL chạy thế nào và đọc execution plan](/posts/sql-chay-the-nao-va-execution-plan) · [2. Lab index PostgreSQL trên dataset hãng bay](/posts/explain-analyze-postgres-thuc-hanh) · **3. Thuật toán JOIN và partition**

Bạn viết `JOIN`, database tự chọn **cách** ghép hai bảng: cùng câu `bookings JOIN tickets`, nested loop mất 3,7 giây còn hash join 0,7 giây. Bài này giúp bạn đọc ba thuật toán join trong plan, tránh bẫy khi viết join, và biết khi nào partition (chia bảng lớn thành nhiều mảnh) thay vì shard. Plan bên dưới là output thật của PostgreSQL 16 và MySQL 8.4 trên dataset của [bài 2](/posts/explain-analyze-postgres-thuc-hanh) (2,1 triệu `bookings`, 3,1 triệu `tickets`).

Nên đọc trước: [ERD, JOIN, GROUP BY](/posts/database-erd-join-group-by) · [Index, EXPLAIN, N+1 và phân trang](/posts/database-phan-3) · [bài 1](/posts/sql-chay-the-nao-va-execution-plan).

:::summary
- Nested loop: mỗi dòng ngoài tra bảng trong; **cần index** ở bảng trong, hợp `LIMIT`.
- Hash join: build từ input nhỏ, probe bằng input lớn; **cần bộ nhớ**, thiếu thì tràn đĩa (`Batches > 1`).
- Merge join: đi song song hai input đã sắp xếp; PostgreSQL dùng thường, **MySQL không có**.
- Điều kiện trên bảng bên phải đặt ở `WHERE` biến `LEFT JOIN` thành `INNER JOIN`.
- Partition chia bảng trong **một** server; shard chia qua **nhiều** server để tăng khả năng ghi.
- Bẫy partition: PK/unique phải chứa partition key; truy vấn thiếu key đọc mọi partition.
- Bảng quá lớn: leo từng bậc, từ viết lại query tới đổi database.

**Hình dung:** nested loop tra từ điển từng từ; hash join chép danh sách nhỏ lên bảng rồi dò danh sách lớn; merge join là hai người cùng dò hai danh sách xếp ABC.
:::

::::sheet
### Ba thuật toán join
Database join bằng ba cách. Không cách nào luôn thắng; **optimizer** chọn theo số dòng ước lượng và index có sẵn.

| Thuật toán | Cần gì | Hợp khi |
| --- | --- | --- |
| Nested loop | Index ở bảng trong | Ít dòng, có `LIMIT` |
| Hash join | Bộ nhớ (`work_mem`) | Join phần lớn hai bảng lớn |
| Merge join | Hai input đã sắp xếp | PostgreSQL; MySQL không có |

### Hash join chạy thế nào
Pha **build** đọc input nhỏ vào hash table theo khoá join; pha **probe** đọc input lớn và tra bảng. O(n + m), không cần index, nhưng thiếu bộ nhớ thì **tràn đĩa** (`Batches > 1`).

```mermaid
flowchart TD
  S["Input nhỏ"] -->|build| H["Hash table theo khoá join"]
  L["Input lớn, từng dòng"] -->|probe| H
  H --> R["Dòng khớp"]
  H -.->|"vượt work_mem"| D["Tràn đĩa: Batches > 1"]
```

### Viết JOIN cho đúng
Optimizer tự sắp thứ tự bảng; việc của bạn là index cột trong `ON` và đặt điều kiện đúng chỗ. Điều kiện trên bảng phải ở **`WHERE`** biến `LEFT JOIN` thành `INNER JOIN`.

```sql
-- Sai: mất user chưa có đơn
SELECT u.id, o.id FROM users u
LEFT JOIN orders o ON o.user_id = u.id
WHERE o.status = 'PAID';
-- Đúng: lọc ở ON
LEFT JOIN orders o ON o.user_id = u.id
               AND o.status = 'PAID';
```

### Partition hay shard
**Partition** chia bảng thành nhiều mảnh trong **một** server: đọc ít hơn, xoá dữ liệu cũ rẻ. **Shard** chia qua **nhiều** server để tăng khả năng ghi.

- Một tháng: 188 ms còn 11,6 ms nhờ pruning
- Bỏ một tháng: `DELETE` 316 ms, `DETACH` 2 ms
- PK/unique phải chứa partition key
- Không lọc theo key: quét cả 15 partition

### Bảng quá lớn thì làm gì
Đo trước, rồi **leo từng bậc**, chỉ lên bậc tiếp khi bậc hiện tại không đủ. Mỗi bậc đắt và khó quay lại hơn bậc trước.

```mermaid
flowchart TD
  A["Viết lại query"] --> B["Index"]
  B --> C["Archive"]
  C --> D["Cache"]
  D --> E["Read replica"]
  E --> F["Partition, shard"]
  F --> G["Database khác"]
```

### Ghi nhớ
- Nested loop cần index ở bảng trong.
- Hash join không cần index, cần bộ nhớ.
- Partition: một server; shard: nhiều server.
- Leo từng bậc, đừng nhảy thẳng tới sharding.
### Điểm phỏng vấn
- Khi nào hash join thắng? → Join phần lớn hai bảng lớn, điều kiện bằng.
- `Batches: 4` ở node Hash? → Build không vừa `work_mem`, tràn đĩa.
- Partition `orders` theo ngày hỏng gì? → Unique, FK, truy vấn thiếu key.
### Lỗi thường gặp
- Lọc bảng bên phải của `LEFT JOIN` ở `WHERE`.
- Partition bảng nhỏ hoặc bảng truy vấn chủ yếu theo id.
- Quên `work_mem` tính cho từng node, không phải từng truy vấn.
::::


## 1. Nested loop join

**Ý chính:** mỗi dòng outer tìm dòng khớp ở inner; chi phí ≈ số dòng outer × một lần tìm, nên inner phải có index trên cột join.

```text
for each row b in bookings where <điều kiện của b>:          -- outer
    for each row t in tickets where t.book_ref = b.book_ref:  -- inner: tra index nếu có
        emit (b, t)
```

Không có index thì mỗi dòng outer quét cả inner. Chạy với mọi điều kiện join (`<`, `BETWEEN`, `LIKE`), trả dòng đầu gần như ngay.

Ép PostgreSQL dùng nested loop cho 132.789 booking có `total_amount >= 500000`:

```text
Nested Loop  (actual time=1.378..428.104 rows=196171 loops=1)
  ->  Seq Scan on bookings b  (actual time=1.360..104.560 rows=132789 loops=1)
        Filter: (total_amount >= '500000'::numeric)
  ->  Index Only Scan using tickets_book_ref_idx on tickets t  (actual time=0.002..0.002 rows=1 loops=132789)
        Index Cond: (book_ref = b.book_ref)
```

Mỗi lookup 0,002 ms, nhân `loops=132789` thành khoảng 270 ms.

## 2. Hash join

**Ý chính:** **build** hash table từ input nhỏ, **probe** bằng input lớn: O(n + m), không cần index nhưng cần bộ nhớ.

```mermaid
flowchart LR
  subgraph Build["1. Build: input nhỏ hơn"]
    C["bookings đã lọc<br/>132.789 dòng"] --> H["Hash table<br/>key = book_ref"]
  end
  subgraph Probe["2. Probe: stream input lớn"]
    T["tickets<br/>3,1 triệu dòng"] --> L{"hash(book_ref)<br/>có trong bảng?"}
  end
  H -.-> L
  L -->|có| O["Trả dòng ghép"]
  L -->|không| X["Bỏ"]
```

Chỉ dùng cho điều kiện bằng (PostgreSQL), và phải build xong mới trả được dòng đầu.

```text
Hash Join  (actual time=148.566..728.749 rows=196171 loops=1)
  Hash Cond: (t.book_ref = b.book_ref)
  ->  Seq Scan on tickets t  (actual time=0.084..267.757 rows=3100000 loops=1)
  ->  Hash  (actual time=147.911..147.912 rows=132789 loops=1)
        Buckets: 262144  Batches: 1  Memory Usage: 7106kB
        ->  Seq Scan on bookings b  (actual time=4.577..128.159 rows=132789 loops=1)
              Filter: (total_amount >= '500000'::numeric)
```

Node `Hash` (pha build) dùng 7 MB, `Batches: 1` là vừa bộ nhớ. Hạ `work_mem` xuống 1 MB thì thành `Batches: 4  Memory Usage: 1772kB` kèm `temp written=327`: đã tràn đĩa.

:::pitfall[work_mem tính cho từng node]{level=senior}
`work_mem` là giới hạn **cho mỗi node** Sort/Hash của mỗi query: 200 connection × 3 node × 256 MB có thể làm server hết RAM. Chỉ tăng cho job báo cáo: `SET LOCAL work_mem = '256MB'`.
:::

::::deep[Tràn đĩa (Grace hash join), lọc sớm, block nested loop cũ và benchmark của MySQL]
**Index và bộ nhớ.** Hash join không dùng index để ghép; index chỉ giúp khi lọc input. Vượt `work_mem` (bộ nhớ PostgreSQL cho mỗi bước sort/hash) hay `join_buffer_size` (MySQL) thì tràn đĩa (`Batches > 1`, `temp read/written`). Node hash còn nhân `hash_mem_multiplier`, mặc định 2 từ PostgreSQL 15.

**Block nested loop (BNL).** Khi inner không có index, MySQL trước 8.0.20 gom các dòng outer vào **join buffer** (`join_buffer_size`) rồi quét inner một lần cho mỗi buffer đầy, so sánh trong bộ nhớ. Nếu `t1 JOIN t2` ra 10 dòng, nested loop thường quét `t3` 10 lần; join buffer chứa đủ 10 dòng thì chỉ quét một lần.

Từ **MySQL 8.0.20, BNL được thay hoàn toàn bằng hash join**. Thấy `Using join buffer (Block Nested Loop)` nghĩa là MySQL bản cũ.

**Tràn ra đĩa (Grace hash join).** Khi input build không vừa bộ nhớ, cả hai input được chia thành N phần theo một hàm hash thứ hai trên khoá join, ghi ra file tạm, rồi join từng cặp phần i. Dòng chỉ khớp với dòng cùng phần nên kết quả vẫn đúng, đổi lại phải đọc ghi đĩa thêm một lượt. MySQL làm tương tự bằng "chunk file" khi vượt `join_buffer_size` (mặc định 256 KB). PostgreSQL 11+ có **Parallel Hash**: nhiều worker cùng build một hash table chung.

**Lọc sớm.** Với `t1 JOIN t2 ON t1.a = t2.a WHERE t1.b > 3 AND t2.c < 4`, `EXPLAIN FORMAT=TREE` của MySQL 8.4 cho thấy `Filter: (t1.b > 3)` nằm dưới node `Hash` và `Filter: (t2.c < 4)` nằm dưới phía probe: hash join lọc cả hai input trước khi ghép.

**Benchmark.** Benchmark kiểu TPC-H của đội MySQL khi ra mắt hash join (8.0.18) cho thấy có câu từ hơn 400 giây với BNL xuống khoảng 2,5 giây.
::::

## 3. Merge join

**Ý chính:** hai con trỏ đi song song trên hai input đã sắp theo khoá join; thứ tự có sẵn từ index thì khỏi sort.

Bên nào khoá nhỏ hơn thì tiến bên đó, bằng nhau thì trả dòng ghép. PostgreSQL chọn nó khi `ORDER BY` trùng khoá join:

```sql
SELECT b.book_ref, t.ticket_no
FROM bookings b JOIN tickets t ON t.book_ref = b.book_ref
ORDER BY b.book_ref LIMIT 100000;
```

```text
Limit  (actual time=0.014..61.773 rows=100000 loops=1)
  ->  Merge Join  (actual time=0.013..58.510 rows=100000 loops=1)
        Merge Cond: (b.book_ref = t.book_ref)
        ->  Index Only Scan using bookings_pkey on bookings b  (actual time=0.003..21.098 rows=67745 loops=1)
        ->  Index Scan using tickets_book_ref_idx on tickets t  (actual time=0.008..20.103 rows=100000 loops=1)
```

Không Sort, không hash table, dừng sau 100.000 dòng; bỏ `ORDER BY ... LIMIT` thì quay về hash join.

:::pitfall[MySQL không có merge join; PostgreSQL thì dùng thường xuyên]{level=mid}
MySQL chỉ có nested loop và hash join (từ 8.0.18). Xem plan trước khi mang nhận xét sang database khác.
:::

::::deep[Khi nào các database khác chọn merge join]
- MySQL không có sort-merge join; ngoài nested loop thường còn biến thể như batched key access.
- PostgreSQL, SQL Server, Oracle chọn merge join khá thường: input đã sắp xếp theo index, kết quả cần `ORDER BY` khoá join, hoặc hai input quá lớn cho hash table.
- Đếm toàn bộ (bỏ `LIMIT`) thì không còn lợi thế dừng sớm, nên hash join thắng.
::::

## 4. So sánh và mô phỏng bằng Java

**Ý chính:** join toàn bộ hai bảng lớn thì hash join nhanh hẳn; lọc còn ít dòng thì gần như hoà.

| Truy vấn (`\timing`, cache nóng, không song song) | Hash join | Nested loop + index |
| --- | --- | --- |
| 6% booking (`total_amount >= 500000`), ~196.000 dòng kết quả | 300–390 ms | ~395 ms |
| Toàn bộ 2,1 triệu booking × 3,1 triệu vé | **685 ms** | **3.750 ms** |

:::tradeoff[Nested loop, hash join hay merge join]{level=senior}
| | Hợp khi | Hỏng khi |
| --- | --- | --- |
| Nested loop | Outer ít dòng, inner có index, `LIMIT` | Outer lớn hơn ước lượng, inner thiếu index |
| Hash join | Join phần lớn hai bảng lớn, điều kiện bằng | Thiếu bộ nhớ |
| Merge join (PostgreSQL) | Đã có thứ tự theo khoá, cần `ORDER BY` khoá join | Phải sort hai input lớn |

Plan tệ thì nghi ước lượng số dòng sai trước khi nghi thuật toán.
:::

::::deep[Mô phỏng trong bộ nhớ bằng Java 21]
**Chi tiết lựa chọn.** Nested loop trả dòng đầu ngay (hợp API phân trang) và chạy với mọi điều kiện join. Hash join hợp khi không có index phù hợp (báo cáo, ETL), nhưng build xong mới trả dòng. Merge join ít tốn bộ nhớ; phải sort hai input lớn thì thường thua hash join.

Mô phỏng 200.000 person, 2.000 country cho thấy độ phức tạp. Nested loop không index là hai vòng `for` lồng nhau, O(n × m); index nested loop thay vòng trong bằng `TreeMap.get`, O(n log m). Merge join là hai con trỏ đi trên hai danh sách đã sắp xếp như mục 3 (bản đầy đủ có xử lý khoá trùng ở cả hai phía). Hash join:

```java
record Country(int id, String name) {}
record Person(int id, int countryId) {}
record Row(Person p, Country c) {}

// Hash join: build trên input nhỏ, probe bằng input lớn -> O(n + m)
static List<Row> hashJoin(List<Country> build, List<Person> probe) {
    var table = new HashMap<Integer, List<Country>>();
    for (var c : build) table.computeIfAbsent(c.id(), k -> new ArrayList<>()).add(c);
    var out = new ArrayList<Row>();
    for (var p : probe)
        for (var c : table.getOrDefault(p.countryId(), List.of())) out.add(new Row(p, c));
    return out;
}
```

```text
nested loop          808.8 ms  160033 rows
index nested loop     10.3 ms  160033 rows
hash join              3.1 ms  160033 rows
merge join            21.9 ms  160033 rows
```

Trong database, chênh lệch ít hơn vì chi phí chính là đọc page (xem bảng `\timing` ở trên).
::::

## 5. Viết JOIN cho đúng và nhanh

**Ý chính:** optimizer tự sắp thứ tự bảng; bạn index cột trong `ON` và đặt điều kiện `LEFT JOIN` đúng chỗ.

**ON và WHERE.** Với `INNER JOIN`, hai chỗ cho cùng kết quả; với `LEFT JOIN` thì khác hẳn:

```sql
-- customers: An, Binh, Chi. orders: An có 1 PAID + 1 CANCELLED, Binh có 1 CANCELLED.
SELECT c.name, o.id FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id AND o.status = 'PAID';
-- An | 10    Binh | NULL    Chi | NULL      → mọi khách, kèm đơn PAID nếu có

SELECT c.name, o.id FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id
WHERE o.status = 'PAID';
-- An | 10                                  → chỉ còn khách có đơn PAID
```

Plan PostgreSQL của câu thứ hai ra `Hash Join`, không phải `Hash Left Join`: planner đã hạ nó xuống `INNER JOIN`.

:::pitfall[Điều kiện trên bảng bên phải đặt ở WHERE biến LEFT JOIN thành INNER JOIN]{level=mid}
Khách không có đơn PAID có `o.status` NULL, mà `NULL = 'PAID'` không đúng nên bị loại. Chỉ đặt ở `WHERE` khi thật sự muốn lọc, như `WHERE o.id IS NULL` để tìm khách chưa có đơn.
:::

::::deep[Thứ tự join, hint và cách lọc theo bảng khác]
**Lỗi hay gặp.** Bẫy `LEFT JOIN` + `WHERE` thường xuất hiện khi ai đó thêm bộ lọc trạng thái vào báo cáo "mọi khách hàng và doanh thu". Planner thấy `WHERE` loại mọi dòng NULL nên mới hạ join xuống.

**Thứ tự join.** PostgreSQL thử mọi thứ tự đến `join_collapse_limit` = 8 bảng; từ 12 bảng chuyển sang GEQO (thuật toán tìm kiếm gần đúng) và có thể chọn kém. Lời khuyên "bảng lớn join bảng nhỏ" khá mơ hồ: planner tự chọn phía build/outer theo số dòng **sau khi lọc**. Hint (MySQL `/*+ JOIN_ORDER(...) */`, PostgreSQL `pg_hint_plan`) chỉ là phương án cuối.

:::tradeoff[JOIN, IN/EXISTS hay JOIN + DISTINCT để lọc theo bảng khác]{level=mid}
- **`JOIN` + `DISTINCT`**: dễ viết nhưng nhân bản dòng khi bên kia có nhiều dòng khớp (mỗi booking 1–3 vé), rồi tốn thêm bước khử trùng.
- **`EXISTS` / `IN (subquery)`**: đúng ý "có ít nhất một", được biến thành semi-join (join chỉ cần biết có khớp hay không) và dừng ở dòng khớp đầu tiên. Thường là lựa chọn tốt nhất; cũng có lợi khi subquery trả một tập rất nhỏ để lọc bảng lớn.
- **`NOT IN (subquery)`**: bẫy khi subquery có thể trả NULL: chỉ một NULL là kết quả rỗng. Dùng `NOT EXISTS` (anti-join).
- Không có quy tắc tuyệt đối; so sánh bằng `EXPLAIN ANALYZE` trên dữ liệu thật.
:::
::::

## 6. Case study: join decomposition

**Ý chính:** tách JOIN thành nhiều câu một bảng, ghép ở ứng dụng; chỉ đáng khi ranh giới service hoặc cache buộc vậy.

::::deep[Case study tag/post: các câu tách và cái giá so với một câu JOIN]
Join decomposition đổi một round-trip và snapshot nhất quán lấy cache theo entity và khả năng tách service.

**Bối cảnh.** Trang "bài viết theo tag" chạy `tag JOIN tag_post JOIN post WHERE tag.name = 'mysql'`; `post` sắp có database riêng và được đọc rất nhiều. Phương án tách:

```sql
SELECT id FROM tag WHERE name = 'mysql';                    -- 1 dòng, cache được lâu
SELECT post_id FROM tag_post WHERE tag_id = 1234;           -- danh sách id
SELECT * FROM post WHERE id = ANY(:ids);                    -- MySQL: WHERE id IN (...)
```

:::tradeoff[Một câu JOIN hay tách thành nhiều câu một bảng]{level=senior}
- **Một câu JOIN**: một round-trip, database thấy toàn cảnh để chọn thuật toán, mọi dữ liệu đọc cùng một snapshot nên nhất quán.
- **Tách câu**: cache theo entity tốt, dễ chuyển bảng sang service/shard khác. Cái giá: nhiều round-trip, dữ liệu giữa các câu có thể lệch nếu không chung transaction, ứng dụng tự ghép và phân trang.
- `IN` rất dài tốn parse và có thể vượt giới hạn (PostgreSQL JDBC tối đa 32.767 tham số mỗi câu); dùng `= ANY(?)` với một tham số mảng. Đừng để việc tách thành N+1.
:::
::::

## 7. Partition bảng

**Ý chính:** chia thành nhiều mảnh vật lý nhưng truy vấn như một bảng; chỉ có lợi khi truy vấn lọc theo partition key.

Ở đây là tách dòng theo **partition key** (ví dụ `bookings` theo tháng của `book_date`); **pruning** là planner bỏ qua partition không thể chứa dòng cần tìm.

**Partition hay shard:**

| | Partitioning | Sharding |
| --- | --- | --- |
| Phạm vi | Các mảnh trong **một** server | Các mảnh trên **nhiều** server |
| Mục đích | Đọc ít hơn (pruning), xoá dữ liệu cũ rẻ | Chia tải ghi và dung lượng vượt một máy |
| Khi server chết | Mất tất cả partition | Chỉ mất shard trên server đó |

Thử trên PostgreSQL với `bookings_p` partition theo tháng (15 partition):

```sql
CREATE TABLE bookings_p (
  book_ref     char(6) NOT NULL,
  book_date    timestamptz NOT NULL,
  total_amount numeric(10,2) NOT NULL,
  PRIMARY KEY (book_ref, book_date)            -- bắt buộc chứa partition key
) PARTITION BY RANGE (book_date);
CREATE TABLE bookings_p_201703 PARTITION OF bookings_p FOR VALUES FROM ('2017-03-01') TO ('2017-04-01');
-- ... một partition mỗi tháng (vòng lặp DO hoặc extension pg_partman), cộng một DEFAULT partition
CREATE INDEX ON bookings_p (book_date);        -- tự tạo trên mọi partition
```

| Thử nghiệm | Bảng thường `bookings` | `bookings_p` |
| --- | --- | --- |
| `count(*)` một tháng | Seq Scan cả bảng, 13.376 page, 188 ms | Chỉ quét `bookings_p_201703`, 1.064 page, 11,6 ms |
| `WHERE book_ref = '00A1B2'` (không có partition key) | 1 Index Scan | **15** Index Scan, mỗi partition một |
| Bỏ dữ liệu tháng 7/2016 (64.981 dòng) | `DELETE` 316 ms, sinh WAL và dead tuple | `DETACH PARTITION` 2 ms |

:::pitfall[Trên bảng partition, PRIMARY KEY và UNIQUE phải chứa partition key]{level=senior}
Unique chỉ kiểm tra **trong từng partition**: `PRIMARY KEY (book_ref)` báo lỗi *must include all partitioning columns*. PK thành `(book_ref, book_date)`, và `book_ref` **không còn được đảm bảo** duy nhất toàn bảng.
:::

:::pitfall[Truy vấn không lọc theo partition key phải đọc mọi partition]{level=mid}
Tra theo `book_ref` tạo 15 Index Scan; bọc key trong hàm (`WHERE date(book_date) = ...`) cũng mất pruning. Phần lớn truy vấn chính thiếu key thì đừng partition.
:::

**Chọn partition key**: partition xấp xỉ đều (không partition "nóng") và truy vấn chính lọc theo key.

| Kiểu | Dùng khi |
| --- | --- |
| RANGE theo thời gian | Dữ liệu có vòng đời |
| LIST theo tenant | Truy vấn luôn trong một tenant |
| HASH | Cần chia đều, không có range tự nhiên |

**Partition trước**; chỉ shard khi một node (kể cả có read replica) không chịu nổi tải ghi hoặc dung lượng.

::::deep[Ràng buộc partition, MySQL partitioning và Redis Cluster]
**Partition hay shard.** Partition: ứng dụng không cần biết, transaction và join bình thường, nhưng **không** tăng khả năng ghi, RAM hay dung lượng vượt một máy. Shard: ứng dụng phải biết (hoặc qua middleware như Vitess, Citus), lỗi chỉ ảnh hưởng một phần; cái giá là transaction/join qua shard rất đắt hoặc không có, chọn sai shard key gần như làm lại, rebalance phức tạp. Partition còn cho bảo trì từng mảnh.

**Vertical partition** là tách cột (đưa `description` dài, ít đọc sang bảng phụ); bài này chỉ nói về horizontal.

**Unique toàn cục.** Với PK `(book_ref, book_date)`, hai booking cùng mã khác tháng vẫn insert được. Cách xử lý: partition key là một phần của khoá tự nhiên, id duy nhất toàn cục (sequence, UUIDv7), hoặc một bảng phụ nhỏ giữ unique toàn cục. Foreign key trỏ tới bảng partition phải trỏ cả `(book_ref, book_date)`; MySQL còn không hỗ trợ foreign key trên bảng InnoDB partition.

**Pruning.** Chỉ xảy ra khi `WHERE` có điều kiện trên partition key mà planner (hoặc executor, với tham số lúc chạy) dùng được. 500 partition là 500 lần đi index, cộng planning time tăng theo số partition. Trước khi partition, liệt kê truy vấn chính.

**NoSQL.** Cùng ý tưởng RANGE theo thời gian: partition key ghép `(channel_id, bucket)` với bucket là một cửa sổ thời gian, để partition của kênh bận không phình mãi, xem [Thiết kế hệ thống chat kiểu Discord](/posts/thiet-ke-he-thong-chat-discord).

**MySQL partitioning** có RANGE, LIST, HASH, KEY và RANGE/LIST COLUMNS. Giới hạn:

- Tối đa **8.192** partition mỗi bảng từ 5.6.7 (con số 1.024 hay được nhắc là của bản cũ).
- PK/unique phải chứa mọi cột của biểu thức partition: `PRIMARY KEY (id)` với `PARTITION BY RANGE (YEAR(created_at))` gặp lỗi 1503.
- Không có foreign key và FULLTEXT.

Vì vậy nhiều đội chỉ dùng nó cho bảng log/event theo thời gian để drop dữ liệu cũ.

Redis Cluster là ví dụ sharding thu nhỏ dễ quan sát: key băm vào 16.384 hash slot chia cho các master, client được chuyển hướng bằng `MOVED`/`ASK`, và lệnh nhiều key chỉ chạy khi các key cùng slot (hash tag); xem [Redis: persistence, replication, Sentinel và Cluster](/posts/redis-persistence-replication-cluster).

Chọn shard key, bốn case study và resharding không downtime ở [Sharding: chọn shard key và resharding](/posts/sharding-chon-shard-key-va-resharding); khi nào đổi hẳn sang NoSQL, NewSQL hay columnar ở [Chọn database: SQL, NoSQL, NewSQL](/posts/chon-database-sql-nosql-newsql).
::::

## 8. Case study: một bảng quá lớn thì làm gì

**Ý chính:** đo trước, chỉ lên bậc tiếp khi bậc hiện tại không đủ; bậc sau đắt và khó quay lại hơn.

| Bậc | Cái giá |
| --- | --- |
| 1. Viết lại query | Gần như không có |
| 2. Index | Chậm ghi, tốn dung lượng |
| 3. Archive | Thêm job archive |
| 4. Cache | Invalidation, dữ liệu cũ |
| 5. Read replica | Replication lag |
| 6. Partition / shard | Ràng buộc unique; shard mất join/transaction |
| 7. Database khác | Thêm hệ thống, đồng bộ dữ liệu |

**Ví dụ** (minh hoạ): `bookings` 800 triệu dòng, 600 GB, p95 API "lịch sử đặt chỗ" từ 50 ms lên 900 ms. Thủ phạm là `OFFSET` sâu và thiếu index `(passenger_id, book_date)`: bậc 1–2 đưa p95 về 60 ms.

Phỏng vấn: hỏi số liệu (kích thước, tỉ lệ đọc/ghi, truy vấn chính, dữ liệu nóng) trước, đừng nói ngay "shard".

::::deep[Từng bậc giải quyết gì, và phần còn lại của ví dụ]
| Bậc | Giải quyết | Cái giá |
| --- | --- | --- |
| 1. Viết lại query | Không sargable (điều kiện không dùng được index), `SELECT *`, `OFFSET` sâu, N+1 | Gần như không có |
| 2. Index | Thiếu index, sai thứ tự cột, thiếu covering | Chậm ghi, tốn dung lượng |
| 3. Archive | 90% dữ liệu không ai đọc nhưng làm index to, cache kém | Job archive, quy định truy cập dữ liệu cũ |
| 4. Cache | Đọc lặp cùng dữ liệu | Invalidation, dữ liệu cũ |
| 5. Read replica | Tải đọc vượt một node | Replication lag, đọc-sau-ghi |
| 6. Partition / shard | Vòng đời dữ liệu, pruning / tải ghi vượt một node | Ràng buộc unique, truy vấn thiếu key; shard mất join/transaction |
| 7. Database khác | Phân tích trên toàn bộ lịch sử | Thêm hệ thống, đồng bộ dữ liệu (CDC — đọc thay đổi từ log của DB để đẩy sang hệ khác) |

- Trong ví dụ, có người đề xuất shard và báo cáo đêm chạy quá giờ. 85% dữ liệu cũ hơn 18 tháng chỉ báo cáo đọc: partition theo tháng để detach, báo cáo sang database phân tích. Không cần shard.
- Query, index: rẻ, dễ quay lại, giải quyết phần lớn sự cố.
- Archive, cache: giảm dữ liệu nóng, đổi lại thêm job và invalidation.
- Replica, partition, shard, database khác: đổi kiến trúc (lag, ràng buộc schema, chi phí vận hành), rất khó quay lại.
::::

## Bài tập

### Bài 1: Chiến lược archive dữ liệu cũ hiệu quả

**Đề:** thiết kế chiến lược archive dữ liệu cũ của bảng `bookings`, giữ 18 tháng gần nhất trong bảng chính.

::::deep[Lời giải Bài 1: partition + detach, xoá theo lô, bảng tổng hợp]
Hỏi trước: dữ liệu cũ còn cần truy vấn không, giữ bao lâu theo luật, có phải xoá dữ liệu cá nhân theo yêu cầu không. Ba hướng:

1. **Partition theo tháng + detach/drop**: mỗi tháng `ALTER TABLE bookings DETACH PARTITION bookings_2024_05 CONCURRENTLY` (PostgreSQL 14+, không chặn truy vấn), export bảng đã tách ra Parquet trên object storage, rồi `DROP TABLE`. Gần như không tốn I/O trên bảng chính; cần partition từ đầu hoặc một migration lớn.
2. **Xoá theo lô** khi không partition được: `DELETE ... WHERE id IN (SELECT id ... WHERE book_date < ? ORDER BY id LIMIT 5000)`, commit mỗi lô, nghỉ giữa các lô, theo dõi replication lag, chép sang bảng archive trước khi xoá (MySQL có `pt-archiver`). Chậm, sinh nhiều WAL/binlog, cần `VACUUM` sau đó.
3. **Bảng tổng hợp** theo ngày/tháng cho báo cáo, chi tiết đi archive.
::::

Xoá theo lô an toàn được bàn kỹ ở [Xoá dữ liệu cũ an toàn](/posts/xoa-du-lieu-cu-an-toan).

## Ghi nhớ

- [ ] Nested loop cần index, hash join cần bộ nhớ; đọc được `Batches: 4`.
- [ ] `work_mem` tính cho từng node; chỉ tăng cho job báo cáo.
- [ ] PostgreSQL dùng merge join; MySQL không có.
- [ ] Điều kiện trên bảng bên phải của `LEFT JOIN` nằm ở `ON`.
- [ ] Partition: PK chứa key, truy vấn phải lọc theo key; shard mới tăng khả năng ghi.
- [ ] Bảng quá lớn: hỏi số liệu, rồi leo từng bậc.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| nested loop join | /ˈnestɪd luːp dʒɔɪn/ | join bằng vòng lặp lồng | "A nested loop is fine here because the outer side has only a few rows." |
| hash join | /hæʃ dʒɔɪn/ | join bằng bảng băm | "For a large report the planner switched to a hash join." |
| build side | /bɪld saɪd/ | phía dựng bảng băm | "The smaller input should be the build side." |
| merge join | /mɜːdʒ dʒɔɪn/ | join bằng trộn hai dãy đã sắp xếp | "Both inputs come sorted from indexes, so a merge join needs no sort." |
| partition pruning | /pɑːˈtɪʃn ˈpruːnɪŋ/ | bỏ qua partition không liên quan | "Partition pruning only works if the query filters on the partition key." |
| partition key | /pɑːˈtɪʃn kiː/ | cột dùng để chia partition | "Every unique constraint has to include the partition key." |
| sharding | /ˈʃɑːdɪŋ/ | chia dữ liệu qua nhiều server | "Sharding spreads write load, but cross-shard joins get expensive." |
| join decomposition | /dʒɔɪn ˌdiːkɒmpəˈzɪʃn/ | tách join thành nhiều câu | "Join decomposition makes per-entity caching more effective." |
