---
title: Thêm, sửa, xoá
goal: Thay đổi dữ liệu bằng INSERT, UPDATE, DELETE mà không lỡ tay sửa cả bảng.
minutes: 14
---

Tô phở sáng nay 50.000 đồng, bạn gõ thiếu một số 0 thành 5.000. Sửa lại chỉ mất một câu lệnh. Nhưng câu lệnh đó mà thiếu phần đuôi thì mọi khoản chi trong bảng cùng bị đổi, và PostgreSQL sẽ không hỏi lại bạn có chắc không.

## Ghi vào, sửa lại, bỏ đi

Đầu tiên ghi tô phở gõ nhầm đó, cùng một vé xem phim. `INSERT` thêm được nhiều dòng trong một câu:

```sql run
INSERT INTO expense (category_id, spent_on, note, amount)
VALUES (1, '2026-12-23', 'Phở bò', 5000),
       (4, '2026-12-23', 'Vé xem phim', 95000)
RETURNING id, note, amount;
```

```output
 id |    note     | amount
----+-------------+--------
 15 | Phở bò      |   5000
 16 | Vé xem phim |  95000

INSERT 0 2
```

`RETURNING` trả về những dòng vừa thêm, nhờ đó bạn biết ngay tô phở mang số 15. Còn `INSERT 0 2` là lời báo đã thêm 2 dòng. Số 0 đứng trước còn sót lại từ những bản PostgreSQL rất cũ, bạn bỏ qua.

Giờ sửa giá tô phở bằng `UPDATE`, và bỏ vé xem phim bằng `DELETE`, vì cuối cùng không đi:

```sql run
UPDATE expense
SET amount = 50000
WHERE id = 15
RETURNING id, note, amount;

DELETE FROM expense
WHERE id = 16;
```

```output
 id |  note  | amount
----+--------+--------
 15 | Phở bò |  50000

UPDATE 1
DELETE 1
```

`WHERE` ở đây y như trong `SELECT`: dòng nào thoả điều kiện thì dòng đó bị đụng tới. Nó giống ô "gửi tới" của một tin nhắn, chỉ khác là bỏ trống ô này thì tin gửi cho tất cả.

`UPDATE 1` và `DELETE 1` là số dòng vừa đổi. Bạn định sửa một dòng, máy báo 1, vậy là khớp.

Muốn sửa hai cột một lúc thì ngăn chúng bằng dấu phẩy. Nhiều người viết `AND` theo phản xạ:

```sql fails
UPDATE expense
SET note = 'Phở gà' AND amount = 45000
WHERE id = 15;
```

```output
ERROR:  invalid input syntax for type boolean: "Phở gà"
```

`AND` nối hai điều kiện đúng sai, nên máy cố hiểu `'Phở gà'` là đúng hay sai và chịu thua. Viết `SET note = 'Phở gà', amount = 45000` là được.

## Xem trước khi sửa

Rạp phim tăng giá, bạn muốn cộng 5.000 đồng vào mọi khoản giải trí (nhóm 4). Lần này sửa nhiều dòng, nên hãy chạy `SELECT` với đúng cái `WHERE` đó trước, xem có phải những dòng mình định sửa không. Rồi mới thay phần đầu bằng `UPDATE`:

```sql run
SELECT id, note, amount FROM expense WHERE category_id = 4 ORDER BY id;
UPDATE expense SET amount = amount + 5000 WHERE category_id = 4;
SELECT id, note, amount FROM expense WHERE category_id = 4 ORDER BY id;
```

```output
 id |    note     | amount
----+-------------+--------
  5 | Vé xem phim |  95000
 12 | Hát karaoke | 250000

UPDATE 2
 id |    note     | amount
----+-------------+--------
  5 | Vé xem phim | 100000
 12 | Hát karaoke | 255000
```

Trước khi sửa hiện ra hai dòng, sửa xong máy cũng báo 2.

