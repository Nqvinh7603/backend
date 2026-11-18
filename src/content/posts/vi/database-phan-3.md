---
title: "Database: index, EXPLAIN, N+1, phân trang và soft delete"
description: "Vì sao một câu SQL đúng vẫn chậm: B+tree, clustered và composite index, covering index, sargable, đọc EXPLAIN, bài toán N+1, phân trang keyset và cái giá của soft delete."
date: 2026-11-17
area: database
level: senior
kind: concept
series: backend-fundamentals
tags: [b-tree-index, composite-index, covering-index, explain, keyset-pagination, soft-delete]
---

> Cụm bài **Database**: [1. Bảng và SQL cơ bản](/posts/database) · [2. ERD, JOIN, GROUP BY](/posts/database-erd-join-group-by) · [3. Chuẩn hoá](/posts/database-phan-2) · [4. Bài tập thư viện](/posts/database-bai-tap-thu-vien) · **5. Index và hiệu năng truy vấn** · [6. Transaction và locking](/posts/transaction-isolation-locking)

Các bài trước trả lời câu hỏi "lưu gì, lưu ở đâu, truy vấn thế nào". Bài này trả lời câu hỏi tiếp theo: **vì sao một câu SQL đúng vẫn chậm, và sửa thế nào.** Nội dung gồm index (B+tree, clustered/secondary, composite, covering, selectivity, sargable), cách đọc `EXPLAIN`, bài toán N+1 khi dùng ORM, phân trang OFFSET và keyset, và soft delete. Đây là những thứ khoá học không đi sâu nhưng gần như chắc chắn xuất hiện trong phỏng vấn backend senior và trong sự cố production.

Nên đọc trước: [JOIN và GROUP BY](/posts/database-erd-join-group-by) để quen cú pháp. Phần "đúng khi có nhiều request đồng thời" (transaction, isolation level, locking, MVCC) nằm ở bài [Transaction, isolation level và locking](/posts/transaction-isolation-locking).

Dialect: MySQL 8 với InnoDB. Các output `EXPLAIN` dưới đây là kết quả thật mình chạy trên MySQL 8.4 với bảng `orders` 50.000 dòng. Chỗ nào PostgreSQL khác đáng kể đều có ghi chú.

```sql
CREATE TABLE orders (
  id          BIGINT AUTO_INCREMENT PRIMARY KEY,
  customer_id BIGINT        NOT NULL,
  status      VARCHAR(16)   NOT NULL,   -- NEW / PAID / SHIPPED / CANCELLED
  total       DECIMAL(12,2) NOT NULL,
  created_at  DATETIME      NOT NULL,
  KEY idx_orders_created (created_at, id),
  KEY idx_orders_cust_status_created (customer_id, status, created_at)
);
```

## 1. Index

Phần này là nền tảng. Muốn đi sâu hơn vào bên trong (B-tree so với B+tree, clustered so với heap, chọn khoá chính, bloat và rebuild index) đọc [Index bên trong](/posts/index-ben-trong-b-tree-clustered-heap); các loại index khác B-tree (GIN, GiST, bitmap, LSM-tree) ở [Các loại index ngoài B-tree](/posts/cac-loai-index-gin-gist-lsm-bitmap).

### 1.1. Không có index thì sao?

Muốn tìm đơn của khách 42 mà không có index, DB phải đọc **mọi dòng** (full table scan): O(n). Index là một cấu trúc dữ liệu phụ, sắp xếp sẵn theo một hoặc nhiều cột, giúp tìm trong O(log n). Giống mục lục cuối sách.

### 1.2. B+tree: cấu trúc bên dưới

Hầu hết index trong MySQL (InnoDB) và PostgreSQL là **B+tree**:

```mermaid
flowchart TB
  R["Root: [ 100 | 200 ]"] --> I1["Internal: [ 30 | 60 ]"]
  R --> I2["Internal: [ 130 | 160 ]"]
  R --> I3["Internal: [ 230 | 260 ]"]
  I1 --> L1["Leaf: 1..29"]
  I1 --> L2["Leaf: 30..59"]
  I1 --> L3["Leaf: 60..99"]
  L1 -. "next" .-> L2
  L2 -. "next" .-> L3
```

- Mỗi node là một **page** (InnoDB mặc định 16 KB), chứa hàng trăm khoá. Vì fan-out lớn, cây chỉ cao **3–4 tầng** dù có hàng trăm triệu dòng. Tìm một dòng chỉ tốn 3–4 lần đọc page, mà các tầng trên thường đã nằm sẵn trong buffer pool (RAM).
- **Chỉ lá chứa dữ liệu** (hoặc con trỏ), và các lá **nối với nhau thành danh sách liên kết**. Vì vậy range scan (`BETWEEN`, `>`, `ORDER BY`) chỉ cần tìm điểm đầu rồi đi tuần tự theo lá.
- Vì sao không dùng hash? Hash tra bằng nhanh hơn nhưng không hỗ trợ range hay sắp xếp. Vì sao không dùng cây nhị phân? Cây quá cao, mỗi tầng là một lần đọc đĩa.

