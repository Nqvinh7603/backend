---
title: "Database (phần 3): Index, transaction, isolation, locking và các bài toán production"
description: "Đi sâu vào cách database chạy thật: B+tree index, composite và covering index, EXPLAIN, ACID, isolation level và anomaly, locking/MVCC, N+1, phân trang keyset và soft delete."
date: 2026-11-17
area: database
level: senior
kind: concept
series: backend-fundamentals
tags: [b-tree-index, composite-index, isolation-level, mvcc, optimistic-locking, keyset-pagination]
---

[Phần 1](/posts/database) và [phần 2](/posts/database-phan-2) trả lời câu hỏi "lưu gì, lưu ở đâu, truy vấn thế nào". Phần này đi tiếp: **vì sao một câu SQL đúng vẫn chậm, và vì sao code đúng vẫn sai khi có nhiều request đồng thời.** Đây là những thứ khoá học không đi sâu nhưng gần như chắc chắn xuất hiện trong phỏng vấn backend senior và trong sự cố production.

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

### 1.8. Cái giá của index

Index không miễn phí:

- **Ghi chậm hơn:** mỗi `INSERT` phải cập nhật mọi index; mỗi `UPDATE` cột có index phải sửa index đó.
- **Tốn bộ nhớ:** index cạnh tranh buffer pool với dữ liệu.
- **Index thừa:** `(a)` là thừa nếu đã có `(a, b)`.

:::til[MySQL 8 có invisible index để gỡ index an toàn]{level=senior}
Để gỡ index an toàn trên production, MySQL 8 có **invisible index**: `ALTER TABLE orders ALTER INDEX idx_x INVISIBLE`. Optimizer bỏ qua nó nhưng index vẫn được duy trì; nếu có query chậm đi thì bật lại ngay, không phải build lại. Bảng `sys.schema_unused_indexes` (MySQL) và `pg_stat_user_indexes` (Postgres) giúp tìm index không ai dùng.
:::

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

## 3. Transaction và ACID

**Transaction** là một nhóm thao tác được xử lý như một đơn vị: thành công hết hoặc không có gì xảy ra.

```sql
START TRANSACTION;
UPDATE account SET balance = balance - 500000 WHERE id = 1;
UPDATE account SET balance = balance + 500000 WHERE id = 2;
INSERT INTO transfer_log (from_id, to_id, amount) VALUES (1, 2, 500000);
COMMIT;   -- hoặc ROLLBACK nếu có lỗi
```

| Tính chất | Ý nghĩa | InnoDB làm thế nào |
| --- | --- | --- |
| **Atomicity** | Tất cả hoặc không gì cả | **Undo log** lưu giá trị cũ để rollback |
| **Consistency** | Chuyển từ trạng thái hợp lệ sang trạng thái hợp lệ (ràng buộc luôn đúng) | Constraint, FK, cộng với logic đúng của ứng dụng |
| **Isolation** | Transaction đồng thời không thấy trạng thái dở dang của nhau (ở mức độ tuỳ isolation level) | Lock + MVCC |
| **Durability** | Đã commit thì không mất khi crash | **Redo log** (WAL) được ghi và fsync khi commit, rồi mới ghi dần page dữ liệu |

:::tradeoff[`innodb_flush_log_at_trx_commit`: an toàn hay tốc độ commit]{level=senior}
Về durability: `innodb_flush_log_at_trx_commit = 1` (mặc định) fsync redo log mỗi lần commit, an toàn nhất. Đặt 2 hoặc 0 nhanh hơn nhưng có thể mất khoảng 1 giây giao dịch khi crash hệ điều hành/máy. Postgres có `synchronous_commit` với ý tương tự.
:::

:::pitfall[`@Transactional` bị bỏ qua khi gọi từ method trong cùng class]{level=mid}
Phía Spring: `@Transactional` mở transaction qua proxy. Gọi một method `@Transactional` từ method khác **trong cùng class** (self-invocation) thì không đi qua proxy, nên không có transaction. Mặc định Spring chỉ rollback với `RuntimeException`/`Error`, không rollback với checked exception trừ khi khai `rollbackFor`. Và đừng gọi HTTP sang service khác bên trong transaction: transaction kéo dài sẽ giữ lock và giữ connection trong pool.
:::

