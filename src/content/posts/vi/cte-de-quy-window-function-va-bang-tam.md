---
title: "Subquery, CTE, CTE đệ quy, window function và bảng tạm"
description: "Khi nào subquery chạy lặp từng dòng, CTE được nhúng hay materialize, duyệt cây bằng WITH RECURSIVE và chặn vòng lặp, window function với frame mặc định gây sai, top-N mỗi nhóm, xoá trùng, khi nào cần bảng tạm; số đo trên PostgreSQL 18 với 1 triệu dòng và cách duyệt câu SQL do AI viết."
date: 2026-11-19
area: database
level: mid
kind: concept
series: backend-fundamentals
tags: [cte, recursive-cte, window-function, subquery, temporary-table]
---

:::summary
```mermaid
flowchart TD
  N{"Cần gì?"} -->|"Một giá trị, một điều kiện"| SQ["Subquery: IN, EXISTS, scalar"]
  SQ -->|"Tương quan, nhiều dòng ngoài"| J["Viết lại: JOIN bảng đã tổng hợp"]
  N -->|"Chia câu dài thành bước có tên"| CTE["CTE: WITH"]
  N -->|"Cây, đồ thị"| R["WITH RECURSIVE + chặn vòng lặp"]
  N -->|"Tính theo nhóm, giữ từng dòng"| W["Window: OVER (PARTITION BY ... ORDER BY ...)"]
  N -->|"Kết quả trung gian lớn, dùng nhiều lần"| T["Bảng tạm + index + ANALYZE"]
```

- Correlated subquery chạy lại mỗi dòng ngoài: 200.000 dòng mất 9,7 giây, viết lại bằng JOIN còn 127 ms.
- CTE (`WITH`) đặt tên cho một bước, **không** phải bảng tạm; ép `MATERIALIZED` sai chỗ chậm hàng nghìn lần.
- `WITH RECURSIVE` lấy cây 5.000 node trong một câu; dữ liệu có vòng lặp thì phải chặn bằng path, `CYCLE` hoặc độ sâu.
- Có `ORDER BY` trong `OVER` thì frame mặc định là `RANGE`: dòng đồng hạng bị cộng chung, không báo lỗi.
- Bảng tạm có thống kê thật và index, nhưng phải tự `ANALYZE` và dễ rò qua connection pool.

**Đọc tiếp nếu:** bạn viết báo cáo SQL nhiều bước, duyệt cây trong database, hoặc đang duyệt câu SQL dài do AI viết.
:::

::::sheet
### Subquery chạy lặp
**Correlated subquery** (tham chiếu dòng của câu ngoài) trong `SELECT` chạy lại **mỗi dòng ngoài một lần**. Viết lại bằng JOIN với bảng đã tổng hợp.

| Số dòng ngoài | Correlated | JOIN bảng tổng hợp |
| --- | --- | --- |
| 2.000 | 307 ms | 98 ms |
| 200.000 | 9.684 ms | 127 ms |

### CTE là đặt tên một bước
**CTE** (`WITH`) giúp đọc câu dài theo bước, **không** phải bảng tạm. PostgreSQL 12+ nhúng CTE vào câu chính nếu dùng một lần.

```sql
WITH paid AS (
  SELECT customer_id, sum(amount) AS total
  FROM orders WHERE status = 'PAID'
  GROUP BY customer_id
)
SELECT c.name, p.total
FROM customer c JOIN paid p
  ON p.customer_id = c.id;
```

### WITH RECURSIVE duyệt cây
Phần **neo** (dòng bắt đầu) `UNION ALL` phần **đệ quy**, lặp tới khi không sinh dòng mới. Cây 5.000 node: một câu thay vì 5.000 câu từ Java.

```mermaid
flowchart TD
  A["Anchor: parent_id IS NULL"] --> R["Join category với vòng trước"]
  R --> Q{"Có dòng mới?"}
  Q -->|có| R
  Q -->|không| E["Trả kết quả"]
```

### Window function
Tính trên nhóm mà **giữ từng dòng**. `OVER` gồm `PARTITION BY`, `ORDER BY` và **frame** (dòng nào được tính cho dòng hiện tại).

- Xếp hạng: `ROW_NUMBER`, `RANK`, `DENSE_RANK`
- Dòng trước, sau: `LAG`, `LEAD`
- Chạy sau `WHERE`: lọc thì bọc thêm một lớp
- Top-N mỗi nhóm có index: `LATERAL ... LIMIT` nhanh hơn

### Khi nào dùng bảng tạm
**Bảng tạm** có dữ liệu thật và index, hợp batch và báo cáo nhiều bước. Đổi lại, nó sống theo connection.

| | CTE | Bảng tạm |
| --- | --- | --- |
| Index kết quả trung gian | Không | Có |
| Dùng lại | Trong một câu | Nhiều câu cùng session |
| Hợp với | Truy vấn trong request | Batch, báo cáo nặng |