### 1.3. Clustered index và secondary index trong InnoDB

| | Clustered index (PK) | Secondary index |
| --- | --- | --- |
| Lá chứa gì | **Toàn bộ dòng** | Giá trị cột index **+ giá trị PK** |
| Số lượng | Đúng 1 mỗi bảng | Nhiều |
| Hệ quả | Dữ liệu được sắp xếp vật lý theo PK | Tra qua secondary index rồi phải tra tiếp clustered index bằng PK để lấy cột còn lại |

Bước "tra tiếp bằng PK" gọi là **lookup về bảng** (bookmark lookup). Tìm 10.000 dòng qua secondary index thì có 10.000 lần nhảy ngẫu nhiên vào clustered index. Đó là lý do optimizer đôi khi bỏ qua index và quét luôn cả bảng.

Hệ quả thiết kế:

:::pitfall[UUID v4 làm khoá chính làm chậm InnoDB]{level=senior}
Trong InnoDB, dữ liệu được sắp xếp vật lý theo PK (clustered index) và mọi secondary index đều chứa một bản sao PK.

- PK nên **ngắn** (mọi secondary index đều chứa một bản sao PK) và **tăng dần** (insert vào cuối cây, không gây page split). Đây là lý do UUID v4 làm PK hại hiệu năng InnoDB.
- PostgreSQL thì khác: bảng là một **heap** không sắp xếp, mọi index (kể cả PK) đều trỏ vào vị trí vật lý (TID). Không có "clustered index" thường trực; lệnh `CLUSTER` chỉ sắp xếp lại một lần.
:::

### 1.4. Composite index và quy tắc leftmost prefix

Index `(customer_id, status, created_at)` được sắp xếp như danh bạ: theo `customer_id` trước, cùng `customer_id` thì theo `status`, cùng nữa thì theo `created_at`. Từ đó:

| Truy vấn | Dùng được index? |
| --- | --- |
| `WHERE customer_id = ?` | Có (prefix 1 cột) |
| `WHERE customer_id = ? AND status = ?` | Có (prefix 2 cột) |
| `WHERE customer_id = ? AND status = ? ORDER BY created_at` | Có, **không cần sort** |
| `WHERE customer_id = ? AND created_at > ?` | Chỉ dùng phần `customer_id` (bỏ qua `status` thì đứt chuỗi) |
| `WHERE status = ?` | Không (thiếu cột đầu) |

Kiểm chứng bằng `EXPLAIN`:

```sql
EXPLAIN SELECT id, status, created_at FROM orders
WHERE customer_id = 42 AND status = 'PAID'
ORDER BY created_at DESC LIMIT 10;
```

```text
type: ref   key: idx_orders_cust_status_created   key_len: 74   ref: const,const
rows: 1     Extra: Backward index scan; Using index
```

```sql
EXPLAIN SELECT * FROM orders WHERE customer_id = 42 AND created_at > '2026-01-10';
```

```text
type: ref   key: idx_orders_cust_status_created   key_len: 8   ref: const
rows: 25    filtered: 50.00   Extra: Using index condition
```

`key_len: 8` = chỉ 8 byte của `customer_id` (BIGINT) được dùng để tìm, `created_at` chỉ được lọc sau. Câu đầu có `key_len: 74` = 8 (BIGINT) + 66 (`VARCHAR(16)` utf8mb4: 16×4 + 2 byte độ dài), tức là dùng cả hai cột.

**Thứ tự cột khi thiết kế composite index:**

1. Cột so sánh **bằng** (`=`, `IN`) đặt trước.
2. Cột dùng để **sắp xếp** hoặc **range** (`>`, `BETWEEN`) đặt sau cùng. Sau một cột range, các cột phía sau không còn dùng để tìm kiếm được.
3. Trong nhóm cột so sánh bằng, cột nào có selectivity cao hơn thường đặt trước, nhưng quan trọng hơn là **index phục vụ được nhiều truy vấn nhất** nhờ leftmost prefix.

Từ MySQL 8.0.13 có **index skip scan**, đôi khi dùng được index khi thiếu cột đầu nếu cột đầu có rất ít giá trị khác nhau. Đừng thiết kế dựa vào nó.

### 1.5. Covering index

Nếu mọi cột mà câu truy vấn cần đều nằm trong index, DB **không cần quay về bảng**. `EXPLAIN` hiện `Using index`. Ở ví dụ đầu, `id, status, created_at` đều có trong index (`id` là PK, có sẵn trong mọi secondary index của InnoDB), nên đó là covering index.

PostgreSQL gọi là **index-only scan** và có cú pháp `INCLUDE` để nhét thêm cột không dùng để tìm kiếm: `CREATE INDEX ... ON orders (customer_id) INCLUDE (total)`. Lưu ý index-only scan của Postgres còn phụ thuộc visibility map, nên bảng ít được `VACUUM` thì vẫn phải đọc heap.

### 1.6. Selectivity: khi index vô dụng

**Selectivity** = số giá trị khác nhau / tổng số dòng. `email` gần bằng 1 (rất chọn lọc), `status` 4 giá trị trên 50.000 dòng thì gần 0.

