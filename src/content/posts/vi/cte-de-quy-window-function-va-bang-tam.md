---
title: "Subquery, CTE, CTE đệ quy, window function và bảng tạm"
description: "Khi nào subquery chạy lặp từng dòng, CTE được nhúng hay materialize, duyệt cây bằng WITH RECURSIVE và chặn vòng lặp, window function với frame mặc định gây sai, top-N mỗi nhóm, xoá trùng, khi nào cần bảng tạm; số đo trên PostgreSQL 18 với 1 triệu dòng và cách duyệt câu SQL do AI viết."
date: 2026-11-19
area: database
level: mid
access: pro
kind: concept
series: backend-fundamentals
tags: [cte, recursive-cte, window-function, subquery, temporary-table]
---

:::summary
```mermaid
flowchart TD
  N{"Cần gì?"} -->|"một giá trị, một điều kiện"| SQ["Subquery: IN, EXISTS"]
  N -->|"chia câu dài thành bước có tên"| CTE["CTE: WITH"]
  N -->|"cây, đồ thị"| R["WITH RECURSIVE + chặn vòng lặp"]
  N -->|"tính theo nhóm, giữ từng dòng"| W["Window: OVER (...)"]
  N -->|"kết quả trung gian lớn, dùng nhiều lần"| T["Bảng tạm + ANALYZE"]
```

- Correlated subquery chạy lại mỗi dòng ngoài: 200.000 dòng mất 9,7 giây, viết lại bằng JOIN còn 127 ms.
- CTE (`WITH`) đặt tên cho một bước, **không** phải bảng tạm; dùng hai lần thì bị materialize, có thể chậm hàng trăm lần.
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

## 1. Vấn đề

Báo cáo "đơn lớn nhất của khách, cạnh từng đơn" chạy 0,3 giây cho 2.000 đơn, lên **9,7 giây** cho 200.000 đơn. Viết lại thành một JOIN, cùng kết quả còn 127 ms. Không lỗi nào, chỉ chia bước sai.

## 2. Ý chính

Bạn viết **kết quả** muốn có, database tự chọn **cách chạy**. Cách chia bước quyết định optimizer nhìn thấy cả câu hay phải chạy từng mảnh mù. Viết câu dễ đọc trước, rồi mở `EXPLAIN ANALYZE` xem plan có chạy như bạn nghĩ.

| Bẫy | Triệu chứng | Gốc rễ |
| --- | --- | --- |
| Subquery chạy lặp | thời gian tăng theo số dòng ngoài | `SubPlan` chạy một lần mỗi dòng |
| CTE bị materialize | refactor cho dễ đọc, câu chậm hàng trăm lần | CTE dùng hai lần, điều kiện không đẩy vào trong |
| Đệ quy không dừng | chạy tới khi timeout | dữ liệu cây có vòng lặp |
| Frame `RANGE` | luỹ kế ra số lạ ở ngày có hai đơn | dòng đồng hạng được coi là "dòng hiện tại" |

| Công cụ | Dùng khi | Không dùng khi |
| --- | --- | --- |
| CTE (`WITH`) | chia câu dài thành bước có tên | muốn "lưu tạm" để tăng tốc |
| `WITH RECURSIVE` | cây, đồ thị, sinh dãy ngày | dữ liệu có thể có vòng mà chưa chặn |
| Window function | xếp hạng, luỹ kế, so với dòng trước | chỉ cần một dòng mỗi nhóm (`GROUP BY` đủ) |
| `LATERAL ... LIMIT` | top-N mỗi nhóm, có index đúng thứ tự | xếp hạng toàn bộ dữ liệu |
| Bảng tạm | kết quả trung gian lớn, dùng nhiều lần, batch | trong request OLTP, qua PgBouncer transaction mode |

## 3. Trong SQL

```sql
-- Nhanh: tổng hợp một lần rồi JOIN, thay cho subquery trong SELECT
SELECT o.id, m.max_amount
FROM orders o
JOIN (SELECT customer_id, max(amount) AS max_amount
      FROM orders GROUP BY customer_id) m USING (customer_id);

-- Cây: một câu, chặn vòng lặp bằng CYCLE (PostgreSQL 14+)
WITH RECURSIVE sub AS (
  SELECT id, parent_id FROM node WHERE id = 1
  UNION ALL
  SELECT n.id, n.parent_id FROM node n JOIN sub s ON n.parent_id = s.id
) CYCLE id SET is_cycle USING path
SELECT id FROM sub WHERE NOT is_cycle;

-- Luỹ kế đúng: ghi ROWS và có cột phân biệt
SELECT day, amount,
       sum(amount) OVER (ORDER BY day, id ROWS UNBOUNDED PRECEDING) AS running
FROM ord;
```