### Ghi nhớ
- `NOT IN` gặp NULL trả rỗng; dùng `NOT EXISTS`.
- CTE dùng hai lần bị materialize: điều kiện không đẩy vào trong.
- PostgreSQL trước 12 luôn materialize CTE.
- MySQL dừng CTE đệ quy ở 1.000 vòng.
### Điểm phỏng vấn
- CTE khác subquery? → Kết quả như nhau; CTE dễ đọc, viết được đệ quy.
- `SUM() OVER (ORDER BY day)` ra số lạ? → Frame mặc định RANGE; dùng `ROWS` và thêm `id`.
- CTE chậm hàng trăm lần sau refactor? → Bị materialize; đưa điều kiện vào trong CTE.
### Lỗi thường gặp
- Dữ liệu có vòng lặp: CTE đệ quy chạy mãi trên PostgreSQL.
- Quên `ANALYZE` bảng tạm: planner đoán 1.659 dòng thay vì 50.
- Bảng tạm rò qua connection pool; dùng `ON COMMIT DROP`.
::::

## 1. Vấn đề thật

Báo cáo "đơn lớn nhất của khách, cạnh từng đơn" chạy 0,3 giây cho 2.000 đơn, lên **9,7 giây** cho 200.000 đơn. Viết lại thành một JOIN, cùng kết quả còn 127 ms. Không có lỗi nào, chỉ là cách chia bước sai.

## 2. Vì sao câu SQL nhiều bước chậm hoặc sai mà không báo lỗi

**Ý chính:** bạn viết **kết quả** muốn có, database tự chọn **cách chạy**; cách bạn chia bước quyết định optimizer có nhìn thấy cả câu hay phải chạy từng mảnh mù.

```mermaid
flowchart LR
  subgraph C["Correlated subquery"]
    O1["Mỗi dòng ngoài"] --> S1["Chạy lại subquery"]
  end
  subgraph J["JOIN bảng tổng hợp"]
    A1["Tổng hợp một lần"] --> H1["Ghép với dòng ngoài"]
  end
```

Không riêng PostgreSQL: MySQL, SQL Server, Oracle đều có subquery tương quan, CTE, window function với cùng chuẩn SQL và cùng bẫy.

| Bẫy | Triệu chứng | Gốc rễ |
| --- | --- | --- |
| Subquery chạy lặp | thời gian tăng tuyến tính theo số dòng ngoài | `SubPlan` chạy một lần mỗi dòng |
| CTE bị materialize | refactor cho dễ đọc, câu chậm hàng trăm lần | CTE dùng hai lần hoặc ép `MATERIALIZED`, điều kiện không đẩy vào trong |
| Đệ quy không dừng | câu chạy tới khi timeout | dữ liệu cây có vòng lặp |
| Frame `RANGE` | luỹ kế ra số lạ ở ngày có hai đơn | dòng đồng hạng được coi là "dòng hiện tại" |
| Bảng tạm không thống kê | join sau đó chọn sai thuật toán | autovacuum không `ANALYZE` bảng tạm |

## 3. Mô hình tư duy

**Ý chính:** chọn công cụ theo hình dạng bài toán; viết câu dễ đọc trước, rồi mở plan xem optimizer có chạy đúng như bạn nghĩ.

| Công cụ | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Subquery `IN`/`EXISTS`, scalar | một điều kiện, một giá trị | correlated trong `SELECT` trên nhiều dòng ngoài |
| CTE (`WITH`) | chia câu dài thành bước có tên | muốn "lưu tạm" để tăng tốc (đó là bảng tạm) |
| `WITH RECURSIVE` | cây, đồ thị, sinh dãy ngày | dữ liệu có thể có vòng mà chưa chặn |
| Window function | xếp hạng, luỹ kế, so với dòng trước, giữ từng dòng | chỉ cần một dòng mỗi nhóm (`GROUP BY` đủ) |
| `LATERAL ... LIMIT` | top-N mỗi nhóm, có index đúng thứ tự | xếp hạng toàn bộ dữ liệu |
| Bảng tạm | kết quả trung gian lớn, dùng nhiều lần, batch | trong request OLTP, qua PgBouncer transaction mode |

## 4. Trong PostgreSQL 18

**Ý chính:** mỗi công cụ chỉ vài dòng SQL; phần đáng nhớ là plan và các bẫy, nằm trong các mục gập bên dưới.

```sql
-- Chậm: chạy lại mỗi dòng ngoài
SELECT o.id, (SELECT max(amount) FROM orders o2
              WHERE o2.customer_id = o.customer_id) AS max_amount
FROM orders o WHERE o.id <= 200000;

-- Nhanh: tổng hợp một lần rồi JOIN
SELECT o.id, m.max_amount
FROM orders o
JOIN (SELECT customer_id, max(amount) AS max_amount
      FROM orders GROUP BY customer_id) m USING (customer_id)
WHERE o.id <= 200000;

-- Luỹ kế đúng: ghi ROWS và có cột phân biệt
SELECT day, amount,
       sum(amount) OVER (ORDER BY day, id ROWS UNBOUNDED PRECEDING) AS running
FROM ord;
```

Database khác: MySQL 8.0+ có CTE, `WITH RECURSIVE`, window function và `LATERAL` (8.0.14+); SQL Server có thêm `CROSS APPLY` thay `LATERAL`. Từ Java (JDBC, jOOQ, JPA native query) mọi thứ ở đây là **một round-trip**.

::::deep[Số đo trong bài: dữ liệu và phiên bản]
Số đo chạy lại trên **PostgreSQL 18.7** (Docker, laptop) với bảng `orders` 1 triệu dòng, `customer` 10.001 dòng, index `customer_id` và `(customer_id, amount DESC)`; dữ liệu sinh bằng `random()`. Thời gian chỉ nên đọc như tỉ lệ. Số đo MySQL ghi rõ là **MySQL 8.4**; chưa chạy lại trên MySQL 9.7 LTS (04/2026).

