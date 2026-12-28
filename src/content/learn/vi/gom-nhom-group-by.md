---
title: Gom nhóm với GROUP BY
goal: Tính tổng và đếm theo từng nhóm, và hiểu vì sao SELECT bị giới hạn sau khi gom.
minutes: 16
---

"Tháng này mỗi nhóm hết bao nhiêu" là câu người ta mở Sổ chi tiêu ra để hỏi. Ở phần Java, bạn duyệt danh sách rồi cộng dồn vào một `Map`. Với SQL, bạn viết một câu, và PostgreSQL chỉ gửi về vài dòng tổng.

## Cộng cả bảng, rồi cộng từng chồng

Đầu tiên hỏi cho cả bảng:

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

Muốn tính theo nhóm thì hình dung bạn đổ xấp hoá đơn ra bàn, xếp thành chồng theo loại rồi cộng từng chồng. `GROUP BY` là bước xếp chồng, và mỗi chồng cho đúng một dòng kết quả:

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

`HAVING` bỏ những chồng có tổng dưới 400.000. Nhóm Giải trí chỉ hết 345.000 nên không có mặt. Hai khoản chưa xếp nhóm cũng vắng, nhưng vì lý do khác: `JOIN` thường đã bỏ chúng từ trước. Dùng `LEFT JOIN` thì chúng vào chung một chồng NULL.

Máy gom y như bạn từng làm với `Map`: một bảng băm có khoá là tên nhóm, giá trị là tổng tới lúc này, đọc dòng nào thì cộng vào khoá đó. Cũng có khi nó xếp thứ tự trước rồi cộng các dòng đứng cạnh nhau.

Mỗi chồng chỉ có một dòng, nên bạn không lấy được mọi thứ. Thử xin thêm ghi chú:

```sql fails
SELECT category_id, note, SUM(amount)
FROM expense
GROUP BY category_id;
```

```output
ERROR:  column "expense.note" must appear in the GROUP BY clause or be used in an aggregate function
```

Nhóm 1 có năm khoản chi, tức là năm ghi chú, mà chồng đó chỉ được in một dòng. In ghi chú nào? Máy không biết nên từ chối. Bạn phải chọn: bỏ `note` đi, đưa `note` vào `GROUP BY` để chia chồng nhỏ hơn, hoặc gộp nó lại bằng một hàm như `MAX(note)`.

## Lọc dòng trước, lọc chồng sau

`WHERE` với `HAVING` cùng là lọc, sao phải có hai chữ? Xem lại thứ tự ở bài Lọc và sắp xếp, giờ dài thêm hai bước:

1. `FROM`, `JOIN`: lấy và ghép dòng.
2. `WHERE`: bỏ bớt dòng.
3. `GROUP BY`: chia chồng, tính các hàm gộp.
4. `HAVING`: bỏ bớt chồng.
5. `SELECT`: tính các cột kết quả.
6. `ORDER BY`: xếp thứ tự.
7. `LIMIT`: cắt lấy phần đầu.

Tới bước 2 thì chưa có tổng nào, nên `WHERE SUM(amount) > 400000` bị từ chối. `WHERE total > 400000` cũng vậy, vì tên `total` tới bước 5 mới được đặt. `ORDER BY total` chạy được vì nó đứng sau.

Điều kiện nào đặt được ở `WHERE` thì đặt ở đó. Dòng bị bỏ sớm thì máy khỏi phải gom.

## Nhóm chưa tiêu gì mà đếm ra 1

Lan muốn đếm khoản chi của cả năm nhóm, kể cả nhóm trống, nên dùng `LEFT JOIN`:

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

"Sức khoẻ" chưa có khoản nào, vậy mà `COUNT(*)` ra 1. `COUNT(*)` đếm dòng, và `LEFT JOIN` vẫn giữ một dòng cho nhóm này, chỉ là các cột của khoản chi đều NULL. `COUNT(e.id)` chỉ đếm những dòng mà `e.id` không NULL, nên ra 0. Câu này gom theo cả `c.id` để hai nhóm lỡ trùng tên không bị nhập làm một.

`SUM` và `AVG` cũng bỏ qua NULL. Có điều `SUM` của một chồng toàn NULL thì ra NULL. Muốn hiện số 0, viết `COALESCE(SUM(e.amount), 0)`.

## Tự làm

Đếm đơn hàng theo trạng thái, và trong đó có bao nhiêu đơn dùng mã giảm giá. Hai cột đếm, một câu `SELECT`.

## Tự kiểm tra

::::deep[Muốn tổng của riêng tháng 12 thì lọc ngày ở `WHERE` hay `HAVING`?]
Ở `WHERE`. Ngày là chuyện của từng dòng, và cần bỏ các dòng tháng khác **trước** khi cộng.
::::

::::deep[Một bảng 14 dòng, `GROUP BY id` ra mấy dòng?]
14 dòng. `id` không trùng nên mỗi chồng chỉ có một dòng, gom như vậy không gộp được gì.
::::

::::deep[Vì sao tính tổng bằng SQL mà không tải hết về Java rồi cộng?]
PostgreSQL ở ngay cạnh dữ liệu, nên chỉ phải gửi về vài dòng tổng. Tải cả bảng thì mọi dòng phải đi qua mạng và nằm trong bộ nhớ của chương trình bạn.
::::

## Khi phỏng vấn hỏi

:::interview[WHERE khác HAVING ở đâu?]{level=junior}
**`WHERE` lọc từng dòng trước khi gom nhóm, `HAVING` lọc từng nhóm sau khi đã tính.**

Vì vậy `HAVING` dùng được `SUM`, `COUNT`, còn `WHERE` thì không. Ví dụ "nhóm chi trên 400.000 đồng trong tháng 12": điều kiện tháng nằm ở `WHERE`, điều kiện tổng nằm ở `HAVING`. Điều kiện nào đặt được ở `WHERE` thì nên đặt ở đó để máy gom ít dòng hơn.
:::
