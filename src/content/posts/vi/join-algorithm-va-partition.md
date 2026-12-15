---
title: "JOIN chạy thế nào (nested loop, hash join, merge join) và khi nào partition bảng"
description: "Ba thuật toán join và khi nào database chọn từng cái, hash join tràn đĩa, bẫy LEFT JOIN với WHERE, join decomposition, partition khác sharding ra sao, giới hạn của MySQL partitioning, và các bậc xử lý một bảng quá lớn."
date: 2026-11-18
area: database
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [nested-loop-join, hash-join, merge-join, table-partitioning, partition-pruning, sharding]
---

> Cụm bài **Tối ưu truy vấn**: [1. SQL chạy thế nào và đọc execution plan](/posts/sql-chay-the-nao-va-execution-plan) · [2. Lab index PostgreSQL trên dataset hãng bay](/posts/explain-analyze-postgres-thuc-hanh) · **3. Thuật toán JOIN và partition**

:::summary
```mermaid
flowchart LR
  subgraph Build["1. Build: input nhỏ"]
    C["bookings đã lọc"] --> H["Hash table theo book_ref"]
  end
  subgraph Probe["2. Probe: input lớn"]
    T["tickets 3,1 triệu dòng"] --> L{"có trong bảng?"}
  end
  H -.-> L
  L -->|"có"| O["Trả dòng ghép"]
```

- **Nested loop**: mỗi dòng ngoài tra bảng trong; cần index ở bảng trong, hợp `LIMIT`.
- **Hash join**: build từ input nhỏ, probe bằng input lớn; cần bộ nhớ, thiếu thì tràn đĩa (`Batches > 1`).
- **Merge join**: đi song song hai input đã sắp xếp; PostgreSQL dùng thường, MySQL không có.
- Điều kiện trên bảng bên phải đặt ở `WHERE` biến `LEFT JOIN` thành `INNER JOIN`.
- **Partition** chia bảng trong một server; **shard** chia qua nhiều server để tăng khả năng ghi.

**Đọc tiếp nếu:** bạn thấy `Hash Join` hay `Nested Loop` trong plan mà không biết nó tốt hay xấu, hoặc ai đó đề xuất "partition bảng cho nhanh".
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

## 1. Vấn đề

Cùng câu `bookings JOIN tickets` trên 2,1 triệu booking và 3,1 triệu vé: nested loop mất **3,7 giây**, hash join **0,7 giây**. Database tự chọn cách ghép, và chọn sai khi ước lượng số dòng sai.

## 2. Ý chính

| Thuật toán | Hợp khi | Hỏng khi |
| --- | --- | --- |
| Nested loop | outer ít dòng, inner có index, `LIMIT` | outer lớn hơn ước lượng, inner thiếu index |
| Hash join | join phần lớn hai bảng lớn, điều kiện bằng | thiếu bộ nhớ |
| Merge join (PostgreSQL) | đã có thứ tự theo khoá, cần `ORDER BY` khoá join | phải sort hai input lớn |

Plan tệ thì nghi **ước lượng số dòng** sai trước khi nghi thuật toán. MySQL chỉ có nested loop và hash join (từ 8.0.18).

`work_mem` của PostgreSQL là giới hạn **cho mỗi node** Sort hay Hash của mỗi query: 200 connection × 3 node × 256 MB có thể làm server hết RAM. Chỉ tăng cho job báo cáo bằng `SET LOCAL`.

### 2.1 Khi nào partition?

Partition tách dòng theo **partition key**; **pruning** là planner bỏ qua partition không chứa dòng cần tìm.

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Partition RANGE theo thời gian | dữ liệu có vòng đời, truy vấn lọc theo ngày, cần xoá cả tháng | truy vấn chính không lọc theo key |
| Shard | một node (kể cả replica) không chịu nổi tải ghi | còn có thể sửa query, index, archive |

Đếm một tháng trên bảng thường: Seq Scan cả bảng, 188 ms; trên bảng partition: chỉ quét một partition, 11,6 ms. Bỏ dữ liệu một tháng: `DELETE` 316 ms và sinh WAL, `DETACH PARTITION` 2 ms. Nhưng tra theo `book_ref` (không có key) thành **15 Index Scan**, mỗi partition một.

## 3. Trong SQL

Bẫy `LEFT JOIN` hay gặp nhất, và cách tạo bảng partition.

```sql
-- Mọi khách, kèm đơn PAID nếu có: điều kiện ở ON
SELECT c.name, o.id FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id AND o.status = 'PAID';
-- An | 10    Binh | NULL    Chi | NULL

-- Điều kiện ở WHERE: NULL = 'PAID' không đúng, khách không có đơn bị loại
SELECT c.name, o.id FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id
WHERE o.status = 'PAID';
-- An | 10            (plan ra Hash Join, không còn Hash Left Join)

CREATE TABLE bookings_p (
  book_ref char(6) NOT NULL, book_date timestamptz NOT NULL, total_amount numeric(10,2) NOT NULL,
  PRIMARY KEY (book_ref, book_date)            -- bắt buộc chứa partition key
) PARTITION BY RANGE (book_date);
CREATE TABLE bookings_p_201703 PARTITION OF bookings_p
  FOR VALUES FROM ('2017-03-01') TO ('2017-04-01');
```