```sql
EXPLAIN SELECT * FROM orders WHERE status = 'PAID';
```

```text
type: ALL   key: NULL   rows: 50170   filtered: 10.00   Extra: Using where
```

Không có index nào bắt đầu bằng `status`.

:::pitfall[Index trên cột ít giá trị thường bị optimizer bỏ qua]{level=mid}
Với cột ít giá trị như `status` (4 giá trị trên bảng `orders` 50.000 dòng), kể cả có index `(status)`, lấy 25% bảng qua secondary index (12.500 lần lookup ngẫu nhiên) thường chậm hơn quét tuần tự cả bảng, và optimizer sẽ chọn full scan. Index cột ít giá trị chỉ đáng làm khi:

- giá trị cần tìm hiếm (ví dụ `status = 'FAILED'` chiếm 0.1%), hoặc
- nó là cột đầu của một composite index phục vụ cả sort, hoặc
- (Postgres) dùng **partial index**: `CREATE INDEX ... ON orders (created_at) WHERE status = 'FAILED'`.
:::

Optimizer ước lượng dựa trên **statistics**. Thống kê cũ (sau khi nạp dữ liệu lớn) làm plan sai. `ANALYZE TABLE` (MySQL) hoặc `ANALYZE` (Postgres) để cập nhật. MySQL 8 còn có histogram: `ANALYZE TABLE orders UPDATE HISTOGRAM ON status`.

### 1.7. Sargable: đừng bọc cột trong hàm

```sql
-- KHÔNG dùng được index trên created_at
EXPLAIN SELECT * FROM orders WHERE DATE(created_at) = '2026-01-10';
-- type: ALL, rows: 50170

-- Dùng được index: so cột "trơn" với khoảng nửa mở
EXPLAIN SELECT * FROM orders
WHERE created_at >= '2026-01-10' AND created_at < '2026-01-11';
-- type: range, key: idx_orders_created, rows: 1440
```

:::pitfall[Bọc cột trong hàm hoặc ép kiểu ngầm làm điều kiện không dùng được index]{level=mid}
Một điều kiện là **sargable** (Search ARGument ABLE) khi DB dùng được index để tìm. Ví dụ `WHERE DATE(created_at) = '2026-01-10'` quét cả bảng, còn `created_at >= '2026-01-10' AND created_at < '2026-01-11'` dùng được index. Những thứ phá vỡ sargability:

- hàm trên cột: `DATE(col)`, `LOWER(col)`, `col + 1 = 5`;
- `LIKE '%abc'` (wildcard đầu);
- **ép kiểu ngầm**: cột `VARCHAR` so với số (`WHERE phone = 0901...`) khiến MySQL chuyển từng dòng sang số;
- `OR` giữa hai cột khác nhau (đôi khi được cứu bằng index merge, nhưng đừng trông chờ).

Nếu thật sự cần lọc theo biểu thức: MySQL 8.0.13+ có **functional index** `CREATE INDEX idx ON t ((LOWER(email)))`. Postgres có expression index tương tự.
:::

Cột thời gian còn có thêm một bẫy ở PostgreSQL: `WHERE created_at::date = '2024-06-10'` vừa không sargable vừa tính "ngày 10/06" theo `TimeZone` của session, nên app (UTC) và máy dev (giờ Việt Nam) cho hai kết quả khác nhau. Cách viết khoảng nửa mở có offset tường minh ở bài [Lưu ngày giờ trong PostgreSQL, MySQL và JSON](/posts/luu-ngay-gio-trong-database-va-json).

### 1.8. Cái giá của index

Index không miễn phí:

- **Ghi chậm hơn:** mỗi `INSERT` phải cập nhật mọi index; mỗi `UPDATE` cột có index phải sửa index đó.
- **Tốn bộ nhớ:** index cạnh tranh buffer pool với dữ liệu.
- **Index thừa:** `(a)` là thừa nếu đã có `(a, b)`.

:::til[MySQL 8 có invisible index để gỡ index an toàn]{level=senior}
Để gỡ index an toàn trên production, MySQL 8 có **invisible index**: `ALTER TABLE orders ALTER INDEX idx_x INVISIBLE`. Optimizer bỏ qua nó nhưng index vẫn được duy trì; nếu có query chậm đi thì bật lại ngay, không phải build lại. Bảng `sys.schema_unused_indexes` (MySQL) và `pg_stat_user_indexes` (Postgres) giúp tìm index không ai dùng.
:::

:::pitfall[PostgreSQL không tự tạo index cho cột khoá ngoại (MySQL InnoDB thì có)]{level=mid}
Khai báo `FOREIGN KEY (customer_id) REFERENCES customers(id)` chỉ tạo ràng buộc. MySQL InnoDB bắt buộc cột khoá ngoại phải có index và tự tạo nếu chưa có, nhưng PostgreSQL thì **không**: index tự động chỉ có ở phía được tham chiếu (khoá chính của `customers`). Thiếu index trên `orders.customer_id` ở PostgreSQL thì truy vấn "đơn hàng của một khách" phải quét cả bảng, và mỗi lần xoá hoặc đổi khoá một dòng `customers`, database phải quét `orders` để kiểm tra ràng buộc (kèm giữ khoá trong lúc quét). Mang schema từ MySQL sang PostgreSQL thì phải tự thêm `CREATE INDEX` cho các cột FK cần join hoặc xoá theo.
:::