Script sinh dữ liệu, chạy trong `psql` (ví dụ `docker run --rm -e POSTGRES_PASSWORD=pg postgres:18`). Vì dùng `random()`, số tuyệt đối sẽ lệch vài phần trăm nhưng tỉ lệ giữ nguyên:

```sql
-- PostgreSQL 18: tạo dữ liệu lab (khoảng 10 giây)
CREATE TABLE customer (id int PRIMARY KEY, name text);
INSERT INTO customer SELECT g, 'c' || g FROM generate_series(0, 10000) g;

CREATE TABLE orders (
  id          bigint PRIMARY KEY,
  customer_id int NOT NULL,
  status      text NOT NULL,
  amount      numeric(10,2) NOT NULL,
  created_at  timestamptz NOT NULL
);
INSERT INTO orders
SELECT g,
       floor(random() * 10001)::int,
       (array['PAID','NEW','CANCELLED'])[1 + floor(random() * 3)],
       round((random() * 1000)::numeric, 2),
       now() - random() * interval '365 days'
FROM generate_series(1, 1000000) g;
CREATE INDEX ON orders (customer_id);
CREATE INDEX orders_cust_amount ON orders (customer_id, amount DESC);

-- Cây 5.000 node cho phần CTE đệ quy và Bài 2
CREATE TABLE node (id bigint PRIMARY KEY, parent_id bigint);
INSERT INTO node
SELECT g, CASE WHEN g = 1 THEN NULL ELSE g / 4 + 1 END
FROM generate_series(1, 5000) g;
CREATE INDEX ON node (parent_id);

VACUUM ANALYZE;
```

Bản trước của bài đo trên PostgreSQL 16.14 và MySQL 8.4.11 với dữ liệu khác một chút; số liệu đó giữ ở từng mục để so.

PostgreSQL 18 không đổi cú pháp hay ngữ nghĩa của CTE và window function; `EXPLAIN` có thêm dung lượng bộ nhớ và đĩa ở node CTE, Material và WindowAgg, và window aggregate chạy nhanh hơn.
::::

::::deep[Subquery: bốn dạng và dạng nào chạy lặp]
Scalar, `IN`/`EXISTS`, derived table thường được tính một lần hoặc thành join; correlated scalar trong `SELECT` thì chạy lại từng dòng.

PostgreSQL 18.7, chỉ có index `customer_id`, lấy `max(amount)` của khách cho mỗi đơn:

| Số dòng ngoài | Correlated subquery | JOIN với bảng tổng hợp theo khách |
| --- | --- | --- |
| 2.000 | 307 ms (`SubPlan`, loops=2000) | 98 ms |
| 200.000 | **9.684 ms** (loops=200000) | **127 ms** |

Trên PostgreSQL 16, cùng phép đo ra 194/104 ms và 13.812/110 ms. Correlated tăng tuyến tính theo số dòng ngoài; JOIN gần như cố định vì tổng hợp một lần. Ít dòng ngoài và index tốt thì correlated vẫn ổn: thêm index `(customer_id, amount DESC)` để `max()` chỉ đọc một entry, câu 200.000 dòng còn 554 ms.

| Dạng | Ví dụ | Optimizer làm gì |
| --- | --- | --- |
| Scalar (trả một giá trị) | `WHERE amount > (SELECT avg(amount) FROM orders)` | tính một lần |
| `IN` / `EXISTS` | `WHERE EXISTS (SELECT 1 FROM payment p WHERE p.order_id = o.id)` | thành semi-join hoặc anti-join (join chỉ kiểm tra có/không) |
| Derived table (trong `FROM`) | `FROM (SELECT customer_id, sum(amount) ...) t` | thường gộp vào câu ngoài |
| Correlated scalar trong `SELECT` | `(SELECT max(amount) FROM orders o2 WHERE o2.customer_id = o.customer_id)` | PostgreSQL: `SubPlan` chạy **mỗi dòng ngoài một lần** |

:::til[NOT IN gặp NULL trả về rỗng, NOT EXISTS thì không]{level=mid}
`WHERE x NOT IN (SELECT y FROM t)` mà `t.y` có một NULL thì không dòng nào thoả, vì `x <> NULL` là "không biết". Dùng `NOT EXISTS` hoặc `LEFT JOIN ... WHERE t.y IS NULL` ([database cơ bản](/posts/database)).
:::
::::

::::deep[CTE: đặt tên cho một bước, không phải bảng tạm]
CTE để đọc câu dài theo bước; có materialize (chạy riêng ra bảng trung gian) hay không là việc của optimizer.

```sql
WITH paid AS (
  SELECT customer_id, sum(amount) AS total
  FROM orders WHERE status = 'PAID'
  GROUP BY customer_id
)
SELECT c.name, p.total
FROM customer c JOIN paid p ON p.customer_id = c.id
WHERE p.total > 1000;
```

**PostgreSQL 12+** nhúng CTE khi nó không đệ quy, không có tác dụng phụ (`INSERT/UPDATE/DELETE`, hàm `VOLATILE`) và chỉ dùng **một lần**; ngược lại thì materialize. Ép bằng `AS MATERIALIZED` hoặc `AS NOT MATERIALIZED`.