Unique chỉ kiểm **trong từng partition**: với PK `(book_ref, book_date)`, `book_ref` không còn được đảm bảo duy nhất toàn bảng.

::::deep[Đọc ba thuật toán trong plan]
```text
Nested Loop  (actual time=1.378..428.104 rows=196171 loops=1)
  ->  Seq Scan on bookings b  (rows=132789)
  ->  Index Only Scan using tickets_book_ref_idx on tickets t  (actual time=0.002..0.002 rows=1 loops=132789)
```

Mỗi lookup 0,002 ms, nhân `loops=132789` thành khoảng 270 ms.

```text
Hash Join  (actual time=148.566..728.749 rows=196171 loops=1)
  ->  Seq Scan on tickets t  (rows=3100000)
  ->  Hash  (rows=132789)  Buckets: 262144  Batches: 1  Memory Usage: 7106kB
```

`Batches: 1` là vừa bộ nhớ. Hạ `work_mem` xuống 1 MB thì thành `Batches: 4` kèm `temp written`: đã tràn đĩa. Merge join xuất hiện khi `ORDER BY` trùng khoá join và có index ở cả hai phía: không Sort, không hash table, dừng sớm khi có `LIMIT`.

Bảng quá lớn thì leo từng bậc, đo trước mỗi bậc: viết lại query → index → archive → cache → read replica → partition hay shard → database khác. Bậc sau đắt và khó quay lại hơn.
::::

## 4. Làm việc với AI

**Giao cho AI:** đọc plan dài, chỉ ra node có ước lượng lệch nhiều nhất.

**Tự kiểm trong code AI viết:**

- [ ] Cột trong `ON` có index ở phía inner.
- [ ] Điều kiện trên bảng bên phải của `LEFT JOIN` nằm ở `ON`, trừ khi cố ý lọc (`WHERE o.id IS NULL`).
- [ ] Không tăng `work_mem` toàn server; chỉ `SET LOCAL` cho job cần.
- [ ] Partition chỉ khi truy vấn chính lọc theo partition key; điều kiện không bọc key trong hàm.

## 5. Bài tập

### Bài 1: Duyệt báo cáo "mọi khách hàng"

AI thêm bộ lọc vào báo cáo "mọi khách hàng và doanh thu tháng này", mô tả "chỉ thêm điều kiện thời gian". Báo cáo từ 12.000 khách còn 3.400. Tìm lỗi, sửa.

```sql
SELECT c.id, c.name, coalesce(sum(o.total), 0) AS revenue
FROM customers c LEFT JOIN orders o ON o.customer_id = c.id
WHERE o.created_at >= date_trunc('month', now())
GROUP BY c.id, c.name;
```

::::deep[Lời giải Bài 1]
Điều kiện trên `o` nằm ở `WHERE`: khách không có đơn tháng này có `o.created_at` NULL, bị loại. `LEFT JOIN` thành `INNER JOIN`, chỉ còn 3.400 khách có đơn.

Sửa: chuyển điều kiện lên `ON`: `LEFT JOIN orders o ON o.customer_id = c.id AND o.created_at >= date_trunc('month', now())`. Kiểm: `count(*)` kết quả bằng `count(*)` của `customers`. Test với một khách không có đơn nào.
::::

### Bài 2: Chọn partition hay không

Bảng `bookings` 800 triệu dòng, 600 GB. p95 API "lịch sử đặt chỗ của hành khách" từ 50 ms lên 900 ms. AI đề xuất partition theo tháng của `book_date`. API lọc theo `passenger_id`, sắp `book_date DESC`, phân trang bằng `OFFSET`. Chọn, nêu lý do.

::::deep[Lời giải Bài 2]
Không partition theo tháng lúc này: truy vấn chính lọc theo `passenger_id`, không theo `book_date`, nên mọi partition đều bị quét; còn tệ hơn.

Leo bậc thấp trước: index `(passenger_id, book_date DESC)` và đổi `OFFSET` sang keyset pagination (`WHERE passenger_id = :id AND book_date < :last ORDER BY book_date DESC LIMIT 20`). Hai bước này thường đưa p95 về vài chục ms.

Partition theo tháng vẫn đáng làm sau nếu cần xoá dữ liệu cũ rẻ (`DETACH PARTITION`), và khi đó index trên vẫn tạo được trên mọi partition.
::::

## Tóm tắt

- Nested loop cần index, hash join cần bộ nhớ, merge join cần thứ tự.
- `work_mem` tính cho từng node; chỉ tăng cho job báo cáo.
- Điều kiện trên bảng bên phải của `LEFT JOIN` nằm ở `ON`.
- Partition chỉ có lợi khi truy vấn lọc theo key; shard mới tăng khả năng ghi.

Đọc thêm: [Lab index PostgreSQL trên dataset hãng bay](/posts/explain-analyze-postgres-thuc-hanh).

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