## 4. Isolation level và các anomaly

Chạy nhiều transaction đồng thời có thể sinh ra các hiện tượng sau:

| Anomaly | Mô tả |
| --- | --- |
| **Dirty read** | Đọc được dữ liệu transaction khác **chưa commit** (rồi nó rollback). |
| **Non-repeatable read** | Đọc cùng một dòng hai lần trong một transaction, ra hai giá trị khác nhau vì transaction khác đã update và commit. |
| **Phantom read** | Chạy cùng một điều kiện hai lần, lần sau xuất hiện **dòng mới** (do transaction khác insert). |
| **Lost update** | Hai transaction cùng đọc rồi cùng ghi dựa trên giá trị đã đọc; ghi sau đè mất ghi trước. |
| **Write skew** | Hai transaction đọc cùng một tập dữ liệu, mỗi bên ghi vào **dòng khác nhau**, và tổ hợp kết quả vi phạm ràng buộc (ví dụ: "luôn phải có ít nhất 1 bác sĩ trực", hai bác sĩ cùng xin nghỉ cùng lúc). |

Chuẩn SQL định nghĩa bốn mức:

| Level | Dirty read | Non-repeatable | Phantom |
| --- | --- | --- | --- |
| READ UNCOMMITTED | Có thể | Có thể | Có thể |
| READ COMMITTED | Không | Có thể | Có thể |
| REPEATABLE READ | Không | Không | Có thể (theo chuẩn) |
| SERIALIZABLE | Không | Không | Không |

Thực tế từng DB khác chuẩn đáng kể, và phỏng vấn senior hay xoáy vào đây:

:::pitfall[REPEATABLE READ của InnoDB không chống lost update và write skew]{level=senior}
Isolation level thực tế của từng DB khác chuẩn SQL:

- **MySQL InnoDB mặc định REPEATABLE READ.** Đọc thường (consistent read) dùng một snapshot tạo ở lần đọc đầu tiên, nên không thấy phantom. Đọc có khoá (`SELECT ... FOR UPDATE`, `UPDATE`, `DELETE`) đọc **bản mới nhất** và dùng **next-key lock** (khoá dòng + khoảng trống trước nó) để chặn insert phantom. Nhưng InnoDB RR **không phát hiện lost update** và **không chống write skew**.
- **PostgreSQL mặc định READ COMMITTED.** Mức REPEATABLE READ của Postgres là snapshot isolation thật: nếu hai transaction cùng sửa một dòng, transaction thứ hai bị lỗi `could not serialize access due to concurrent update` và phải retry, nên lost update bị chặn. SERIALIZABLE của Postgres (SSI) chặn được cả write skew.
- Oracle không có READ UNCOMMITTED và REPEATABLE READ.
:::

### Lost update: ví dụ thật

Mình chạy thử trên MySQL 8.4 (mặc định REPEATABLE READ): ví có 100, T1 cộng 10, T2 cộng 50, mỗi bên **đọc giá trị trong ứng dụng rồi ghi lại**.

```mermaid
sequenceDiagram
  participant T1
  participant DB as wallet.balance
  participant T2
  T1->>DB: SELECT balance (100)
  T2->>DB: SELECT balance (100)
  T2->>DB: UPDATE balance = 100 + 50
  T2->>DB: COMMIT (150)
  T1->>DB: UPDATE balance = 100 + 10
  T1->>DB: COMMIT (110, mất 50 của T2)
```

Kết quả cuối là **110** thay vì 160. Nâng isolation level lên RR không cứu được trong MySQL. Có bốn cách sửa:

```sql
-- 1. Cập nhật nguyên tử: để DB tự đọc-sửa-ghi trên bản mới nhất
UPDATE wallet SET balance = balance + 10 WHERE id = 1;

-- 2. Có điều kiện nghiệp vụ: trừ kho chỉ khi còn hàng
UPDATE product SET stock = stock - 1 WHERE id = ? AND stock >= 1;
-- affected rows = 0 nghĩa là hết hàng

-- 3. Khoá bi quan (pessimistic): khoá dòng ngay khi đọc
START TRANSACTION;
SELECT balance FROM wallet WHERE id = 1 FOR UPDATE;
UPDATE wallet SET balance = ? WHERE id = 1;
COMMIT;

-- 4. Khoá lạc quan (optimistic): cột version
UPDATE wallet SET balance = ?, version = version + 1
WHERE id = 1 AND version = ?;
-- affected rows = 0 nghĩa là có người sửa trước, đọc lại rồi thử lại
```

:::tradeoff[Optimistic locking và pessimistic locking]{level=senior}
Khi ứng dụng đọc giá trị rồi ghi lại (dễ gây lost update), có thể khoá lạc quan bằng cột `version` (`UPDATE ... WHERE id = ? AND version = ?`) hoặc khoá bi quan bằng `SELECT ... FOR UPDATE`.

JPA/Hibernate có `@Version` cho khoá lạc quan (ném `OptimisticLockException`) và `@Lock(LockModeType.PESSIMISTIC_WRITE)` cho khoá bi quan.

| | Optimistic | Pessimistic |
| --- | --- | --- |
| Phù hợp | Xung đột hiếm, đọc nhiều | Xung đột thường xuyên, mỗi lần thử lại tốn kém |
| Chi phí | Retry khi xung đột | Giữ lock, giảm throughput, có thể deadlock |
| Giữ được qua nhiều request | Có (version gửi về client) | Không (lock chỉ sống trong transaction) |
:::

## 5. Locking và MVCC

### 5.1. Các loại lock trong InnoDB

- **Shared (S)** và **Exclusive (X)** lock ở mức dòng. `SELECT ... FOR SHARE` lấy S, `FOR UPDATE`/`UPDATE`/`DELETE` lấy X.

:::pitfall[`UPDATE` trên cột không có index có thể khoá cả bảng]{level=senior}
InnoDB khoá **bản ghi trong index**, không khoá "dòng" trừu tượng. `UPDATE ... WHERE note = 'x'` trên cột không có index phải quét và **khoá mọi dòng đã quét** (ở RR). Một câu update thiếu index có thể khoá cả bảng.
:::

- **Gap lock** khoá khoảng trống giữa các bản ghi index; **next-key lock** = record lock + gap lock trước nó. Chúng có ở RR để chống phantom, và là nguồn deadlock "khó hiểu" khi nhiều transaction insert vào cùng một khoảng. Ở READ COMMITTED, InnoDB gần như không dùng gap lock.
- **Metadata lock (MDL):** `ALTER TABLE` phải chờ mọi transaction đang dùng bảng kết thúc. Một transaction quên commit + một lệnh `ALTER` = mọi query sau đều xếp hàng chờ. Đây là một sự cố production kinh điển.

### 5.2. `SKIP LOCKED` và `NOWAIT`

Mẫu "job queue trong database" (MySQL 8+, Postgres 9.5+):

```sql
START TRANSACTION;
SELECT id FROM job
WHERE status = 'READY' AND run_at <= NOW()
ORDER BY run_at
LIMIT 10
FOR UPDATE SKIP LOCKED;     -- worker khác đã khoá dòng nào thì bỏ qua dòng đó
UPDATE job SET status = 'RUNNING' WHERE id IN (...);
COMMIT;
```

Nhiều worker chạy song song mà không giành nhau cùng một job và không phải chờ nhau. `NOWAIT` thì báo lỗi ngay thay vì chờ lock.

### 5.3. Deadlock

T1 khoá A rồi chờ B, T2 khoá B rồi chờ A. InnoDB phát hiện vòng chờ, rollback một bên (lỗi 1213) để bên kia chạy tiếp. Cách phòng:

1. **Khoá theo thứ tự nhất quán**, ví dụ chuyển tiền luôn khoá tài khoản có id nhỏ trước.
2. Giữ transaction **ngắn**, không gọi mạng bên trong.
3. Có index cho điều kiện `WHERE` của `UPDATE`/`DELETE` để khoá ít dòng.
4. **Retry** có giới hạn khi gặp deadlock, vì deadlock là chuyện bình thường của hệ thống đồng thời, không phải bug cần loại bỏ tuyệt đối. Xem chi tiết lần gần nhất bằng `SHOW ENGINE INNODB STATUS`.

### 5.4. MVCC: đọc không chặn ghi

**MVCC** (Multi-Version Concurrency Control): thay vì bắt người đọc chờ người ghi, DB giữ **nhiều phiên bản** của một dòng. Mỗi transaction đọc phiên bản phù hợp với snapshot của nó.

- **InnoDB:** dòng mới nằm trong clustered index; các phiên bản cũ được dựng lại từ **undo log** theo chuỗi con trỏ. Mỗi consistent read có một **read view** (danh sách transaction đang chạy) để quyết định phiên bản nào "nhìn thấy được". RC tạo read view mới cho **mỗi câu lệnh**, RR tạo **một lần** cho cả transaction.
- **PostgreSQL:** mỗi lần `UPDATE` tạo **một bản sao dòng mới** trong heap, bản cũ được đánh dấu bằng `xmax`. `VACUUM` dọn bản cũ sau.

:::pitfall[Transaction chạy lâu làm undo log hoặc dead tuple phình to]{level=senior}
Với MVCC, hệ quả production: **transaction chạy lâu là kẻ thù**. Nó giữ snapshot cũ, nên undo log (MySQL, theo dõi qua *history list length*) hoặc dead tuple (Postgres) không dọn được. Bảng phình to, mọi query chậm dần. Một batch job mở transaction 2 tiếng, hay một phiên console để `BEGIN` rồi đi ăn trưa, đều có thể gây chuyện này.
:::

## 6. Bài toán N+1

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

## 7. Phân trang: OFFSET và keyset

### 7.1. OFFSET chậm dần theo số trang

```sql
SELECT * FROM orders ORDER BY id LIMIT 20 OFFSET 40000;
```

```text
-> Limit/Offset: 20/40000 row(s)
    -> Index scan on orders using PRIMARY  (rows=40020)
```

Để trả về 20 dòng, DB phải **đọc và bỏ đi 40.000 dòng**. Trang càng sâu càng chậm, tuyến tính theo offset. Ngoài ra, nếu có dòng được insert/xoá giữa hai lần gọi, người dùng sẽ thấy **trùng hoặc sót** dòng khi chuyển trang.

### 7.2. Keyset (cursor) pagination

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

Và `SELECT COUNT(*)` để hiện "tổng số trang" cũng phải quét toàn bộ dữ liệu khớp, vì InnoDB không lưu sẵn số dòng do MVCC. Với bảng lớn, cân nhắc bỏ tổng số trang, hoặc hiển thị số ước lượng.

## 8. Soft delete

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

### Bài 3: Bán hàng flash sale không bị âm kho

**Đề:** 1.000 request đồng thời mua sản phẩm còn 1 cái. Code hiện tại: đọc `stock`, `if (stock > 0)` thì `UPDATE stock = stock - 1`. Kết quả bán được nhiều hơn 1. Sửa.

**Lời giải:** bỏ check-then-act ở tầng ứng dụng, đẩy điều kiện vào câu `UPDATE` nguyên tử:

```sql
UPDATE product SET stock = stock - 1 WHERE id = :id AND stock >= 1;
```

Mình chạy thử: lần mua thứ nhất affected rows = 1, lần thứ hai = 0. Trong Java, `int updated = repo.decrementStock(id)`; nếu `updated == 0` thì trả "hết hàng". Câu `UPDATE` lấy X lock trên dòng, nên các request được tuần tự hoá ngay trên dòng đó, không cần `SELECT ... FOR UPDATE` riêng. Thêm `CHECK (stock >= 0)` làm lưới an toàn cuối cùng. Ở quy mô rất lớn, một dòng "nóng" thành nút thắt; khi đó mới cần đến Redis `DECR` hoặc chia kho thành nhiều dòng (bucket).