| Câu `WITH x AS (SELECT * FROM orders) SELECT * FROM x WHERE id = 5` | Plan | PostgreSQL 18.7 | PostgreSQL 16 |
| --- | --- | --- | --- |
| Mặc định (nhúng) | Index Scan theo PK | **0,02 ms** | 0,17 ms |
| `AS MATERIALIZED` | Seq Scan 1 triệu dòng, rồi CTE Scan lọc | **94 ms** | 85 ms |

:::pitfall[Dùng một CTE hai lần làm nó bị materialize cả bảng]{level=senior}
`WITH x AS (SELECT customer_id, sum(amount) ... GROUP BY customer_id) SELECT ... FROM x a JOIN x b ... WHERE a.customer_id = 7`: `x` dùng hai lần nên PostgreSQL tổng hợp cả 1 triệu dòng rồi mới lọc khách 7. Đưa điều kiện vào trong CTE, hoặc ghi `NOT MATERIALIZED` và xem lại plan.
:::

- Materialize nghĩa là chạy hết CTE ra bộ nhớ hoặc đĩa rồi mới đọc; khi nhúng, CTE được xử lý như một subquery.
- **MySQL 8** cũng có hai lựa chọn: gộp CTE vào câu ngoài, hoặc materialize thành bảng tạm nội bộ. Khi materialize, nó có thể tự tạo index tạm để join (`Index lookup on b using <auto_key0>` trong `EXPLAIN FORMAT=TREE`).
- PostgreSQL trước 12 luôn materialize CTE: CTE là "optimization fence" (hàng rào tối ưu), điều kiện bên ngoài không bao giờ được đẩy vào trong. Lời khuyên cũ "CTE chậm, dùng subquery" hay "CTE để ép thứ tự thực thi" xuất phát từ đây. Bản mới muốn hàng rào thì phải ghi `MATERIALIZED`.
::::

::::deep[CTE đệ quy: duyệt cây trong một câu]
Phần neo (anchor, dòng bắt đầu) `UNION ALL` phần đệ quy (join với kết quả vòng trước), lặp tới khi một vòng không sinh dòng mới.

```sql
WITH RECURSIVE tree AS (
  SELECT id, parent_id, name, 1 AS depth, name::text AS path

  FROM category WHERE parent_id IS NULL                      -- anchor
  UNION ALL
  SELECT c.id, c.parent_id, c.name, t.depth + 1, t.path || ' > ' || c.name
  FROM category c JOIN tree t ON c.parent_id = t.id          -- recursive term
)
SELECT id, depth, path FROM tree ORDER BY path;
--  1 | 1 | Sách
--  2 | 2 | Sách > CNTT
--  4 | 3 | Sách > CNTT > Database
--  3 | 3 | Sách > CNTT > Java
--  6 | 4 | Sách > CNTT > Java > Spring
```

Dùng cho cây danh mục, sơ đồ tổ chức, bình luận lồng nhau, BOM (định mức vật tư), sinh dãy ngày, với **một round-trip** (số đo ở Bài 2).

:::pitfall[Dữ liệu có vòng lặp làm CTE đệ quy chạy không dừng]{level=senior}
Một `parent_id` sai (gốc trỏ về node con) là đệ quy sinh dòng mãi; PostgreSQL không giới hạn mặc định, câu của mình chạy tới khi `statement_timeout = 2s` cắt.

| Cách chặn | Cú pháp |
| --- | --- |
| Mảng path, loại node đã đi qua | `WHERE n.id <> ALL (s.path)` |
| PostgreSQL 14+ | `CYCLE id SET is_cycle USING visited` (dòng quay lại có `is_cycle = true`, không đi tiếp) |
| Giới hạn độ sâu | `WHERE s.depth < 100` |

MySQL dừng ở `cte_max_recursion_depth` (mặc định 1.000): `ERROR 3636 Recursive query aborted after 1001 iterations`.
:::

- Giới hạn 1.000 của MySQL giúp câu không treo, nhưng cây thật sâu hơn 1.000 tầng cũng lỗi.
- `UNION` (khử trùng) cũng dừng được vòng lặp, nhưng chỉ khi dòng lặp lại **giống hệt** dòng cũ. Thêm cột `depth` hay `path` là mỗi dòng mới khác nhau, `UNION` không còn tác dụng. Câu đếm cây con chỉ có cột `id` dùng `UNION` thì dừng đúng ở 6 dòng.
- Đọc cây rất nhiều mà ít sửa thì có các cách lưu khác:
  - **Materialized path**: lưu chuỗi `1/2/3/`, tìm cây con bằng `LIKE '1/2/%'` có index.
  - Kiểu `ltree` của PostgreSQL: như materialized path nhưng có toán tử và index GiST.
  - **Closure table**: bảng `(ancestor, descendant, depth)` lưu mọi cặp tổ tiên–con cháu, đọc rất nhanh nhưng ghi nhiều.
- Adjacency list (`parent_id`) cộng `WITH RECURSIVE` là lựa chọn mặc định hợp lý: ghi đơn giản, đọc đủ nhanh với cây vài chục nghìn node có index trên `parent_id`.
::::

