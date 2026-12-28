---
title: Lọc và sắp xếp
goal: Lấy đúng những dòng cần xem, theo đúng thứ tự, bằng WHERE, ORDER BY và LIMIT.
minutes: 15
---

Cuối tháng bạn muốn biết ba khoản chi lớn nhất. Lấy cả bảng về rồi dò bằng mắt thì 14 dòng còn làm được, 14.000 dòng thì không. Lấy cả bảng về Java rồi lọc bằng stream cũng phí: máy phải gửi 14.000 dòng để bạn dùng ba.

## Nói dễ hiểu

Ba phần thêm vào sau `FROM`, mỗi phần một việc:

- `WHERE`: chỉ giữ những dòng thoả **điều kiện**, giống `filter` của stream.
- `ORDER BY`: **xếp thứ tự**.
- `LIMIT`: chỉ lấy **mấy dòng đầu**.

## Viết thử

Ba khoản lớn nhất từ ngày 5/12:

```sql run
SELECT spent_on, note, amount
FROM expense
WHERE spent_on >= '2026-12-05'
ORDER BY amount DESC, id
LIMIT 3;
```

```output
  spent_on  |       note       | amount
------------+------------------+--------
 2026-12-10 | Mừng cưới        | 500000
 2026-12-08 | Tiền điện        | 412000
 2026-12-05 | Đi chợ cuối tuần | 320000
```

- Ngày viết dạng năm-tháng-ngày, đặt trong nháy đơn. Chữ cũng đặt trong nháy đơn.
- `DESC` là từ cao xuống thấp. Không ghi gì là từ thấp lên cao.
- `amount DESC, id`: hai khoản bằng tiền nhau thì `id` nhỏ đứng trước. Cột dùng để xếp không cần có trong `SELECT`.

So sánh dùng `=`, `<>` (khác), `<`, `<=`, `>`, `>=`. Dấu bằng chỉ có **một**, không phải `==` như Java.

Tìm chữ thì dùng `LIKE`. Dấu `%` thay cho một đoạn bất kỳ, kể cả rỗng:

```sql run
SELECT note, amount
FROM expense
WHERE note ILIKE '%cà phê%'
ORDER BY id;
```

```output
      note      | amount
----------------+--------
 Cà phê sáng    |  35000
 Mua cà phê hạt | 180000
```

`LIKE` phân biệt hoa thường, `ILIKE` thì không. Đổi thành `LIKE` thì dòng `Cà phê sáng` biến mất vì chữ `C` viết hoa. `ILIKE` không có trong chuẩn SQL, nhiều database khác không hiểu nó.

## Bên trong máy

Bạn viết `SELECT` đầu tiên, nhưng ý nghĩa của câu đi theo thứ tự khác:

1. `FROM`: lấy các dòng của bảng.
2. `WHERE`: hỏi từng dòng một, điều kiện đúng thì giữ.
3. `SELECT`: lấy ra các cột bạn cần.
4. `ORDER BY`: xếp những dòng còn lại.
5. `LIMIT`: cắt lấy phần đầu.

Vì `LIMIT` đứng cuối, nó cắt sau khi đã xếp. Nhờ vậy bạn có ba khoản **lớn nhất**, không phải ba khoản bất kỳ.

Bỏ `ORDER BY` thì thứ tự không được hứa trước. Xem thử với năm khoản chi đầu tháng. Câu `UPDATE` sửa một dòng, bạn sẽ học ở bài Thêm, sửa, xoá:

```sql run
SELECT id, note FROM expense WHERE spent_on <= '2026-12-05';
UPDATE expense SET note = 'Phở gà' WHERE id = 3;
SELECT id, note FROM expense WHERE spent_on <= '2026-12-05';
```

```output
 id |        note
----+---------------------
  1 | Tiền phòng tháng 12
  2 | Đổ xăng
  3 | Phở bò
  4 | Đi chợ cuối tuần
  5 | Vé xem phim

UPDATE 1
 id |        note
----+---------------------
  1 | Tiền phòng tháng 12
  2 | Đổ xăng
  4 | Đi chợ cuối tuần
  5 | Vé xem phim
  3 | Phở gà
```

