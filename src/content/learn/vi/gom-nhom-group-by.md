---
title: Gom nhóm với GROUP BY
goal: Tính tổng và đếm theo từng nhóm, và hiểu vì sao SELECT bị giới hạn sau khi gom.
minutes: 16
---

"Tháng này mỗi nhóm chi hết bao nhiêu tiền?" Ở phần Java, bạn duyệt danh sách rồi cộng dồn vào một `Map`. Với SQL, bạn viết một câu truy vấn, PostgreSQL tính rồi gửi về vài dòng tổng.

## Tính tổng và đếm theo nhóm với SUM, COUNT và GROUP BY

**`GROUP BY` gom các dòng cùng giá trị vào một nhóm, và mỗi nhóm cho đúng một dòng kết quả.**

Đầu tiên, tính cho cả bảng:

```sql run
SELECT COUNT(*) AS items, SUM(amount) AS total, MAX(amount) AS biggest
FROM expense;
```

```output
 items |  total  | biggest
-------+---------+---------
    14 | 5717000 | 3200000
```

`COUNT` đếm, `SUM` cộng, `MAX` và `MIN` lấy số lớn nhất, nhỏ nhất, `AVG` tính trung bình. Chúng nhận nhiều dòng và trả về một giá trị, gọi là hàm gộp (aggregate function). Thêm `GROUP BY` để tính riêng từng nhóm chi:

```sql run
SELECT c.name, COUNT(*) AS items, SUM(e.amount) AS total
FROM expense e
JOIN category c ON c.id = e.category_id
GROUP BY c.name
HAVING SUM(e.amount) >= 400000
ORDER BY total DESC;
```

```output
  name   | items |  total
---------+-------+---------
 Nhà ở   |     2 | 3612000
 Ăn uống |     5 |  630000
 Đi lại  |     3 |  480000
```

| Không có trong kết quả | Vì sao |
| --- | --- |
| Nhóm Giải trí | Tổng 345.000, `HAVING` bỏ nhóm dưới 400.000 |
| Hai khoản chưa xếp nhóm | `JOIN` đã bỏ từ trước. Với `LEFT JOIN`, chúng thành một nhóm tên NULL |

PostgreSQL có thể cộng dồn vào một bảng băm (hash table), giống cách bạn làm với `Map`, hoặc sắp xếp các dòng cùng nhóm cạnh nhau rồi mới cộng.

Thử lấy thêm cột ghi chú:

```sql fails
SELECT category_id, note, SUM(amount)
FROM expense
GROUP BY category_id;
```

```output
ERROR:  column "expense.note" must appear in the GROUP BY clause or be used in an aggregate function
```

Nhóm 1 có năm ghi chú mà kết quả chỉ có một dòng, nên PostgreSQL không biết lấy cái nào. Có ba cách sửa:

- Bỏ `note` khỏi `SELECT`.
- Đưa `note` vào `GROUP BY` để chia nhóm nhỏ hơn.
- Dùng hàm gộp như `MAX(note)`.

## Thứ tự chạy của WHERE, GROUP BY và HAVING

**`WHERE` lọc dòng trước khi gom nhóm, `HAVING` lọc nhóm sau khi đã tính tổng.**

1. `FROM`, `JOIN`: lấy và ghép dòng.
2. `WHERE`: bỏ bớt dòng.
3. `GROUP BY`: chia nhóm, tính các hàm gộp.
4. `HAVING`: bỏ bớt nhóm.
5. `SELECT`: tính các cột kết quả.
6. `ORDER BY`: xếp thứ tự.
7. `LIMIT`: cắt lấy phần đầu.

| Viết | Kết quả |
| --- | --- |
| `WHERE SUM(amount) > 400000` | Lỗi, ở bước 2 chưa có tổng |
| `WHERE total > 400000` | Lỗi, tên `total` tới bước 5 mới có |
| `ORDER BY total` | Chạy được |

Điều kiện nào đặt được ở `WHERE` thì nên đặt ở đó, vì dòng bị loại sớm không phải gom nữa.

## COUNT(*) với LEFT JOIN đếm nhóm trống thành 1

**Với `LEFT JOIN`, `COUNT(*)` đếm cả dòng trống. Muốn nhóm trống ra 0 thì dùng `COUNT(e.id)`.**

Lan muốn đếm khoản chi của cả năm nhóm, kể cả nhóm chưa có khoản nào:

```sql run
SELECT c.name, COUNT(*) AS row_count, COUNT(e.id) AS expense_count
FROM category c
LEFT JOIN expense e ON e.category_id = c.id
GROUP BY c.id, c.name
ORDER BY c.id;
```

```output
   name   | row_count | expense_count
----------+-----------+---------------
 Ăn uống  |         5 |             5
 Đi lại   |         3 |             3
 Nhà ở    |         2 |             2
 Giải trí |         2 |             2
 Sức khoẻ |         1 |             0
```

| Hàm | Đếm gì | "Sức khoẻ" |
| --- | --- | --- |
| `COUNT(*)` | Mọi dòng, kể cả dòng `LEFT JOIN` giữ lại với các cột khoản chi đều NULL | 1 |
| `COUNT(e.id)` | Dòng có `e.id` không NULL | 0 |

Câu này gom theo cả `c.id` để hai nhóm trùng tên không bị gộp làm một.

`SUM` và `AVG` cũng bỏ qua NULL. Nếu cả nhóm chỉ có NULL thì `SUM` trả về NULL. Muốn hiện số 0, viết `COALESCE(SUM(e.amount), 0)`.

## Tự làm

Đếm đơn hàng theo trạng thái, và trong đó có bao nhiêu đơn dùng mã giảm giá. Hai cột đếm, một câu `SELECT`.

## Tự kiểm tra

::::deep[Muốn tổng của riêng tháng 12 thì lọc ngày ở `WHERE` hay `HAVING`?]
Ở `WHERE`. Ngày là dữ liệu của từng dòng, và cần bỏ các dòng của tháng khác **trước** khi cộng.
::::

::::deep[Một bảng 14 dòng, `GROUP BY id` ra mấy dòng?]
14 dòng. `id` không trùng nên mỗi nhóm chỉ có một dòng, không gộp được gì.
::::

::::deep[Vì sao tính tổng bằng SQL mà không tải hết về Java rồi cộng?]
PostgreSQL đọc và cộng dữ liệu ngay trên máy chủ database, nên chỉ phải gửi về vài dòng tổng. Tải cả bảng thì mọi dòng phải đi qua mạng và nằm trong bộ nhớ của chương trình bạn.
::::

## Khi phỏng vấn hỏi

:::interview[WHERE khác HAVING ở đâu?]{level=junior}
**`WHERE` lọc từng dòng trước khi gom nhóm, `HAVING` lọc từng nhóm sau khi đã tính.**

Vì vậy `HAVING` dùng được `SUM`, `COUNT`, còn `WHERE` thì không. Ví dụ "nhóm chi trên 400.000 đồng trong tháng 12": điều kiện tháng nằm ở `WHERE`, điều kiện tổng nằm ở `HAVING`. Điều kiện nào đặt được ở `WHERE` thì nên đặt ở đó để PostgreSQL phải gom ít dòng hơn.
:::