::::deep[Window function: frame, hàm hay dùng và top-N mỗi nhóm]
`GROUP BY` gộp dòng; window function (`... OVER (...)`) tính trên "cửa sổ" dòng liên quan mà vẫn trả từng dòng. Window chạy **sau** `WHERE`, `GROUP BY`, `HAVING`, **trước** `ORDER BY`, `LIMIT`: không viết được `WHERE row_number() OVER (...) <= 3`, phải bọc lớp ngoài rồi lọc.

| Phần của `OVER` | Làm gì |
| --- | --- |
| `PARTITION BY` | chia nhóm, như `GROUP BY` nhưng không gộp |
| `ORDER BY` | thứ tự trong nhóm; cần cho xếp hạng, luỹ kế, `LAG`/`LEAD` |
| Frame (khung) | dòng nào được tính cho dòng hiện tại, ví dụ `ROWS BETWEEN 6 PRECEDING AND CURRENT ROW` cho trung bình 7 ngày |

:::pitfall[ORDER BY trong OVER có frame mặc định RANGE: dòng đồng hạng bị cộng chung]{level=mid}
Không ghi frame thì frame là `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`: dòng **cùng giá trị** sắp xếp đều là "dòng hiện tại". Hai đơn cùng ngày 02/11 (20 và 30):

| id | day | amount | `sum() OVER (ORDER BY day)` | với `ORDER BY day, id ROWS ...` | `last_value() OVER (ORDER BY day)` |
| --- | --- | --- | --- | --- | --- |
| 1 | 01/11 | 10 | 10 | 10 | 10 |
| 2 | 02/11 | 20 | **60** | 30 | 30 |
| 3 | 02/11 | 30 | 60 | 60 | 30 |
| 4 | 03/11 | 5 | 65 | 65 | 5 |

Luỹ kế từng dòng: ghi `ROWS` và thêm `id` vào `ORDER BY`. Giá trị cuối nhóm: `ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING`.
:::

- Xếp hạng `ROW_NUMBER`, `RANK`, `DENSE_RANK` (so sánh ở [bài tập JOIN, GROUP BY](/posts/bai-tap-sql-join-group-by)); dòng trước/sau `LAG`, `LEAD`; luỹ kế `SUM(...) OVER (ORDER BY ...)`; `FIRST_VALUE`, `LAST_VALUE`.
- `last_value` với frame mặc định chỉ nhìn tới dòng hiện tại, nên trả về chính nó (cột cuối bảng trên).
- Luỹ kế cần cột phân biệt (`id`) trong `ORDER BY` để các dòng đồng hạng có thứ tự xác định.

**Top-N mỗi nhóm** ("3 đơn lớn nhất của mỗi khách"), 1 triệu đơn, 10.001 khách, index `(customer_id, amount DESC)`:

| Cách | PostgreSQL 18.7 | PostgreSQL 16 |
| --- | --- | --- |
| `row_number() OVER (PARTITION BY customer_id ORDER BY amount DESC)` rồi lọc `rn <= 3` | 366 ms (đọc hết 1 triệu dòng) | 404 ms |
| `customer CROSS JOIN LATERAL (SELECT ... WHERE customer_id = c.id ORDER BY amount DESC LIMIT 3)` | **29 ms** (mỗi khách đọc 3 dòng index) | 122 ms |

`LATERAL` (MySQL 8.0.14+ cũng có) thắng khi có bảng nhóm riêng và index đúng thứ tự. Khi xếp hạng trên toàn bộ dữ liệu, hoặc nhóm rất ít, window function đơn giản hơn.
::::

::::deep[Báo cáo doanh thu và xoá dòng trùng bằng window function]
Bảng `ord(id, customer_id, day, amount)` và `app_user(id, email)`: (a) doanh thu từng ngày, luỹ kế, chênh lệch so với hôm trước; (b) 2 đơn lớn nhất mỗi khách, đồng tiền lấy `id` nhỏ hơn; (c) xoá email trùng, giữ `id` nhỏ nhất. Dữ liệu có hai đơn cùng ngày cùng tiền để bắt lỗi frame.

```sql
-- dữ liệu: (1,1,'11-01',100) (2,2,'11-01',40) (3,1,'11-02',70) (4,1,'11-02',70) (5,2,'11-03',90) (6,1,'11-03',10)

-- (a) tổng hợp theo ngày trước, rồi mới chạy window trên kết quả đã gộp
WITH daily AS (SELECT day, sum(amount) AS revenue FROM ord GROUP BY day)
SELECT day, revenue,
       sum(revenue) OVER (ORDER BY day ROWS UNBOUNDED PRECEDING) AS running,
       revenue - lag(revenue) OVER (ORDER BY day)               AS vs_prev_day
FROM daily ORDER BY day;
--  2026-11-01 | 140 | 140 |
--  2026-11-02 | 140 | 280 |   0
--  2026-11-03 | 100 | 380 | -40

-- (b) ROW_NUMBER + cột phụ id để kết quả xác định khi đồng tiền
SELECT customer_id, id, amount FROM (
  SELECT customer_id, id, amount,
         row_number() OVER (PARTITION BY customer_id ORDER BY amount DESC, id) AS rn
  FROM ord
) t WHERE rn <= 2 ORDER BY customer_id, rn;
--  1 | 1 | 100
--  1 | 3 |  70      (đơn 4 cũng 70 nhưng id lớn hơn)
--  2 | 5 |  90
--  2 | 2 |  40

-- (c) xoá trùng (chạy được trên PostgreSQL và MySQL 8)
DELETE FROM app_user WHERE id IN (
  SELECT id FROM (SELECT id, row_number() OVER (PARTITION BY email ORDER BY id) AS rn FROM app_user) t
  WHERE rn > 1);
-- DELETE 2; còn lại id 1, 2, 4
```