Khoản số 3 nhảy xuống cuối. PostgreSQL không xếp gì cả, nó trả dòng theo thứ tự đọc được trên các trang. Khi sửa một dòng, nó ghi bản mới vào chỗ còn trống, nên vị trí đổi. Bảng lớn, máy khác, hay một đường đọc khác cũng cho thứ tự khác. Cần thứ tự thì phải ghi `ORDER BY`.

## Chỗ hay sai

**Trộn `AND` với `OR` mà quên ngoặc.** Mỗi khoản chi giữ `id` của nhóm chi ở cột `category_id`. Bạn muốn các khoản ăn uống (nhóm 1) hoặc đi lại (nhóm 2), từ 100.000 đồng trở lên:

```sql run
SELECT category_id, note, amount
FROM expense
WHERE category_id = 1 OR category_id = 2 AND amount >= 100000
ORDER BY amount;
```

```output
 category_id |       note       | amount
-------------+------------------+--------
           1 | Cà phê sáng      |  35000
           1 |                  |  45000
           1 | Phở gà           |  50000
           2 | Gửi xe tháng 12  | 120000
           1 | Mua cà phê hạt   | 180000
           2 | Vé xe về quê     | 280000
           1 | Đi chợ cuối tuần | 320000
```

Khoản 35.000 đồng vẫn lọt vào. `AND` được tính trước `OR`, như nhân trước cộng. Máy hiểu là "nhóm 1 bao nhiêu tiền cũng được, hoặc nhóm 2 từ 100.000". Thêm ngoặc:

```sql run
SELECT category_id, note, amount
FROM expense
WHERE (category_id = 1 OR category_id = 2) AND amount >= 100000
ORDER BY amount;
```

```output
 category_id |       note       | amount
-------------+------------------+--------
           2 | Gửi xe tháng 12  | 120000
           1 | Mua cà phê hạt   | 180000
           2 | Vé xe về quê     | 280000
           1 | Đi chợ cuối tuần | 320000
```

**Đặt chữ trong nháy kép.** Thói quen từ Java:

```sql fails
SELECT note, amount
FROM expense
WHERE note = "Tiền điện";
```

```output
ERROR:  column "Tiền điện" does not exist
```

Trong SQL, nháy kép bọc **tên** cột hoặc bảng. Máy đi tìm một cột tên là `Tiền điện` và không thấy. Chữ luôn dùng nháy đơn.

## Tự làm

Tìm ba máy rẻ nhất còn bán của cửa hàng. Bài cần cả `WHERE`, `ORDER BY` và `LIMIT`, và có một chỗ phải dùng ngoặc.

## Tự kiểm tra

::::deep[Câu của bạn không có `ORDER BY` mà chạy mười lần đều ra đúng thứ tự. Có yên tâm được không?]
Không. Mười lần đó máy tình cờ đọc các trang theo cùng một đường. Chỉ cần sửa một dòng hay bảng lớn lên là thứ tự có thể đổi.
::::

::::deep[Vì sao `ORDER BY amount` rồi `LIMIT 3` nên thêm `id` vào cuối?]
Hai khoản bằng tiền nhau thì `amount` không nói được khoản nào đứng trước, nên lần này ra khoản này, lần sau ra khoản kia. `id` không trùng nên thứ tự cố định.
::::

::::deep[`WHERE note LIKE 'Vé%'` tìm được gì, và không tìm được gì?]
Tìm được ghi chú **bắt đầu** bằng `Vé`, như `Vé xem phim`. Không tìm được `Mua vé số`, vì chữ đó nằm ở giữa và viết thường.
::::

## Khi phỏng vấn hỏi

:::interview[Câu SELECT không có ORDER BY trả về theo thứ tự nào?]{level=junior}
**Không có thứ tự nào được đảm bảo.**

Database được quyền đọc bảng theo đường nhanh nhất và trả dòng theo thứ tự nó gặp. Thứ tự đó đổi khi dữ liệu bị sửa, khi có thêm index (mục lục để tra nhanh), hay khi bảng lớn lên. Cần chia trang hay lấy "mới nhất" thì ghi `ORDER BY`, kèm một cột không trùng ở cuối.
:::