Muốn luyện cách chọn index từ danh sách truy vấn cho một schema thật, bài [Thiết kế database đặt vé máy bay](/posts/thiet-ke-database-dat-ve-may-bay) có bảng index cho từng truy vấn chính (tìm chuyến theo tuyến và ngày, sơ đồ ghế, đếm ghế trống bằng partial index) và bài tập thiết kế index cho schema đặt vé.

## 2. Đọc EXPLAIN

Các cột quan trọng trong `EXPLAIN` của MySQL:

| Cột | Ý nghĩa |
| --- | --- |
| `type` | Cách truy cập, từ tốt đến tệ: `const` (tra PK/unique bằng hằng) → `eq_ref` (join theo PK/unique) → `ref` (tra index không unique) → `range` → `index` (quét toàn bộ index) → `ALL` (quét toàn bảng) |
| `key` | Index thực sự được dùng (`possible_keys` chỉ là ứng viên) |
| `key_len` | Số byte của index được dùng, cho biết dùng bao nhiêu cột của composite index |
| `rows` | **Ước lượng** số dòng phải đọc |
| `filtered` | % dòng ước lượng còn lại sau điều kiện |
| `Extra` | `Using index` (covering), `Using where`, `Using index condition` (ICP), `Using filesort` (phải sort), `Using temporary` (bảng tạm, thường do GROUP BY/DISTINCT) |

`EXPLAIN` chỉ là **ước lượng**. `EXPLAIN ANALYZE` (MySQL 8.0.18+) chạy thật và in thời gian, số dòng thực tế cho từng bước. PostgreSQL dùng `EXPLAIN (ANALYZE, BUFFERS)`. Cẩn thận: `EXPLAIN ANALYZE` một câu `UPDATE`/`DELETE` là chạy thật, nên bọc trong transaction rồi rollback.

Quy trình tối ưu một query chậm mà mình hay làm:

1. Lấy query thật và tham số thật từ slow query log hoặc APM (đừng đoán).
2. `EXPLAIN ANALYZE` xem bước nào tốn nhất, `rows` ước lượng có lệch xa thực tế không.
3. Lệch xa thì cập nhật statistics trước khi thêm index.
4. Kiểm tra sargability, thứ tự cột index, có covering được không.
5. Đo lại với dữ liệu cỡ production. Index "nhanh" trên 1.000 dòng chẳng chứng minh được gì.

Bài này đọc `EXPLAIN` của MySQL. Với PostgreSQL, bài [SQL chạy thế nào và cách đọc execution plan](/posts/sql-chay-the-nao-va-execution-plan) giải thích planner chọn plan dựa vào đâu, các kiểu scan và cách đọc từng node của `EXPLAIN (ANALYZE, BUFFERS)`; còn [Lab index PostgreSQL trên dataset hãng bay](/posts/explain-analyze-postgres-thuc-hanh) chạy thật từng bước (B-tree, hash, `LIKE` và `pg_trgm`, thứ tự cột composite, `INCLUDE`) và so sánh plan trước và sau khi thêm index.

## 3. Bài toán N+1

```java
// Lấy 100 đơn hàng
List<Order> orders = orderRepository.findTop100ByStatus(Status.PAID);   // 1 query
for (Order o : orders) {
    // customer là LAZY -> mỗi vòng lặp bắn thêm 1 query
    System.out.println(o.getCustomer().getName());                    // +100 query
}
```

Tổng cộng **1 + N** query. Mỗi query chỉ 1 ms, nhưng thêm round-trip mạng thì 101 query thành 100+ ms, và connection pool bị chiếm lâu hơn. ORM che giấu chuyện này nên rất dễ lọt lên production.

**Phát hiện:** bật log SQL trong môi trường dev (`spring.jpa.show-sql`, hoặc tốt hơn là `datasource-proxy`/p6spy để thấy cả tham số), Hibernate statistics (`hibernate.generate_statistics`), hoặc viết test đếm số query cho các endpoint quan trọng.

**Sửa:**

```java
// 1. JOIN FETCH: một query duy nhất
@Query("select o from Order o join fetch o.customer where o.status = :status")
List<Order> findPaidWithCustomer(@Param("status") Status status);

// 2. Entity graph: khai báo thay vì viết JPQL
@EntityGraph(attributePaths = "customer")
List<Order> findTop100ByStatus(Status status);

// 3. DTO projection: chỉ lấy cột cần, không tạo entity (Java record)
public record OrderView(Long id, BigDecimal total, String customerName) {}

@Query("""
       select new com.example.OrderView(o.id, o.total, c.name)
       from Order o join o.customer c
       where o.status = :status
       """)
List<OrderView> findViews(@Param("status") Status status);
```

```properties
# 4. Batch fetching: gom N query lazy thành ceil(N/50) query dạng WHERE id IN (...)
spring.jpa.properties.hibernate.default_batch_fetch_size=50
```

