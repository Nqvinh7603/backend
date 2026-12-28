---
title: Gom nhóm với GROUP BY
goal: Tính tổng và đếm theo từng nhóm, và hiểu vì sao SELECT bị giới hạn sau khi gom.
minutes: 16
---

"Tháng này mỗi nhóm chi hết bao nhiêu tiền?" là câu hỏi thường gặp khi dùng Sổ chi tiêu. Ở phần Java, bạn duyệt danh sách rồi cộng dồn vào một `Map`. Với SQL, bạn viết một câu truy vấn, PostgreSQL tính rồi gửi về vài dòng tổng.

## Tính tổng và đếm theo nhóm với SUM, COUNT và GROUP BY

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

`COUNT` đếm, `SUM` cộng, `MAX` lấy số lớn nhất. Còn có `MIN` lấy số nhỏ nhất và `AVG` tính trung bình. Chúng nhận nhiều dòng và trả về một giá trị, nên gọi là hàm gộp (aggregate function).

Muốn tính riêng cho từng nhóm chi, bạn thêm `GROUP BY`. Lệnh này gom các dòng có cùng giá trị ở một cột vào một nhóm, giống như xếp hoá đơn cùng loại vào một chồng rồi cộng từng chồng. Hàm gộp tính trên từng nhóm, và mỗi nhóm cho đúng một dòng kết quả:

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

`HAVING` bỏ những nhóm có tổng dưới 400.000. Nhóm Giải trí chỉ hết 345.000 nên không có trong kết quả. Hai khoản chi chưa xếp nhóm cũng không có, nhưng vì lý do khác: `JOIN` thường đã bỏ chúng từ trước. Nếu dùng `LEFT JOIN` thì hai khoản này được gom chung vào một nhóm có tên là NULL.

PostgreSQL có thể gom nhóm giống cách bạn từng làm với `Map`: nó tạo một bảng băm (hash table) có khoá là tên nhóm, giá trị là tổng tính tới lúc đó, đọc dòng nào thì cộng vào khoá của dòng đó. Cũng có khi nó sắp xếp trước để các dòng cùng nhóm nằm cạnh nhau, rồi mới cộng.

Vì mỗi nhóm chỉ cho một dòng kết quả, `SELECT` không lấy được mọi cột. Thử lấy thêm cột ghi chú:

```sql fails
SELECT category_id, note, SUM(amount)
FROM expense
GROUP BY category_id;
```

```output
ERROR:  column "expense.note" must appear in the GROUP BY clause or be used in an aggregate function
```

Nhóm 1 có năm khoản chi, tức là năm ghi chú, mà kết quả của nhóm chỉ có một dòng. PostgreSQL không biết phải lấy ghi chú nào nên báo lỗi. Bạn có ba cách sửa: bỏ `note` khỏi `SELECT`, đưa `note` vào `GROUP BY` để chia thành các nhóm nhỏ hơn, hoặc dùng một hàm gộp như `MAX(note)`.

## Thứ tự chạy của WHERE, GROUP BY và HAVING

`WHERE` và `HAVING` đều dùng để lọc, nhưng chạy ở hai thời điểm khác nhau. Đây là thứ tự ở bài Lọc và sắp xếp, thêm hai bước mới:

1. `FROM`, `JOIN`: lấy và ghép dòng.
2. `WHERE`: bỏ bớt dòng.
3. `GROUP BY`: chia nhóm, tính các hàm gộp.
4. `HAVING`: bỏ bớt nhóm.
5. `SELECT`: tính các cột kết quả.
6. `ORDER BY`: xếp thứ tự.
7. `LIMIT`: cắt lấy phần đầu.

Ở bước 2 chưa có tổng nào được tính, nên `WHERE SUM(amount) > 400000` bị báo lỗi. `WHERE total > 400000` cũng vậy, vì tên `total` tới bước 5 mới được đặt. `ORDER BY total` chạy được vì nó đứng sau.

Điều kiện nào đặt được ở `WHERE` thì nên đặt ở đó. Dòng bị loại sớm thì không phải gom nữa.

## COUNT(*) với LEFT JOIN đếm nhóm trống thành 1

Lan muốn đếm khoản chi của cả năm nhóm, kể cả nhóm chưa có khoản nào, nên dùng `LEFT JOIN`:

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

"Sức khoẻ" chưa có khoản nào, vậy mà `COUNT(*)` ra 1. `COUNT(*)` đếm dòng, và `LEFT JOIN` vẫn giữ một dòng cho nhóm này, chỉ là các cột của khoản chi đều NULL. `COUNT(e.id)` chỉ đếm những dòng mà `e.id` không NULL, nên ra 0. Câu này gom theo cả `c.id` để hai nhóm chi trùng tên không bị gộp làm một.

`SUM` và `AVG` cũng bỏ qua NULL. Nhưng nếu cả nhóm chỉ có NULL thì `SUM` trả về NULL, không trả về 0. Muốn hiện số 0, viết `COALESCE(SUM(e.amount), 0)`.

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