### Bài 4: Chuyển API phân trang sang keyset

**Đề:** `GET /orders?page=2000&size=20` chậm. Đổi sang cursor.

**Lời giải:** API mới `GET /orders?size=20&cursor=<opaque>`. Server giải mã cursor thành `(created_at, id)` rồi chạy câu keyset ở mục 7.2, trả về `items` và `next_cursor` (mã hoá từ dòng cuối), hoặc `null` khi hết. Cần index `(created_at, id)`. Giữ API cũ một thời gian cho client cũ (deprecate dần), vì keyset không hỗ trợ "nhảy tới trang 2000".

### Bài 5: Job queue nhiều worker

**Đề:** 5 instance cùng xử lý bảng `job`, đôi khi một job bị chạy hai lần. Sửa.

**Lời giải:** mỗi worker lấy job bằng `SELECT ... FOR UPDATE SKIP LOCKED` rồi đổi trạng thái sang `RUNNING` trong cùng transaction (mục 5.2). Cần index `(status, run_at)`. Thêm `locked_until`/`heartbeat` để job của worker chết giữa chừng được nhận lại, và làm handler **idempotent**, vì "exactly once" không có thật khi có crash.

### Bài 6: Email unique với soft delete

**Đề:** bảng user có soft delete, người dùng xoá tài khoản rồi đăng ký lại bằng cùng email thì bị lỗi trùng. Sửa mà vẫn đảm bảo không có hai tài khoản *đang hoạt động* cùng email.

**Lời giải:** generated column `active_email` + unique (mục 8), mình đã chạy thử: xoá mềm `a@x.com` rồi insert lại `a@x.com` thành công, bảng có hai dòng, chỉ một dòng active. Trên Postgres dùng partial unique index.

## Câu hỏi phỏng vấn

### Junior

:::interview[Index là gì, vì sao làm truy vấn nhanh hơn?]{level=junior}
Là cấu trúc dữ liệu phụ (thường là B+tree) sắp xếp sẵn theo cột, cho phép tìm trong O(log n) thay vì quét cả bảng O(n). Đổi lại, ghi chậm hơn và tốn bộ nhớ.
:::

:::interview[ACID là gì?]{level=junior}
Atomicity (tất cả hoặc không gì cả), Consistency (luôn giữ ràng buộc hợp lệ), Isolation (transaction đồng thời không thấy trạng thái dở dang của nhau theo mức isolation), Durability (đã commit thì không mất khi crash, nhờ redo log/WAL).
:::

:::interview[Bài toán N+1 là gì?]{level=junior}
Một query lấy N bản ghi cha, rồi mỗi bản ghi lại kích hoạt một query lấy dữ liệu liên quan (thường do lazy loading của ORM): tổng 1 + N query. Sửa bằng JOIN FETCH, entity graph, batch fetching hoặc DTO projection.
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

:::interview[Optimistic và pessimistic locking khác nhau thế nào? Khi nào dùng cái nào?]{level=mid}
Optimistic: không khoá, kiểm tra cột version khi ghi, xung đột thì retry. Hợp khi xung đột hiếm và cần giữ qua nhiều request. Pessimistic: `SELECT ... FOR UPDATE` khoá dòng trong transaction. Hợp khi xung đột thường xuyên hoặc retry đắt, nhưng giảm throughput và có thể deadlock.
:::

### Senior

:::interview[MySQL REPEATABLE READ có chống được lost update không? So với PostgreSQL.]{level=senior}
Không, nếu ứng dụng đọc giá trị rồi ghi lại giá trị tính sẵn. InnoDB cho câu `UPDATE` ghi đè lên bản mới nhất mà không báo lỗi. PostgreSQL REPEATABLE READ phát hiện dòng đã bị transaction khác sửa sau snapshot và ném serialization error để ứng dụng retry. Cách sửa trung lập DB: update nguyên tử (`SET x = x + ?`), điều kiện trong WHERE, `FOR UPDATE`, hoặc optimistic version.
:::