Bẫy khi sửa N+1:

- `JOIN FETCH` một **collection** kèm phân trang: Hibernate không thể `LIMIT` ở SQL (vì join nhân dòng), nên kéo hết về rồi phân trang trong bộ nhớ, kèm cảnh báo `HHH90003004` (Hibernate 6). Cách đúng: phân trang id trước, rồi fetch theo danh sách id; hoặc dùng batch fetching.
- Fetch cùng lúc hai collection kiểu `List` (bag) gây `MultipleBagFetchException`. Kể cả dùng `Set` để né, kết quả vẫn là tích Descartes. Tách thành nhiều query.
- Đặt `FetchType.EAGER` để "sửa" N+1 là sai hướng: N+1 vẫn xảy ra với query JPQL, chỉ là lúc nào cũng xảy ra. Mặc định nên để mọi association là `LAZY` và fetch có chủ đích theo từng use case.

## 4. Phân trang: OFFSET và keyset

### 4.1. OFFSET chậm dần theo số trang

```sql
SELECT * FROM orders ORDER BY id LIMIT 20 OFFSET 40000;
```

```text
-> Limit/Offset: 20/40000 row(s)
    -> Index scan on orders using PRIMARY  (rows=40020)
```

Để trả về 20 dòng, DB phải **đọc và bỏ đi 40.000 dòng**. Trang càng sâu càng chậm, tuyến tính theo offset. Ngoài ra, nếu có dòng được insert/xoá giữa hai lần gọi, người dùng sẽ thấy **trùng hoặc sót** dòng khi chuyển trang.

### 4.2. Keyset (cursor) pagination

Thay vì "bỏ qua N dòng", ta nói "lấy những dòng **sau** dòng cuối của trang trước":

```sql
-- Trang đầu
SELECT id, created_at, total FROM orders
ORDER BY created_at DESC, id DESC
LIMIT 20;

-- Trang sau: truyền (created_at, id) của dòng cuối trang trước
SELECT id, created_at, total FROM orders
WHERE created_at < :last_created_at
   OR (created_at = :last_created_at AND id < :last_id)
ORDER BY created_at DESC, id DESC
LIMIT 20;
```

Với index `(created_at, id)`, DB nhảy thẳng tới vị trí con trỏ và đọc đúng 20 dòng, nên **trang 1 hay trang 10.000 đều nhanh như nhau**.

:::til[MySQL không dùng range scan cho row value comparison `(a, b) < (?, ?)`]{level=senior}
Một chi tiết mình kiểm chứng được khi phân trang keyset theo `(created_at, id)`: PostgreSQL viết gọn bằng **row value comparison** `WHERE (created_at, id) < (:c, :i)` và dùng index rất tốt. Trên MySQL 8.4, cùng cú pháp đó cho `EXPLAIN` là `type: index` với `possible_keys: NULL`: MySQL không biến nó thành range scan, chỉ đi dọc index và lọc từng dòng. Trang đầu vẫn nhanh nhờ `LIMIT`, nhưng con trỏ càng sâu càng phải lọc nhiều. Dạng `OR` khai triển `created_at < :c OR (created_at = :c AND id < :i)` thì cho `type: range`. Với MySQL, hãy viết dạng khai triển.
:::

:::tradeoff[OFFSET và keyset pagination]{level=senior}
OFFSET bỏ qua N dòng (đọc rồi vứt đi), keyset lấy các dòng **sau** dòng cuối của trang trước theo một khoá sắp xếp có index.

| | OFFSET | Keyset |
| --- | --- | --- |
| Hiệu năng trang sâu | Chậm dần O(offset) | Ổn định |
| Nhảy tới trang bất kỳ | Có | Không (chỉ trước/sau) |
| Ổn định khi dữ liệu thay đổi | Có thể trùng/sót | Ổn định |
| Yêu cầu | `ORDER BY` xác định | Khoá sắp xếp **duy nhất** (thêm `id` làm tie-breaker) và index phù hợp |
| Hợp với | Admin table nhỏ, cần số trang | Feed, infinite scroll, API public, export lớn |
:::

Thường con trỏ được mã hoá (base64 của `created_at|id`) thành một chuỗi `next_cursor` trả cho client, để client không phụ thuộc vào cấu trúc bên trong.

Nếu bắt buộc phải dùng OFFSET, mẹo **deferred join** giảm chi phí: phân trang trên covering index chỉ lấy id, rồi join lại lấy cột đầy đủ cho 20 dòng.

```sql
SELECT o.*
FROM orders o
JOIN (SELECT id FROM orders ORDER BY created_at DESC, id DESC LIMIT 20 OFFSET 40000) page
  ON page.id = o.id
ORDER BY o.created_at DESC, o.id DESC;
```

