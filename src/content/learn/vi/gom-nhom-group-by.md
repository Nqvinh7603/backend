---
title: Gom nhóm với GROUP BY
goal: Tính tổng và đếm theo từng nhóm, và hiểu vì sao SELECT bị giới hạn sau khi gom.
minutes: 16
---

Câu hỏi quan trọng nhất của Sổ chi tiêu là "tháng này mỗi nhóm hết bao nhiêu". Ở phần Java, bạn duyệt danh sách rồi cộng dồn vào một `Map`. SQL làm việc đó trong một câu, và chỉ gửi về vài dòng tổng thay cho cả bảng.

## Nói dễ hiểu

**Hàm gộp** (aggregate function) nhận nhiều dòng và trả về một giá trị: `SUM` cộng, `COUNT` đếm, `AVG` tính trung bình, `MIN` và `MAX` lấy nhỏ nhất và lớn nhất.

`GROUP BY` chia các dòng vào từng nhóm trước khi tính. Giống lúc bạn đổ xấp hoá đơn ra bàn, xếp thành chồng theo loại, rồi cộng từng chồng. Mỗi chồng cho đúng **một** dòng kết quả.

## Viết thử

Không có `GROUP BY` thì cả bảng là một chồng:

```sql run
SELECT COUNT(*) AS items, SUM(amount) AS total, MAX(amount) AS biggest
FROM expense;
```

```output
 items |  total  | biggest
-------+---------+---------
    14 | 5717000 | 3200000
```

Thêm `GROUP BY` để tính theo từng nhóm chi:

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

- `GROUP BY c.name`: các dòng cùng tên nhóm vào một chồng.
- `SUM(e.amount)`: cộng tiền trong từng chồng.
- `HAVING`: lọc **chồng** sau khi tính. Nhóm Giải trí chỉ có 345.000 đồng nên bị bỏ.

`JOIN` thường đã bỏ hai khoản chưa xếp nhóm. Muốn tính cả chúng thì dùng `LEFT JOIN`, và chúng vào chung một chồng NULL.

## Bên trong máy

Nối dài thứ tự ở bài Lọc và sắp xếp, giờ có thêm hai bước:

1. `FROM`, `JOIN`: lấy và ghép dòng.
2. `WHERE`: bỏ bớt **dòng**.
3. `GROUP BY`: chia dòng vào chồng, tính các hàm gộp.
4. `HAVING`: bỏ bớt **chồng**.
5. `SELECT`: tính các cột kết quả.
6. `ORDER BY`: xếp thứ tự.
7. `LIMIT`: cắt lấy phần đầu.

Máy gom bằng cách quen thuộc: một bảng băm, khoá là tên nhóm, giá trị là tổng tới lúc này. Đọc một dòng thì cộng vào đúng khoá, y như `Map` bạn đã viết. PostgreSQL cũng có thể xếp thứ tự trước rồi cộng những dòng đứng cạnh nhau.

Thứ tự trên giải thích nhiều luật trông như tuỳ hứng:

- `WHERE SUM(amount) > 400000` bị từ chối, vì ở bước 2 chưa có tổng nào.
- `WHERE total > 400000` cũng bị từ chối, vì tên `total` tới bước 5 mới được đặt.
- `ORDER BY total` thì được, vì bước 6 đứng sau.

Lọc được bằng `WHERE` thì đừng để tới `HAVING`: bỏ dòng sớm thì máy phải gom ít hơn.

## Chỗ hay sai

**Lấy một cột không nằm trong nhóm.**

```sql fails
SELECT category_id, note, SUM(amount)
FROM expense
GROUP BY category_id;
```

```output
ERROR:  column "expense.note" must appear in the GROUP BY clause or be used in an aggregate function
```

Nhóm 1 có năm khoản chi, tức là năm ghi chú, mà kết quả chỉ có một dòng cho nhóm đó. Máy không biết in ghi chú nào nên từ chối. Có ba cách sửa, tuỳ câu hỏi của bạn: bỏ `note` đi, thêm `note` vào `GROUP BY` để chia nhỏ hơn, hoặc gộp nó, ví dụ `MAX(note)`.

**Đếm bằng `COUNT(*)` sau `LEFT JOIN`.** `COUNT(*)` đếm **dòng**, còn `COUNT(cột)` đếm những dòng mà cột đó **không NULL**:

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

"Sức khoẻ" chưa có khoản chi nào mà `COUNT(*)` ra 1, vì `LEFT JOIN` vẫn giữ một dòng cho nhóm này. `COUNT(e.id)` mới ra 0. Ở đây gom theo cả `c.id` để hai nhóm lỡ trùng tên không bị cộng chung.

`SUM`, `AVG` cũng bỏ qua NULL. Riêng `SUM` của một chồng không có giá trị nào ra NULL, không phải 0. Cần số 0 thì viết `COALESCE(SUM(e.amount), 0)`.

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