:::interview[Write skew là gì, isolation level nào chặn được?]{level=senior}
Hai transaction cùng đọc một tập dữ liệu thoả ràng buộc, mỗi bên sửa một dòng khác nhau, tổ hợp lại vi phạm ràng buộc (hai bác sĩ cùng xin nghỉ khi chỉ còn hai người trực). Snapshot isolation (MySQL RR, Postgres RR) không chặn được. Cần SERIALIZABLE (Postgres SSI), hoặc khoá tường minh tập dữ liệu đã đọc (`FOR UPDATE` trên các dòng liên quan, hoặc khoá một dòng "đại diện"), hoặc biến ràng buộc thành constraint của DB.
:::

:::interview[MVCC hoạt động thế nào trong InnoDB và vì sao transaction dài nguy hiểm?]{level=senior}
Mỗi dòng có id transaction cuối cùng sửa nó và con trỏ tới undo log chứa phiên bản cũ. Consistent read dùng read view để chọn phiên bản nhìn thấy được, dựng lại từ undo nếu cần. Transaction dài giữ read view cũ nên purge không dọn được undo log (history list length tăng), mọi đọc phải lội qua chuỗi phiên bản dài hơn, hiệu năng giảm. Nó còn giữ lock và metadata lock, có thể chặn `ALTER TABLE`.
:::

:::interview[Một câu UPDATE gây khoá diện rộng và deadlock, bạn điều tra thế nào?]{level=senior}
Kiểm tra `WHERE` có dùng index không, vì InnoDB khoá mọi bản ghi index nó quét, quét cả bảng là khoá cả bảng. Xem `SHOW ENGINE INNODB STATUS` (phần LATEST DETECTED DEADLOCK), `performance_schema.data_locks` để biết khoá nào đang giữ/chờ. Sửa: thêm index, khoá theo thứ tự nhất quán, rút ngắn transaction, cân nhắc READ COMMITTED để giảm gap lock nếu nghiệp vụ cho phép, và retry khi deadlock.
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
| isolation level | /ˌaɪsəˈleɪʃn ˈlevl/ | mức cô lập | "Postgres defaults to READ COMMITTED, while MySQL defaults to REPEATABLE READ." |
| lost update | /lɒst ˈʌpdeɪt/ | mất cập nhật | "A read-modify-write in application code caused a lost update." |
| write skew | /raɪt skjuː/ | lệch ghi | "Snapshot isolation doesn't prevent write skew; you need SERIALIZABLE or explicit locks." |
| deadlock | /ˈdedlɒk/ | khoá chết | "We avoid deadlocks by always locking accounts in ascending id order." |
| pessimistic locking | /ˌpesɪˈmɪstɪk ˈlɒkɪŋ/ | khoá bi quan | "Pessimistic locking makes sense when conflicts are frequent." |
| optimistic locking | /ˌɒptɪˈmɪstɪk ˈlɒkɪŋ/ | khoá lạc quan | "With optimistic locking, a version column detects concurrent changes." |
| snapshot | /ˈsnæpʃɒt/ | ảnh chụp dữ liệu tại một thời điểm | "Each transaction reads from a consistent snapshot." |
| keyset pagination | /ˈkiːset ˌpædʒɪˈneɪʃn/ | phân trang theo con trỏ | "Keyset pagination keeps deep pages as fast as the first one." |
| tie-breaker | /ˈtaɪ ˌbreɪkə/ | tiêu chí phụ phá hoà | "I always add the id as a tie-breaker so the sort order is unique." |
| idempotent | /ˌaɪdemˈpəʊtənt/ | chạy nhiều lần cùng kết quả | "Job handlers must be idempotent because retries will happen." |
| bloat | /bləʊt/ | phình to | "Long-running transactions cause table bloat in Postgres." |

---

*Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