Deferred join có nghĩa là DB vẫn phải bỏ qua 40.000 entry, chỉ là bỏ qua trên index gọn thay vì trên dòng đầy đủ. Bài [REST API nâng cao](/posts/thiet-ke-rest-api-nang-cao) đo mẹo này trên PostgreSQL và chỉ ra một điều kiện: nó dựa vào index-only scan, nên chỉ nhanh khi visibility map đã được VACUUM (ngay sau khi nạp dữ liệu, deferred join còn chậm hơn OFFSET thường). Bài đó cũng có cursor pagination ở mức API: cursor không bị client sửa và whitelist field sort.

Và `SELECT COUNT(*)` để hiện "tổng số trang" cũng phải quét toàn bộ dữ liệu khớp, vì InnoDB không lưu sẵn số dòng do MVCC. Với bảng lớn, cân nhắc bỏ tổng số trang, hoặc hiển thị số ước lượng.

## 5. Soft delete

Thay vì `DELETE`, đánh dấu `deleted_at = NOW()` và lọc `WHERE deleted_at IS NULL` ở mọi nơi.

**Lợi ích:** khôi phục được khi xoá nhầm; giữ lịch sử, audit; không vỡ FK của dữ liệu lịch sử (đơn hàng cũ vẫn trỏ được tới sản phẩm đã ngừng bán).

**Cái giá, thường bị đánh giá thấp:**

1. **Mọi truy vấn phải nhớ lọc.** Quên một chỗ là "dữ liệu đã xoá" hiện lại. Hibernate có `@SQLRestriction("deleted_at is null")` (Hibernate 6.3+, thay cho `@Where` đã deprecated) và `@SQLDelete` để biến `delete` thành `update`. Từ Hibernate 6.4 có annotation `@SoftDelete`. Nhưng native query, báo cáo, tool BI thì vẫn phải tự lọc.

:::pitfall[Soft delete làm vỡ unique constraint khi đăng ký lại cùng email]{level=mid}
Với soft delete (`deleted_at`), người dùng xoá tài khoản `a@x.com` rồi đăng ký lại sẽ trùng email. Sửa trong MySQL bằng generated column (đã chạy thử):

```sql
CREATE TABLE account_user (
  id           BIGINT AUTO_INCREMENT PRIMARY KEY,
  email        VARCHAR(255) NOT NULL,
  deleted_at   DATETIME NULL,
  active_email VARCHAR(255) AS (CASE WHEN deleted_at IS NULL THEN email END) STORED,
  UNIQUE KEY uq_user_active_email (active_email)
);
```

Postgres: `CREATE UNIQUE INDEX ON account_user (email) WHERE deleted_at IS NULL`.
:::

3. **Bảng và index phình ra** với dữ liệu "chết". Mọi index nên có `deleted_at` hoặc là partial index, nếu không truy vấn vẫn phải lội qua dòng đã xoá.
4. **Pháp lý:** GDPR hay luật bảo vệ dữ liệu cá nhân (ở Việt Nam là Luật Bảo vệ dữ liệu cá nhân 2025, trước đó là Nghị định 13/2023) có thể yêu cầu **xoá thật** dữ liệu cá nhân. Soft delete không đáp ứng được.
5. **Cascade:** xoá mềm khách hàng thì đơn hàng, địa chỉ của họ ra sao? FK `ON DELETE` không còn giúp, phải tự viết logic.

:::tradeoff[Soft delete hay bảng archive, audit log, trạng thái nghiệp vụ]{level=senior}
Soft delete (`deleted_at`) giúp khôi phục và giữ lịch sử, nhưng mọi query phải nhớ lọc, unique constraint bị vỡ, bảng phình ra và không đáp ứng yêu cầu xoá thật dữ liệu cá nhân.

**Các phương án thay thế:** chuyển dòng đã xoá sang **bảng archive** (bảng chính luôn gọn, unique vẫn đúng); ghi **audit log/event** cho mọi thay đổi rồi xoá thật; dùng **trạng thái nghiệp vụ** có ý nghĩa (`status = 'CANCELLED'`, `'DEACTIVATED'`) thay vì một cờ "đã xoá" chung chung. Quy tắc của mình: soft delete cho dữ liệu người dùng có thể muốn khôi phục trong thời gian ngắn, và luôn có job xoá thật/archive sau N ngày.
:::

## Bài tập

Phần này khoá học không có bài tập. Đây là các bài mình tự đặt để luyện những ý ở trên.

### Bài 1: Thiết kế index cho màn hình "đơn hàng của tôi"

**Đề:** API lấy 10 đơn mới nhất của một khách theo trạng thái: `WHERE customer_id = ? AND status = ? ORDER BY created_at DESC LIMIT 10`. Thiết kế index để không phải sort và không phải quay về bảng nếu chỉ cần `id, status, created_at`.

**Lời giải:** `(customer_id, status, created_at)`. Hai cột so sánh bằng trước, cột sắp xếp sau cùng. `EXPLAIN` cho `type: ref`, `Extra: Backward index scan; Using index`: không có `Using filesort` (index đã sắp sẵn, chỉ việc đọc ngược) và có `Using index` (covering, vì `id` là PK nằm sẵn trong secondary index). Nếu cần thêm `total`, hoặc chấp nhận lookup 10 dòng (rẻ), hoặc thêm `total` vào cuối index (đánh đổi kích thước index lấy covering).