- (a) gộp theo ngày trước nên mỗi ngày đúng một dòng, frame không còn bẫy đồng hạng. `ROWS UNBOUNDED PRECEDING` vẫn nên ghi rõ để người sau sửa câu không vô tình làm sai.
- (b) dùng `ROW_NUMBER` vì đề nói "đúng 2 đơn". Muốn "giữ cả đơn đồng hạng" thì dùng `RANK`/`DENSE_RANK`, và nói rõ cách hiểu với người đặt đề.
- `lag()` dòng đầu trả `NULL`. Báo cáo cần số 0 thì dùng `lag(revenue, 1, 0)` hoặc `COALESCE`.
- Câu xoá trùng chạy được trên cả PostgreSQL 16 và MySQL 8.4 (mình thử: xoá 2 trong 5 dòng).
- `WITH r AS (...) DELETE FROM r WHERE rn > 1` chỉ chạy trên SQL Server. PostgreSQL và MySQL không cho xoá qua CTE.
- MySQL cấm subquery đọc chính bảng đang xoá: `DELETE ... WHERE id IN (SELECT id FROM app_user WHERE ...)` báo `ERROR 1093`. Bọc thêm một derived table như trên thì MySQL materialize nó trước nên chạy được.
- Xoá xong nhớ thêm `UNIQUE (email)`, không thì tuần sau lại trùng.
::::

::::deep[Bảng tạm: khi nào nên tách bước ra]
Bảng tạm (`CREATE TEMP TABLE`) có dữ liệu, index và thống kê thật, nhưng sống theo session (connection). Dùng khi kết quả trung gian **lớn**, **dùng nhiều lần** và optimizer đoán sai số dòng: job báo cáo, đối soát, ETL. Không dùng trong request OLTP: mỗi lần tạo là ghi vào catalog (`pg_class`, `pg_attribute`).

:::tradeoff[Subquery, CTE hay bảng tạm]{level=mid}
| | Subquery / CTE | Bảng tạm |
| --- | --- | --- |
| Optimizer | thấy cả câu, đẩy điều kiện vào trong | thấy dữ liệu thật sau `ANALYZE` |
| Index trên kết quả trung gian | không (MySQL có thể tự tạo `auto_key`) | tạo được |
| Dùng lại | trong một câu | nhiều câu trong cùng session |
| Hợp với | truy vấn trong request | batch, báo cáo nặng |
:::

:::pitfall[Bảng tạm PostgreSQL không có thống kê cho tới khi bạn ANALYZE]{level=senior}
`tmp_big` từ 500.000 đơn, lọc `customer_id = 7` (khoảng 50 dòng thật): trước `ANALYZE` planner ước lượng **1.659** dòng, sau đó **50** (PostgreSQL 18.7; bản 16 đoán 2.320). Luôn `ANALYZE tmp_x` sau khi đổ dữ liệu.
:::

:::pitfall[Bảng tạm sống theo connection, và connection pool giữ connection rất lâu]{level=mid}
Với HikariCP, "session" là connection vật lý, sống tới 30 phút. Bảng tạm của request A còn nguyên khi request B mượn lại connection: đọc nhầm dữ liệu hoặc lỗi "already exists". Dùng `ON COMMIT DROP` trong transaction, hoặc `DROP` trong `finally`.
:::

- Autovacuum không đụng được bảng tạm vì nó thuộc riêng session tạo ra. Trước `ANALYZE`, `reltuples = -1` nên planner đoán theo số page. Ước lượng sai thì join phía sau chọn sai thuật toán.
- Đọc code: CTE rõ nhất, subquery lồng sâu khó đọc; bảng tạm là nhiều câu, phải theo dõi thứ tự.
- Chi phí: subquery/CTE không ghi gì thêm; bảng tạm ghi dữ liệu và ghi catalog.
- Tạo hàng nghìn lần mỗi phút làm system catalog phình to.
- PgBouncer ở transaction mode không dùng được bảng tạm sống qua nhiều transaction (xem [connection pool HikariCP](/posts/connection-pool-hikaricp)).
- MySQL không cho dùng một bảng `TEMPORARY` hai lần trong cùng câu: `ERROR 1137 Can't reopen table`.
::::

## 5. Làm việc với AI

**Ý chính:** AI viết câu SQL nhiều bước rất trôi chảy, thường đúng trên dữ liệu mẫu nhỏ; phần bạn kiểm là dữ liệu đồng hạng, NULL, vòng lặp và plan trên dữ liệu thật.

**Giao cho AI:** viết bản nháp báo cáo từ mô tả nghiệp vụ, sinh dữ liệu thử có đồng hạng và NULL, chuyển correlated subquery thành JOIN, giải thích một plan dài.

**Tự kiểm trong code AI viết:**

