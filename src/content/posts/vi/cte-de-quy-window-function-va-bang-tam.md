---
title: "Subquery, CTE, CTE đệ quy, window function và bảng tạm"
description: "Một báo cáo chạy 0,3 giây với 2.000 đơn và 9,7 giây với 200.000 đơn, viết lại còn 127 ms. Từ đó đi qua subquery, CTE, cây danh mục, window function và bảng tạm, kèm số đo trên PostgreSQL 18."
date: 2026-11-19
area: database
level: mid
access: pro
kind: concept
series: backend-fundamentals
tags: [cte, recursive-cte, window-function, subquery, temporary-table]
---

:::summary
Subquery nằm trong `SELECT` chạy lại cho từng dòng, nên gom trước rồi join thường nhanh hơn hẳn. CTE giúp câu dài dễ đọc, nhưng dùng nó hai lần thì PostgreSQL tính hết ra trước và điều kiện bên ngoài không lọt vào được. Khi duyệt cây hãy phòng dữ liệu có vòng, khi xếp hạng hãy thêm một cột để phân định dòng bằng nhau.
:::

::::sheet
### Correlated subquery chậm khi có nhiều dòng
**Correlated subquery** là subquery dùng cột của câu ngoài, nên nó chạy lại cho từng dòng. Nên `GROUP BY` trước rồi `JOIN`.

| Số dòng câu ngoài | Correlated subquery | GROUP BY rồi JOIN |
| --- | --- | --- |
| 2.000 | 307 ms | 98 ms |
| 200.000 | 9.684 ms | 127 ms |

### CTE chia câu SQL dài thành từng bước
**CTE** viết bằng `WITH`, đặt tên cho từng bước của câu SQL. Từ PostgreSQL 12, CTE chỉ dùng một lần được nhúng vào câu chính.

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

### WITH RECURSIVE duyệt dữ liệu dạng cây
Phần neo lấy các dòng bắt đầu, phần đệ quy lấy dòng con tới khi không còn dòng mới. Cây 5.000 node chỉ cần một câu.

```mermaid
flowchart TD
  A["Anchor: parent_id IS NULL"] --> R["Join category với vòng trước"]
  R --> Q{"Có dòng mới?"}
  Q -->|có| R
  Q -->|không| E["Trả kết quả"]
```

### Window function tính theo nhóm và giữ từng dòng
**Window function** tính trên một nhóm dòng mà không gộp chúng lại. **Frame** quy định những dòng nào được tính cho dòng hiện tại.

- `ROW_NUMBER`, `RANK`, `DENSE_RANK` dùng để xếp hạng
- `LAG`, `LEAD` lấy giá trị dòng trước, dòng sau
- Muốn lọc kết quả phải bọc thêm câu ngoài
- Lấy top-N mỗi nhóm bằng `LATERAL ... LIMIT` nhanh hơn khi có index

### Chọn CTE hay bảng tạm
Bảng tạm lưu dữ liệu thật và đánh được index, nên hợp với batch nhiều bước. Nó tồn tại tới khi connection đóng.

| | CTE | Bảng tạm |
| --- | --- | --- |
| Index kết quả trung gian | Không | Có |
| Phạm vi dùng lại | Trong một câu | Nhiều câu cùng session |
| Hợp với | Truy vấn trong request | Batch, báo cáo nặng |

### Ghi nhớ
- `NOT IN` trả rỗng khi subquery có NULL, nên dùng `NOT EXISTS`.
- CTE dùng hai lần bị materialize, không nhận điều kiện bên ngoài.
- PostgreSQL trước 12 luôn materialize CTE.
- MySQL báo lỗi khi CTE đệ quy quá 1.000 vòng.
### Điểm phỏng vấn
- CTE khác subquery thế nào? → Kết quả như nhau, CTE dễ đọc và viết được đệ quy.
- Vì sao `SUM() OVER (ORDER BY day)` gộp các dòng cùng ngày? → Frame mặc định là `RANGE`, cần đổi sang `ROWS`.
- Vì sao tách ra CTE lại chậm hơn? → CTE bị materialize, cần đưa điều kiện vào trong.
### Lỗi thường gặp
- Không phòng dữ liệu có vòng, CTE đệ quy chạy mãi trên PostgreSQL.
- Quên `ANALYZE` bảng tạm nên planner đoán sai số dòng.
- Quên `ON COMMIT DROP` nên bảng tạm còn lại trong connection pool.
::::

Báo cáo cần in từng đơn, bên cạnh là đơn lớn nhất của chính khách đó:

```sql
SELECT o.id,
       (SELECT max(x.amount) FROM orders x WHERE x.customer_id = o.customer_id) AS max_amount
FROM orders o;
```

Chạy thử với 2.000 đơn mất 0,3 giây, lên 200.000 đơn thì mất 9,7 giây. Câu trong ngoặc nhắc tới `o.customer_id` của câu ngoài, gọi là correlated subquery, và chạy lại cho mỗi đơn một lần. Trong plan, chỗ này hiện chữ `SubPlan`.

## Thay correlated subquery bằng JOIN với kết quả GROUP BY

**Tính sẵn giá trị lớn nhất của mọi khách trong một lần `GROUP BY` rồi `JOIN`, thay vì tính lại cho từng đơn.**

```sql
SELECT o.id, m.max_amount
FROM orders o
JOIN (SELECT customer_id, max(amount) AS max_amount
      FROM orders GROUP BY customer_id) m USING (customer_id);
```

Cũng 200.000 đơn, câu này chạy 127 ms, vì bảng `orders` chỉ phải gom một lần. Trước đó, khách có 40 đơn thì cùng một đáp án được tính 40 lần.

