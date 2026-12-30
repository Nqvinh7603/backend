---
title: Lọc và sắp xếp
goal: Lấy đúng những dòng cần xem, theo đúng thứ tự, bằng WHERE, ORDER BY và LIMIT.
minutes: 15
---

Tháng 12 sắp hết, bạn muốn biết ba khoản chi nào lớn nhất. Bảng có 14.000 dòng mà tải hết về Java rồi lọc bằng stream thì database phải gửi cả 14.000 dòng, trong khi bạn chỉ cần ba. Ghi điều kiện ngay trong câu SQL thì database chỉ gửi về ba dòng đó.

## Lấy ba khoản lớn nhất bằng WHERE, ORDER BY và LIMIT

**`WHERE` giữ dòng thoả điều kiện, `ORDER BY` xếp thứ tự, `LIMIT` cắt lấy phần đầu.**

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

Bạn có thể hiểu là PostgreSQL xử lý câu này theo thứ tự sau:

1. `FROM`: lấy các dòng của bảng.
2. `WHERE`: kiểm tra từng dòng, điều kiện đúng thì giữ, giống `filter` của stream.
3. `SELECT`: lấy ra các cột bạn cần.
4. `ORDER BY`: xếp những dòng còn lại. Có `DESC` là từ cao xuống thấp, không ghi thì từ thấp lên cao.
5. `LIMIT`: cắt sau khi đã xếp, nên được ba khoản lớn nhất.

Hai khoản bằng tiền nhau thì khoản có `id` nhỏ đứng trước. Cột dùng để xếp không cần có trong `SELECT`.

Ngày viết theo dạng năm-tháng-ngày, trong nháy đơn. So sánh gần giống Java: `<`, `<=`, `>`, `>=`. Riêng so bằng chỉ có một dấu `=`, còn khác thì viết `<>`.

## Thiếu ORDER BY thì thứ tự dòng không cố định

**Cần thứ tự nào thì phải ghi rõ bằng `ORDER BY`. Không ghi thì chỉ sửa một dòng, thứ tự cũng có thể đổi.**

Câu `UPDATE` dưới đây đổi phở bò thành phở gà, bài Thêm, sửa, xoá sẽ dạy kỹ:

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

Khoản số 3 nhảy xuống cuối. PostgreSQL lưu dòng trong các trang (page), mỗi trang là một khối dữ liệu trên đĩa, và gặp dòng nào trước thì trả dòng đó trước. Dòng bị sửa được ghi bản mới vào chỗ còn trống, nên vị trí đổi.

Bảng lớn lên hay PostgreSQL chọn cách đọc khác thì thứ tự cũng có thể đổi.

## Tìm theo chữ bằng LIKE và ILIKE

**`LIKE` và `ILIKE` tìm chữ theo mẫu, dấu `%` thay cho một đoạn chữ bất kỳ, kể cả không có gì.**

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

| | Phân biệt hoa thường | Ở câu trên |
| --- | --- | --- |
| `LIKE` | Có | Mất dòng `Cà phê sáng` vì chữ `C` viết hoa |
| `ILIKE` | Không. Chỉ có ở PostgreSQL và vài database khác | Tìm được cả hai dòng |

Chuỗi trong SQL luôn đặt trong nháy đơn. Nháy kép dùng để bọc tên cột, tên bảng, nên viết như Java thì PostgreSQL đi tìm một cột tên `Tiền điện`:

```sql fails
SELECT note, amount
FROM expense
WHERE note = "Tiền điện";
```

```output
ERROR:  column "Tiền điện" does not exist
```

## Dùng dấu ngoặc khi WHERE có cả AND và OR

**PostgreSQL tính `AND` trước `OR`, nên câu nào có cả hai thì cứ viết ngoặc, kể cả khi không bắt buộc.**

Cột `category_id` giữ số của nhóm chi: 1 là ăn uống, 2 là đi lại. Bạn muốn xem các khoản của hai nhóm này, từ 100.000 đồng trở lên:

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

Khoản cà phê 35.000 đồng vẫn có, vì điều kiện được hiểu là "nhóm 1 bao nhiêu tiền cũng được, hoặc nhóm 2 từ 100.000". Thêm ngoặc để `OR` được tính trước:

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

## Tự làm

Tìm ba máy rẻ nhất còn bán của cửa hàng. Bài cần cả `WHERE`, `ORDER BY` và `LIMIT`, và có một chỗ phải dùng ngoặc.

## Tự kiểm tra

::::deep[Câu của bạn không có `ORDER BY` mà chạy mười lần đều ra đúng thứ tự. Có yên tâm được không?]
Không. Mười lần đó PostgreSQL tình cờ đọc các trang theo cùng một cách. Chỉ cần sửa một dòng hay bảng lớn lên là thứ tự có thể đổi.
::::

::::deep[Vì sao `ORDER BY amount` rồi `LIMIT 3` nên thêm `id` vào cuối?]
Hai khoản bằng tiền nhau thì `amount` không quyết định được khoản nào đứng trước, nên mỗi lần chạy có thể ra một khoản khác nhau. `id` không trùng nên thứ tự cố định.
::::

::::deep[`WHERE note LIKE 'Vé%'` tìm được gì, và không tìm được gì?]
Tìm được ghi chú **bắt đầu** bằng `Vé`, như `Vé xem phim`. Không tìm được `Mua vé số`, vì chữ đó nằm ở giữa và viết thường.
::::

## Khi phỏng vấn hỏi

:::interview[Câu SELECT không có ORDER BY trả về theo thứ tự nào?]{level=junior}
**Không có thứ tự nào được đảm bảo.**

Database được chọn cách đọc bảng nhanh nhất và trả dòng theo thứ tự nó gặp. Thứ tự đó đổi khi dữ liệu bị sửa, khi có thêm index (mục lục để tra nhanh), hay khi bảng lớn lên. Cần chia trang hay lấy "mới nhất" thì ghi `ORDER BY`, kèm một cột không trùng ở cuối.
:::