Database khác: MySQL 8.0+ có CTE, `WITH RECURSIVE` (dừng ở 1.000 vòng mặc định), window function và `LATERAL`; SQL Server dùng `CROSS APPLY` thay `LATERAL`.

::::deep[Top-N mỗi nhóm, xoá trùng và bảng tạm]
- **Top-N mỗi nhóm**: `row_number() OVER (PARTITION BY customer_id ORDER BY amount DESC, id)` rồi lọc `rn <= 3`; hoặc `LATERAL (... ORDER BY amount DESC LIMIT 3)` khi có index `(customer_id, amount DESC)`.
- **Xoá trùng**: đánh `row_number()` theo khoá trùng, xoá các dòng `rn > 1`; luôn có cột phân biệt trong `ORDER BY` để kết quả xác định.
- `last_value` với frame mặc định trả chính dòng hiện tại; cần `ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING`.
- **Bảng tạm**: autovacuum không `ANALYZE` bảng tạm, tự chạy `ANALYZE` sau khi đổ dữ liệu. Dùng `ON COMMIT DROP`; qua PgBouncer transaction mode, bảng tạm có thể rơi sang connection khác.
- Ép kế hoạch CTE: `AS MATERIALIZED` hoặc `AS NOT MATERIALIZED` (PostgreSQL 12+).
::::

## 4. Làm việc với AI

**Giao cho AI:** bản nháp báo cáo từ mô tả nghiệp vụ, dữ liệu thử có đồng hạng và NULL, chuyển correlated subquery thành JOIN, giải thích một plan dài.

**Tự kiểm trong code AI viết:**

- [ ] `OVER (ORDER BY ...)` cho luỹ kế có `ROWS` và cột phân biệt (`id`).
- [ ] `WITH RECURSIVE` có điều kiện chặn: path, `CYCLE` hoặc độ sâu.
- [ ] Không còn correlated subquery trong `SELECT` chạy trên nhiều dòng ngoài (tìm `SubPlan` trong plan).
- [ ] CTE dùng hai lần hoặc có `MATERIALIZED` đã được xem plan.
- [ ] Có một test với dữ liệu đồng hạng cho mọi câu xếp hạng hay luỹ kế.

## 5. Bài tập

### Bài 1: Duyệt câu luỹ kế

AI viết `SELECT id, day, amount, sum(amount) OVER (ORDER BY day) AS running FROM ord ORDER BY day`, mô tả "đã test, ra đúng tổng". Dữ liệu thật có nhiều đơn cùng ngày. Tìm lỗi, nêu dữ liệu thử chứng minh, sửa.

::::deep[Lời giải Bài 1]
Không ghi frame nên frame là `RANGE ... CURRENT ROW`. Các đơn cùng `day` đều là "dòng hiện tại", nên mọi đơn trong ngày cùng nhận tổng cả ngày. Tổng cuối ngày vẫn đúng, nên test "ra đúng tổng" vẫn xanh.

Dữ liệu thử: ngày 01/11 một đơn 10, ngày 02/11 hai đơn 20 và 30. Mong đợi luỹ kế 10, 30, 60; thực tế 10, 60, 60.

Sửa: `sum(amount) OVER (ORDER BY day, id ROWS UNBOUNDED PRECEDING)`.
::::

### Bài 2: Đọc sự cố sau PR "chỉ refactor"

PR "tách câu báo cáo thành CTE cho dễ đọc" được merge. Câu tra một khách chạy từ 0,2 ms lên 90 ms; plan mới có `CTE Scan on x` phía trên `Seq Scan on orders (rows=1000000)`. Câu dùng CTE `x` hai lần. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- **Chẩn đoán:** CTE dùng hai lần nên PostgreSQL materialize nó: chạy hết 1 triệu dòng ra bảng trung gian rồi mới lọc khách. Điều kiện `customer_id = ?` bên ngoài không được đẩy vào trong.
- **15 phút:** revert PR hoặc thêm `AS NOT MATERIALIZED`, chạy `EXPLAIN ANALYZE` xác nhận plan về Index Scan.
- **Sửa gốc:** đưa điều kiện lọc vào trong CTE. Thêm vào checklist review: CTE dùng hai lần phải kèm plan.
::::

## Tóm tắt

- Correlated subquery chậm theo số dòng ngoài; viết lại bằng JOIN bảng đã tổng hợp.
- CTE dùng hai lần bị materialize; kiểm bằng plan.
- `WITH RECURSIVE` luôn có độ sâu, path hoặc `CYCLE`.
- Luỹ kế ghi `ROWS` và cột phân biệt; coi chừng `RANGE` mặc định.
- Bảng tạm cần `ANALYZE` và dọn dẹp chắc chắn.

Đọc thêm: [Bài tập SQL: JOIN và GROUP BY](/posts/bai-tap-sql-join-group-by).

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