Mỗi dòng ra một số riêng, vì vế phải của `SET` được tính từ giá trị cũ của chính dòng đó: 95.000 thành 100.000, 250.000 thành 255.000. Tính xong máy còn kiểm tra các luật của bảng, như `amount > 0`, rồi mới ghi.

## Quên WHERE

Đây là câu ở đầu bài, bản thiếu đuôi:

```sql run
UPDATE expense SET amount = 50000;

SELECT id, note, amount FROM expense ORDER BY id LIMIT 3;
```

```output
UPDATE 15
 id |        note         | amount
----+---------------------+--------
  1 | Tiền phòng tháng 12 |  50000
  2 | Đổ xăng             |  50000
  3 | Phở bò              |  50000
```

`UPDATE 15`. Tiền phòng giờ cũng 50.000 đồng, và không có một lời cảnh báo nào, vì với máy đây là một câu hoàn toàn hợp lệ. `DELETE FROM expense;` cũng thế, nó xoá sạch bảng.

Khi chỉ định sửa một dòng, hãy lọc theo `id`. Tháng này bạn đã ăn hai tô phở bò, lọc theo `note = 'Phở bò'` thì cả hai cùng bị sửa.

Lấy lại số cũ được không? Thật ra nó còn nằm trên đĩa thêm một lúc. PostgreSQL không ghi đè lên chỗ cũ mà ghi một bản mới của dòng, rồi đánh dấu bản cũ là hết hạn. Nhờ vậy ai đang đọc dở vẫn đọc tiếp bản cũ, khỏi phải chờ bạn. `DELETE` cũng chỉ đánh dấu hết hạn. Một việc chạy nền tên là `VACUUM` sẽ dọn các bản hết hạn để lấy chỗ dùng lại.

Nhưng SQL không có câu lệnh nào gọi bản cũ về. Câu lệnh đã xong thì chỉ còn cách khôi phục từ bản sao lưu. Muốn kịp đổi ý trước lúc "xong" thì cần transaction, vài bài nữa bạn sẽ học.

## Tự làm

Giảm giá 10% cho riêng nhóm phụ kiện của cửa hàng. Chạy `SELECT` với `WHERE` của bạn trước khi viết `UPDATE`. Trang luyện tập tạo lại dữ liệu mẫu ở mỗi lần chạy, nên cứ thử thoải mái.

## Tự kiểm tra

::::deep[Bạn chạy một câu UPDATE và nhận `UPDATE 0`. Nghĩa là gì?]
Câu lệnh đúng nhưng không có dòng nào thoả `WHERE`, nên không có gì đổi. PostgreSQL không coi đó là lỗi, bạn phải tự để ý.
::::

::::deep[Chạy `UPDATE expense SET amount = amount + 5000 WHERE id = 15;` hai lần thì sao? Còn `SET amount = 50000`?]
Câu đầu cộng thêm 5.000 mỗi lần chạy, nên khoản chi tăng 10.000. Câu sau chạy bao nhiêu lần cũng ra 50.000. Vì thế khi không chắc câu trước đã chạy chưa, hãy `SELECT` xem trước đã.
::::

::::deep[Vì sao chạy `SELECT` với cùng `WHERE` trước khi `DELETE`?]
`SELECT` chỉ đọc nên sai cũng không mất gì. Nó cho bạn thấy đúng những dòng sắp biến mất và có bao nhiêu dòng.
::::

## Khi phỏng vấn hỏi

:::interview[Làm sao tránh lỡ tay UPDATE cả bảng trên database thật?]{level=junior}
**Chạy SELECT với cùng WHERE trước, đếm số dòng, rồi mới UPDATE trong một transaction.**

Transaction (có bài riêng ở phía sau) cho phép rút lại trước khi chốt: số dòng máy báo khác số đã đếm thì `ROLLBACK`, tức là bỏ thay đổi. Lọc theo khoá chính khi chỉ sửa một dòng. Ở nơi làm việc nghiêm túc, câu lệnh như vậy còn được người khác đọc lại trước khi chạy.
:::
