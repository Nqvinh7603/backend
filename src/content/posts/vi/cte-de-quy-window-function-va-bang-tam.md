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

Báo cáo cần in từng đơn, bên cạnh là đơn lớn nhất của chính khách đó:

```sql
SELECT o.id,
       (SELECT max(x.amount) FROM orders x WHERE x.customer_id = o.customer_id) AS max_amount
FROM orders o;
```

Chạy thử với 2.000 đơn mất 0,3 giây, ai cũng thấy ổn. Lên 200.000 đơn thì mất 9,7 giây. Câu trong ngoặc nhắc tới `o.customer_id` của câu ngoài, gọi là correlated subquery, và nó được chạy lại cho mỗi đơn một lần. Khách có 40 đơn thì cùng một đáp án được tính 40 lần. Trong plan, chỗ này hiện chữ `SubPlan`.

## Gom một lần rồi ghép

```sql
SELECT o.id, m.max_amount
FROM orders o
JOIN (SELECT customer_id, max(amount) AS max_amount
      FROM orders GROUP BY customer_id) m USING (customer_id);
```

Cũng 200.000 đơn, câu này chạy 127 ms, vì bảng `orders` chỉ phải gom một lần. Correlated subquery vẫn ổn khi câu ngoài trả về vài chục dòng. Còn để kiểm tra có hay không có, cứ dùng `EXISTS`.

## Tách ra cho dễ đọc, câu chậm đi mấy trăm lần

Báo cáo dài ra thì ai cũng muốn chia thành từng bước có tên. Đó là việc của CTE, viết bằng `WITH`. Một PR như vậy, mô tả "chỉ refactor", đã đưa câu tra một khách từ 0,2 ms lên 90 ms. Plan mới có `CTE Scan on x`, bên dưới là `Seq Scan on orders (rows=1000000)`.

Từ PostgreSQL 12, CTE dùng một lần được nhúng thẳng vào câu chính, như thể bạn chưa tách. Dùng hai lần thì khác. PostgreSQL tính trọn CTE ra một kết quả trung gian (materialize) rồi mới đọc lại, nên `customer_id = ?` ở bên ngoài tới quá muộn: một triệu dòng đã bị đọc hết. PR đó dùng `x` hai lần.

Sửa bằng cách đưa điều kiện vào trong CTE. Cần gấp thì viết `AS NOT MATERIALIZED`, rồi chạy `EXPLAIN ANALYZE` xem Index Scan đã quay lại chưa. CTE dùng hai lần trên bảng lớn thì mình luôn đòi xem plan trước khi duyệt.

## Đi xuống hết một nhánh cây

CTE còn làm được một việc mà subquery không làm được, là gọi lại chính nó. Lấy danh mục số 1 và mọi danh mục con cháu, không cần biết cây sâu mấy tầng:

```sql
WITH RECURSIVE sub AS (
  SELECT id, parent_id FROM node WHERE id = 1
  UNION ALL
  SELECT n.id, n.parent_id FROM node n JOIN sub s ON n.parent_id = s.id
) CYCLE id SET is_cycle USING path
SELECT id FROM sub WHERE NOT is_cycle;
```

Phần trên `UNION ALL` là chỗ bắt đầu, phần dưới lấy con của những dòng vừa tìm được, lặp tới khi không còn dòng mới. Cây 5.000 node lấy xong trong một câu, thay vì mỗi node một câu từ Java.

Dòng `CYCLE` (PostgreSQL 14 trở lên) để phòng một ngày có người đặt nhầm danh mục cha thành cháu của chính nó. Không có nó thì câu lệnh chạy mãi. MySQL không có `CYCLE` nhưng tự dừng và báo lỗi ở 1.000 vòng; bạn có thể thêm cột độ sâu rồi chặn trong `WHERE`.

## Ba đơn lớn nhất của mỗi khách

`GROUP BY` gộp mỗi khách còn một dòng. Khi cần giữ từng đơn mà vẫn tính theo nhóm thì dùng window function:

```sql
SELECT * FROM (
  SELECT o.*, row_number() OVER (PARTITION BY customer_id ORDER BY amount DESC, id) AS rn
  FROM orders o
) t
WHERE rn <= 3;
```

Phải bọc thêm một lớp vì window function chạy sau `WHERE`. Cột `id` ở cuối `ORDER BY` để hai đơn bằng tiền luôn xếp theo một thứ tự, thiếu nó thì mỗi lần chạy có thể ra một kết quả. Cũng câu này, đổi `PARTITION BY` thành các cột bị trùng và lấy `rn > 1`, là ra những dòng thừa cần xoá.

Câu trên vẫn phải đánh số mọi đơn. Nếu có index `(customer_id, amount DESC, id)` thì đi từng khách, mỗi người lấy ba dòng đầu bằng `CROSS JOIN LATERAL (... LIMIT 3)`, nhanh hơn trên mười lần trong lần đo của mình.

## Khi nào mới cần bảng tạm

Khi kết quả trung gian lớn và được vài câu dùng lại, thường là trong job đêm. Bảng tạm đánh được index, và planner biết nó có gì, với điều kiện bạn tự chạy `ANALYZE` sau khi đổ dữ liệu, vì autovacuum không đụng tới bảng tạm. Quên bước này, planner từng đoán 1.659 dòng cho một kết quả 50 dòng.

Đừng dùng nó trong request của người dùng. Bảng tạm sống theo connection, trả connection về pool rồi mà nó vẫn nằm đó, nên hãy tạo với `ON COMMIT DROP`.

## Bài tập

### Bài 1: Tổng luỹ kế đã test đúng

AI viết câu dưới, ghi "đã test, ra đúng tổng". Dữ liệu thật có nhiều đơn cùng ngày. Bạn tìm lỗi, nghĩ ra dữ liệu làm nó lộ, rồi sửa.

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

`ROWS` cộng theo từng dòng, `id` quyết định dòng nào đứng trước. Mặc định này còn làm `last_value` trả về chính dòng hiện tại, nhiều người gặp lần đầu cứ tưởng hàm hỏng.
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