### Bài 2: Sửa query không sargable

**Đề:** báo cáo chạy `WHERE YEAR(created_at) = 2026 AND MONTH(created_at) = 3` và luôn full scan. Viết lại.

**Lời giải:**

```sql
WHERE created_at >= '2026-03-01' AND created_at < '2026-04-01'
```

Khoảng nửa mở `[đầu tháng, đầu tháng sau)` đúng với mọi độ chính xác của thời gian (kể cả có phần giây lẻ), khác với `BETWEEN '2026-03-01' AND '2026-03-31 23:59:59'` dễ sót dòng ở giây cuối.

### Bài 3: Chuyển API phân trang sang keyset

**Đề:** `GET /orders?page=2000&size=20` chậm. Đổi sang cursor.

**Lời giải:** API mới `GET /orders?size=20&cursor=<opaque>`. Server giải mã cursor thành `(created_at, id)` rồi chạy câu keyset ở mục 4.2, trả về `items` và `next_cursor` (mã hoá từ dòng cuối), hoặc `null` khi hết. Cần index `(created_at, id)`. Giữ API cũ một thời gian cho client cũ (deprecate dần), vì keyset không hỗ trợ "nhảy tới trang 2000".

### Bài 4: Email unique với soft delete

**Đề:** bảng user có soft delete, người dùng xoá tài khoản rồi đăng ký lại bằng cùng email thì bị lỗi trùng. Sửa mà vẫn đảm bảo không có hai tài khoản *đang hoạt động* cùng email.

**Lời giải:** generated column `active_email` + unique (mục 5), mình đã chạy thử: xoá mềm `a@x.com` rồi insert lại `a@x.com` thành công, bảng có hai dòng, chỉ một dòng active. Trên Postgres dùng partial unique index.

### Bài 5: Đọc một EXPLAIN có `Using filesort`

**Đề:** màn hình admin chạy `SELECT id, total, created_at FROM orders WHERE status = 'PAID' ORDER BY created_at DESC LIMIT 50` và `EXPLAIN` cho `type: ALL`, `Extra: Using where; Using filesort`. Giải thích từng phần và đề xuất sửa.

**Lời giải:** `type: ALL` nghĩa là quét cả bảng vì không có index nào bắt đầu bằng `status`. `Using filesort` nghĩa là sau khi lọc, DB phải tự sắp xếp mọi dòng `PAID` theo `created_at` rồi mới lấy 50 dòng đầu, nên `LIMIT` không giúp gì cho phần quét. Sửa bằng index `(status, created_at)`: cột so sánh bằng trước, cột sắp xếp sau. Khi đó DB đi thẳng tới đoạn `status = 'PAID'` của index, đọc ngược theo `created_at` và dừng sau 50 dòng (`Backward index scan`, không còn filesort). Mỗi dòng vẫn phải lookup về bảng để lấy `total`; nếu muốn bỏ luôn bước này thì dùng `(status, created_at, total)`. Lưu ý selectivity: `status` ít giá trị, nhưng ở đây index vẫn đáng giá vì nó phục vụ **sắp xếp + LIMIT**, chứ không phải để lọc. Cuối cùng, đo lại bằng `EXPLAIN ANALYZE` trên dữ liệu cỡ production.

## Câu hỏi phỏng vấn

### Junior

:::interview[Index là gì, vì sao làm truy vấn nhanh hơn?]{level=junior}
Là cấu trúc dữ liệu phụ (thường là B+tree) sắp xếp sẵn theo cột, cho phép tìm trong O(log n) thay vì quét cả bảng O(n). Đổi lại, ghi chậm hơn và tốn bộ nhớ.
:::

:::interview[Bài toán N+1 là gì?]{level=junior}
Một query lấy N bản ghi cha, rồi mỗi bản ghi lại kích hoạt một query lấy dữ liệu liên quan (thường do lazy loading của ORM): tổng 1 + N query. Sửa bằng JOIN FETCH, entity graph, batch fetching hoặc DTO projection.
:::

:::interview[Khi nào **không** nên thêm index?]{level=junior}
Khi bảng rất nhỏ (quét cả bảng vẫn rẻ), khi cột có selectivity thấp và không phục vụ sắp xếp, khi bảng ghi rất nhiều mà truy vấn đọc theo cột đó hiếm, hoặc khi index mới là tiền tố của một index đã có (`(a)` thừa khi đã có `(a, b)`). Mỗi index làm chậm `INSERT`/`UPDATE` và chiếm buffer pool.
:::

### Mid

:::interview[Composite index (a, b, c) phục vụ được những truy vấn nào?]{level=mid}
Những truy vấn dùng prefix bên trái: `a`, `a,b`, `a,b,c`, cùng với sắp xếp theo cột kế tiếp khi các cột trước so sánh bằng. Không phục vụ `b` hay `c` đứng một mình. Sau một điều kiện range trên `b`, cột `c` không còn dùng để tìm kiếm.
:::