- [ ] `OVER (ORDER BY ...)` dùng cho luỹ kế có `ROWS` và cột phân biệt (`id`).
- [ ] `WITH RECURSIVE` có điều kiện chặn: path, `CYCLE` hoặc độ sâu.
- [ ] Không có `NOT IN (subquery)` trên cột có thể NULL.
- [ ] Không còn correlated subquery trong `SELECT` chạy trên nhiều dòng ngoài (tìm `SubPlan` trong plan).
- [ ] CTE dùng hai lần hoặc có `MATERIALIZED` đã được xem plan.
- [ ] Bảng tạm có `ANALYZE` sau khi đổ dữ liệu và `ON COMMIT DROP` hoặc `DROP` trong `finally`.
- [ ] Có một test với dữ liệu đồng hạng cho mọi câu xếp hạng hay luỹ kế.

**Prompt mẫu:**

```text
Câu báo cáo dưới đây chạy trên PostgreSQL 18, bảng orders 1 triệu dòng.
1. Liệt kê mọi window function, nêu frame thực tế của từng cái (kể cả mặc định).
2. Chỉ ra correlated subquery, CTE bị materialize, NOT IN trên cột nullable.
3. Viết 6 dòng dữ liệu thử có hai đơn cùng ngày cùng tiền và một giá trị NULL; ghi kết quả mong đợi.
4. Chạy EXPLAIN ANALYZE và báo node nào có loops lớn nhất.
Chưa viết lại câu cho tới khi tôi đồng ý với danh sách trên.
```

## 6. Bài tập thời AI

**Ý chính:** luyện bắt lỗi im lặng và chọn cách chia bước, không luyện gõ cú pháp `OVER`.

### Bài 1: Duyệt câu luỹ kế AI viết

AI viết câu doanh thu luỹ kế theo từng đơn, kèm mô tả "đã test, ra đúng tổng": `SELECT id, day, amount, sum(amount) OVER (ORDER BY day) AS running FROM ord ORDER BY day`. Dữ liệu thật có nhiều đơn cùng ngày. Tìm lỗi, nêu dữ liệu thử chứng minh, rồi sửa.

::::deep[Lời giải Bài 1]
Lỗi: không ghi frame nên frame là `RANGE ... CURRENT ROW`. Các đơn cùng `day` đều là "dòng hiện tại", nên mọi đơn trong ngày cùng nhận tổng cả ngày (bảng ở mục window function: đơn 2 ra 60 thay vì 30). Tổng cuối ngày vẫn đúng, nên test "ra đúng tổng" vẫn xanh.

Dữ liệu thử: hai đơn cùng ngày 02/11 (20 và 30), mong đợi luỹ kế 30 rồi 60.

Sửa: `sum(amount) OVER (ORDER BY day, id ROWS UNBOUNDED PRECEDING)`. Có `id` thì thứ tự xác định, có `ROWS` thì mỗi dòng là một bước.
::::

### Bài 2: Chọn giữa duyệt cây bằng Java và bằng WITH RECURSIVE

Bảng `node(id, parent_id)` có 5.000 node. AI đưa hai phương án lấy mọi node dưới gốc: (a) Java BFS, mỗi node một câu `SELECT id FROM node WHERE parent_id = ?`; (b) một câu `WITH RECURSIVE`. Chọn một, nêu số câu và round-trip mỗi cách, và nói cả hai chặn vòng lặp thế nào.

::::deep[Lời giải Bài 2: JDK 21, pgjdbc 42.7.7, PostgreSQL 16]
Chọn (b): một round-trip thay vì 5.000. Giữ (a) chỉ khi mỗi bước cần logic Java (gọi service khác, quyền theo từng node).

```java
/** Mỗi node một câu: cách duyệt cây kiểu "N+1". */
static List<Long> loopInJava(Connection c, long root, int[] queries) throws SQLException {
    List<Long> out = new ArrayList<>();
    Deque<Long> todo = new ArrayDeque<>(List.of(root));
    Set<Long> seen = new HashSet<>();
    try (PreparedStatement ps = c.prepareStatement("SELECT id FROM node WHERE parent_id = ?")) {
        while (!todo.isEmpty()) {
            long id = todo.poll();
            if (!seen.add(id)) continue;                   // chặn vòng lặp
            out.add(id);
            ps.setLong(1, id);
            queries[0]++;
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) todo.add(rs.getLong(1));
            }
        }
    }
    return out;
}

/** Một round-trip; mảng path chặn vòng lặp, giới hạn độ sâu chặn dữ liệu hỏng. */
static List<Long> recursiveCte(Connection c, long root) throws SQLException {
    String sql = """
        WITH RECURSIVE sub AS (
          SELECT id, 1 AS depth, ARRAY[id] AS path FROM node WHERE id = ?
          UNION ALL
          SELECT n.id, s.depth + 1, s.path || n.id
          FROM node n JOIN sub s ON n.parent_id = s.id
          WHERE n.id <> ALL (s.path) AND s.depth < 100
        )
        SELECT id FROM sub
        """;
    List<Long> out = new ArrayList<>();
    try (PreparedStatement ps = c.prepareStatement(sql)) {
        ps.setLong(1, root);
        try (ResultSet rs = ps.executeQuery()) {
            while (rs.next()) out.add(rs.getLong(1));
        }
    }
    return out;
}
```

Dữ liệu: `INSERT INTO node SELECT g, ... g / 4 ... FROM generate_series(1, 5000) g`, index trên `parent_id`, chạy ba vòng để JIT và cache ấm rồi lấy vòng cuối:

```text
Java loop : 5000 nodes, 5000 queries, 778 ms
WITH RECURSIVE: 5000 nodes, 1 query, 8 ms
same result: true
with cycle, guarded CTE returns: 5000 nodes
```

Database và Java chạy cùng máy, nên 778 ms gần như chỉ là chi phí gửi và nhận từng câu. Qua mạng thật (0,5 đến 1 ms mỗi round-trip) cách (a) mất vài giây. Sau `UPDATE node SET parent_id = 5000 WHERE id = 1` (gốc thành con của một lá), cả hai cách vẫn dừng nhờ `seen` và `path`. Bỏ điều kiện `<> ALL (s.path)` thì câu CTE chạy tới khi bị timeout.

Chạy lại riêng câu SQL trên PostgreSQL 18.7 (psql, không qua JDBC): 3,5–4,4 ms cho 5.000 node, kể cả khi có vòng lặp; bản dùng `CYCLE id SET is_cycle USING visited` 6 ms.
::::

### Bài 3: Đọc một sự cố sau một PR "chỉ refactor"

PR "tách câu báo cáo thành CTE cho dễ đọc" được merge. Câu tra một khách chạy từ 0,2 ms lên 90 ms; plan mới có `CTE Scan on x` phía trên `Seq Scan on orders (rows=1000000)`. Câu dùng CTE `x` hai lần. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 3]
- **Chẩn đoán:** CTE dùng hai lần nên PostgreSQL materialize nó: chạy hết 1 triệu dòng ra bảng trung gian rồi mới lọc khách. Điều kiện `customer_id = ?` bên ngoài không được đẩy vào trong.
- **15 phút tới:** revert PR hoặc thêm `AS NOT MATERIALIZED` vào CTE, chạy `EXPLAIN ANALYZE` xác nhận plan quay về Index Scan.
- **Sửa gốc:** đưa điều kiện lọc vào trong CTE, hoặc tách hai lần dùng thành hai CTE nhỏ có điều kiện riêng. Thêm vào checklist review: mọi CTE dùng hai lần phải kèm plan.
::::

## Ghi nhớ

- [ ] Correlated subquery chậm theo số dòng ngoài; viết lại bằng JOIN bảng đã tổng hợp.
- [ ] CTE dùng hai lần bị materialize; ép bằng `MATERIALIZED`/`NOT MATERIALIZED`.
- [ ] `WITH RECURSIVE` luôn có độ sâu, path hoặc `CYCLE`; MySQL dừng ở 1.000 vòng.
- [ ] Luỹ kế ghi `ROWS` và cột phân biệt; coi chừng `RANGE` mặc định và `last_value`.
- [ ] Top-N mỗi nhóm có index đúng thứ tự: `LATERAL` thắng `ROW_NUMBER`.
- [ ] Bảng tạm: `ANALYZE` sau khi đổ dữ liệu, `ON COMMIT DROP` khi đi qua connection pool.
- [ ] Duyệt câu SQL AI viết bằng dữ liệu đồng hạng, NULL và plan thật (mục 5).

## Tham khảo

- [PostgreSQL 18: WITH queries (CTE)](https://www.postgresql.org/docs/18/queries-with.html)
- [PostgreSQL 18: Window functions](https://www.postgresql.org/docs/18/tutorial-window.html)
- [PostgreSQL 18 release notes](https://www.postgresql.org/docs/18/release-18.html)
- [MySQL 8.4: WITH (Common Table Expressions)](https://dev.mysql.com/doc/refman/8.4/en/with.html)

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| common table expression | /ˈkɑː.mən ˈteɪ.bəl ɪkˈspreʃ.ən/ | CTE, bước có tên trong câu `WITH` | "I use common table expressions to break a long report into named steps." |
| correlated subquery | /ˈkɔːr.ə.leɪ.t̬ɪd ˈsʌbˌkwɪr.i/ | subquery tham chiếu dòng của câu ngoài | "The correlated subquery ran once per outer row, so it scaled linearly." |
| materialize | /məˈtɪr.i.ə.laɪz/ | tính ra kết quả trung gian thật | "Because the CTE was referenced twice, Postgres materialized it." |
| inline | /ˈɪn.laɪn/ | nhúng vào câu chính | "Since version 12, a CTE used once is inlined into the outer query." |
| anchor member | /ˈæŋ.kɚ ˈmem.bɚ/ | phần neo của CTE đệ quy | "The anchor member selects the root; the recursive member walks down." |
| cycle detection | /ˈsaɪ.kəl dɪˈtek.ʃən/ | phát hiện vòng lặp | "Without cycle detection, one bad parent_id makes the query run forever." |
| window frame | /ˈwɪn.doʊ freɪm/ | khung dòng được tính cho dòng hiện tại | "The default window frame is RANGE, so ties were summed together." |
| running total | /ˈrʌn.ɪŋ ˈtoʊ.t̬əl/ | tổng luỹ kế | "A running total needs ROWS and a unique tiebreaker in ORDER BY." |
| top-N per group | /tɑːp en pɚ ɡruːp/ | N dòng đầu mỗi nhóm | "For top-N per group, LATERAL with LIMIT beat ROW_NUMBER by more than ten to one." |
| temporary table | /ˈtem.pə.rer.i ˈteɪ.bəl/ | bảng tạm theo session | "Temporary tables aren't analyzed by autovacuum, so I run ANALYZE myself." |