Correlated subquery vẫn ổn khi câu ngoài trả về vài chục dòng. Để kiểm tra có hay không có, cứ dùng `EXISTS`.

## Tránh CTE bị materialize khi dùng hai lần

**CTE dùng hai lần thì PostgreSQL tính trọn nó trước, nên điều kiện lọc đặt bên ngoài được áp dụng quá muộn.**

CTE là bước có tên, viết bằng `WITH`. Từ PostgreSQL 12, CTE dùng một lần được nhúng thẳng vào câu chính. Dùng hai lần thì nó được tính ra kết quả trung gian (materialize) rồi mới đọc lại.

Một PR "chỉ refactor" dùng CTE `x` hai lần, đưa câu tra một khách từ 0,2 ms lên 90 ms. Plan có `CTE Scan on x` trên `Seq Scan on orders (rows=1000000)`: đọc hết một triệu dòng rồi mới lọc `customer_id = ?`.

- Sửa: đưa điều kiện vào trong CTE.
- Cần gấp: viết `AS NOT MATERIALIZED`, rồi chạy `EXPLAIN ANALYZE` xem Index Scan đã quay lại chưa.

## Duyệt cây danh mục bằng WITH RECURSIVE

**CTE gọi lại được chính nó, nên một câu SQL lấy được cả cây danh mục, sâu mấy tầng cũng được.**

```sql
WITH RECURSIVE sub AS (
  SELECT id, parent_id FROM node WHERE id = 1
  UNION ALL
  SELECT n.id, n.parent_id FROM node n JOIN sub s ON n.parent_id = s.id
) CYCLE id SET is_cycle USING path
SELECT id FROM sub WHERE NOT is_cycle;
```

1. Phần trên `UNION ALL` lấy dòng bắt đầu, ở đây là danh mục số 1.
2. Phần dưới lấy con của những dòng vừa tìm được, lặp tới khi hết dòng mới.
3. `CYCLE` (PostgreSQL 14 trở lên) chặn vòng lặp khi danh mục cha bị đặt nhầm thành cháu của chính nó. Thiếu nó thì câu lệnh chạy mãi.

Cây 5.000 node chỉ cần một câu, thay vì mỗi node một câu từ Java. MySQL không có `CYCLE` nhưng tự báo lỗi ở 1.000 vòng, hoặc bạn thêm cột độ sâu rồi chặn trong `WHERE`.

## Lấy ba đơn lớn nhất mỗi khách bằng ROW_NUMBER

**Cần giữ từng đơn mà vẫn tính theo nhóm thì dùng window function, vì `GROUP BY` gộp mỗi khách còn một dòng.**

```sql
SELECT * FROM (
  SELECT o.*, row_number() OVER (PARTITION BY customer_id ORDER BY amount DESC, id) AS rn
  FROM orders o
) t
WHERE rn <= 3;
```

- Phải bọc thêm một lớp vì window function chạy sau `WHERE`.
- `id` ở cuối `ORDER BY` giữ thứ tự cố định cho hai đơn bằng tiền. Thiếu nó, mỗi lần chạy có thể ra một kết quả.
- Muốn tìm dòng thừa để xoá, đổi `PARTITION BY` thành các cột bị trùng và lấy `rn > 1`.

Câu này vẫn đánh số mọi đơn. Có index `(customer_id, amount DESC, id)` thì đi từng khách và lấy ba dòng đầu bằng `CROSS JOIN LATERAL (... LIMIT 3)`, nhanh hơn trên mười lần khi mình đo.

## Dùng bảng tạm cho kết quả trung gian lớn

**Bảng tạm hợp với kết quả trung gian lớn được vài câu dùng lại, thường là trong job đêm.**

- Bảng tạm đánh được index.
- Tự chạy `ANALYZE` sau khi đổ dữ liệu, vì autovacuum không đụng tới bảng tạm. Quên bước này, planner từng đoán 1.659 dòng cho kết quả 50 dòng.
- Đừng dùng trong request của người dùng. Bảng sống theo connection, nên vẫn còn đó khi connection đã về pool. Hãy tạo với `ON COMMIT DROP`.

## Bài tập

### Bài 1: Tìm lỗi tổng luỹ kế SUM() OVER (ORDER BY)

AI viết câu dưới, ghi "đã test, ra đúng tổng". Dữ liệu thật có nhiều đơn cùng ngày. Bạn tìm lỗi, nghĩ ra dữ liệu làm lỗi hiện ra, rồi sửa.

```sql
SELECT id, day, amount, sum(amount) OVER (ORDER BY day) AS running
FROM ord
ORDER BY day;
```

::::deep[Lời giải Bài 1]
Thử một đơn 10 vào ngày 01/11, hai đơn 20 và 30 vào ngày 02/11. Luỹ kế đúng là 10, 30, 60. Câu này ra 10, 60, 60.

Có `ORDER BY` trong `OVER` mà không nói rõ tính tới dòng nào, database lấy mặc định là `RANGE`: mọi dòng cùng `day` được coi là ngang hàng và cộng chung. Con số cuối mỗi ngày vẫn đúng, nên test chỉ xem tổng thì không thấy gì.

```sql
SELECT day, amount,
       sum(amount) OVER (ORDER BY day, id ROWS UNBOUNDED PRECEDING) AS running
FROM ord;
```

`ROWS` cộng theo từng dòng, `id` quyết định dòng nào đứng trước. Mặc định này còn làm `last_value` chỉ tính tới dòng hiện tại và các dòng ngang hàng với nó, nên hàm không trả về dòng cuối của cả nhóm như nhiều người nghĩ.
::::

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