:::interview[Covering index là gì? Nhận biết trong EXPLAIN thế nào?]{level=mid}
Index chứa mọi cột mà query cần, nên DB không phải quay về bảng. MySQL hiện `Using index` trong Extra, Postgres hiện `Index Only Scan`. Trong InnoDB, PK luôn có sẵn trong secondary index nên cũng được tính là "covered".
:::

:::interview[Vì sao OFFSET lớn chậm và thay thế bằng gì?]{level=mid}
DB phải đọc rồi bỏ đi `offset` dòng trước khi trả về kết quả, chi phí tuyến tính theo độ sâu trang. Thay bằng keyset pagination: `WHERE (sort_key, id) < (last_sort_key, last_id) ORDER BY sort_key DESC, id DESC LIMIT n` với index phù hợp. Trên MySQL nên khai triển thành dạng OR để có range scan.
:::

:::interview[Một API đột nhiên chậm, bạn điều tra câu SQL thế nào?]{level=mid}
Lấy câu SQL và tham số thật từ slow query log hoặc APM. Chạy `EXPLAIN ANALYZE` để xem bước tốn nhất và so `rows` ước lượng với thực tế; lệch xa thì cập nhật statistics trước. Sau đó kiểm tra `type` (có `ALL` không), `key`/`key_len` (dùng mấy cột index), `Extra` (`Using filesort`, `Using temporary`), sargability và thứ tự cột của composite index. Sửa xong phải đo lại trên dữ liệu cỡ production.
:::

### Senior

:::interview[Vì sao UUID v4 làm khoá chính có hại trong InnoDB, và nên dùng gì?]{level=senior}
InnoDB sắp xếp dữ liệu vật lý theo PK. UUID v4 ngẫu nhiên nên mỗi insert rơi vào một chỗ bất kỳ trong cây, gây page split, page chỉ đầy một phần và buffer pool phải giữ nhiều page "nóng" hơn. UUID 16 byte (hoặc 36 byte nếu lưu dạng chuỗi) còn bị chép vào mọi secondary index. Lựa chọn: `BIGINT AUTO_INCREMENT` làm PK nội bộ và một cột UUID unique để lộ ra ngoài; hoặc ID tăng theo thời gian như UUIDv7/ULID lưu dạng `BINARY(16)`. MySQL có `UUID_TO_BIN(uuid, 1)` để đảo các phần thời gian của UUID v1 cho tăng dần.
:::

:::interview[Bạn có ủng hộ soft delete không?]{level=senior}
Tuỳ dữ liệu. Ủng hộ cho dữ liệu cần khôi phục hoặc cần giữ tham chiếu lịch sử, nhưng phải giải quyết: lọc tự động (`@SQLRestriction`/`@SoftDelete`), unique trên dòng active (partial index hoặc generated column), index có tính đến `deleted_at`, job archive/xoá thật sau N ngày, và tuân thủ yêu cầu xoá dữ liệu cá nhân. Nhiều trường hợp trạng thái nghiệp vụ rõ nghĩa (`CANCELLED`) hoặc bảng archive kèm audit log tốt hơn một cờ `deleted`.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| full table scan | /fʊl ˈteɪbl skæn/ | quét toàn bảng | "Without an index on customer_id, the query falls back to a full table scan." |
| clustered index | /ˈklʌstəd ˈɪndeks/ | index chứa dữ liệu dòng | "In InnoDB the primary key is the clustered index, so it should be short and monotonic." |
| covering index | /ˈkʌvərɪŋ ˈɪndeks/ | index chứa đủ cột cần | "I added the column to make it a covering index and avoid lookups." |
| leftmost prefix | /ˈleftməʊst ˈpriːfɪks/ | tiền tố bên trái | "The composite index only helps queries that use its leftmost prefix." |
| selectivity | /səˌlekˈtɪvəti/ | độ chọn lọc | "A status column has low selectivity, so an index on it alone rarely helps." |
| execution plan | /ˌeksɪˈkjuːʃn plæn/ | kế hoạch thực thi | "Let's check the execution plan before adding another index." |
| sargable | /ˈsɑːɡəbl/ | điều kiện dùng được index | "Wrapping the column in DATE() makes the predicate non-sargable." |
| filesort | /ˈfaɪlsɔːt/ | bước sắp xếp thêm ngoài index | "Using filesort tells me the index doesn't match the ORDER BY." |
| lazy loading | /ˈleɪzi ˈləʊdɪŋ/ | chỉ tải dữ liệu liên quan khi được truy cập | "Lazy loading inside a loop is the usual cause of N+1 queries." |
| keyset pagination | /ˈkiːset ˌpædʒɪˈneɪʃn/ | phân trang theo con trỏ | "Keyset pagination keeps deep pages as fast as the first one." |
| tie-breaker | /ˈtaɪ ˌbreɪkə/ | tiêu chí phụ phá hoà | "I always add the id as a tie-breaker so the sort order is unique." |
| soft delete | /sɒft dɪˈliːt/ | xoá mềm bằng cờ/thời điểm xoá | "Soft delete needs a partial unique index, otherwise re-registration fails." |
| page split | /peɪdʒ splɪt/ | tách một page index đầy thành hai | "Random UUID keys cause page splits all over the clustered index." |

---

*Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
