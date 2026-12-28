---
title: Thêm, sửa, xoá
goal: Thay đổi dữ liệu bằng INSERT, UPDATE, DELETE mà không lỡ tay sửa cả bảng.
minutes: 14
---

Tô phở sáng nay 50.000 đồng, bạn gõ thiếu một số 0 thành 5.000. Sửa lại chỉ mất một câu lệnh. Nhưng nếu câu lệnh đó thiếu phần `WHERE` ở cuối thì mọi khoản chi trong bảng cùng bị đổi, và PostgreSQL sẽ không hỏi lại bạn có chắc không.

## Thêm, sửa, xoá dòng bằng INSERT, UPDATE, DELETE

Đầu tiên thêm khoản chi gõ nhầm đó, cùng một vé xem phim. `INSERT` thêm được nhiều dòng trong một câu:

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

`RETURNING` trả về những dòng vừa thêm, nhờ đó bạn biết ngay tô phở có `id` là 15. Còn `INSERT 0 2` báo đã thêm 2 dòng. Số 0 đứng trước còn sót lại từ những bản PostgreSQL rất cũ, bạn bỏ qua.

Giờ sửa giá tô phở bằng `UPDATE`, và xoá vé xem phim bằng `DELETE`, vì cuối cùng bạn không đi xem:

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

`WHERE` ở đây hoạt động y như trong `SELECT`: chỉ những dòng thoả điều kiện mới bị sửa hoặc xoá. Nếu không viết `WHERE`, câu lệnh áp dụng cho mọi dòng trong bảng.

`UPDATE 1` và `DELETE 1` cho biết số dòng vừa bị sửa và bị xoá. Bạn định sửa một dòng, PostgreSQL báo 1, vậy là đúng.

Muốn sửa hai cột một lúc thì ngăn chúng bằng dấu phẩy. Nhiều người viết nhầm thành `AND`:

```sql fails
UPDATE expense
SET note = 'Phở gà' AND amount = 45000
WHERE id = 15;
```

```output
ERROR:  invalid input syntax for type boolean: "Phở gà"
```

`AND` nối hai điều kiện đúng sai, nên PostgreSQL cố đổi `'Phở gà'` thành giá trị đúng hoặc sai và báo lỗi. Viết `SET note = 'Phở gà', amount = 45000` là được.

## Chạy SELECT với cùng WHERE trước khi UPDATE

Rạp phim tăng giá, bạn muốn cộng 5.000 đồng vào mọi khoản giải trí (nhóm 4). Lần này sửa nhiều dòng, nên hãy chạy `SELECT` với đúng điều kiện `WHERE` đó trước, xem có phải những dòng mình định sửa không. Sau đó giữ nguyên `WHERE` và viết câu `UPDATE`:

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

`SELECT` trước khi sửa hiện ra hai dòng, và `UPDATE 2` cho biết đúng hai dòng đã được sửa.

Mỗi dòng ra một số riêng, vì vế phải của `SET` được tính từ giá trị cũ của chính dòng đó: 95.000 thành 100.000, 250.000 thành 255.000. Tính xong PostgreSQL còn kiểm tra các ràng buộc của bảng, như `amount > 0`, rồi mới ghi.

## Quên WHERE làm UPDATE sửa cả bảng

Đây là câu sửa giá ở đầu bài khi thiếu `WHERE`:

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

`UPDATE 15` nghĩa là cả 15 dòng đã bị sửa. Tiền phòng giờ cũng là 50.000 đồng. PostgreSQL không cảnh báo gì, vì đây là một câu lệnh hoàn toàn hợp lệ. `DELETE FROM expense;` cũng vậy, nó xoá mọi dòng trong bảng.

Khi chỉ định sửa một dòng, hãy lọc theo `id`. Tháng này bạn đã ăn hai tô phở bò, nên lọc theo `note = 'Phở bò'` thì cả hai dòng cùng bị sửa.

Số cũ thật ra còn nằm trên đĩa thêm một lúc. PostgreSQL không ghi đè lên chỗ cũ mà ghi một bản mới của dòng, rồi đánh dấu bản cũ là hết hạn. Nhờ vậy câu lệnh nào đang đọc dở vẫn đọc tiếp bản cũ, không phải chờ bạn sửa xong. `DELETE` cũng chỉ đánh dấu hết hạn. Một việc chạy nền tên là `VACUUM` sẽ dọn các bản hết hạn để dùng lại chỗ trống.

Nhưng SQL không có câu lệnh nào lấy lại bản cũ. Khi `UPDATE` đã chạy xong, bạn chỉ còn cách khôi phục từ bản sao lưu. Muốn huỷ được thay đổi trước khi nó được lưu hẳn thì cần transaction, vài bài nữa bạn sẽ học.

## Tự làm

Giảm giá 10% cho riêng nhóm phụ kiện của cửa hàng. Chạy `SELECT` với `WHERE` của bạn trước khi viết `UPDATE`. Trang luyện tập tạo lại dữ liệu mẫu ở mỗi lần chạy, nên cứ thử thoải mái.

## Tự kiểm tra

::::deep[Bạn chạy một câu UPDATE và nhận `UPDATE 0`. Nghĩa là gì?]
Câu lệnh đúng nhưng không có dòng nào thoả `WHERE`, nên không có gì đổi. PostgreSQL không coi đó là lỗi, bạn phải tự để ý.
::::

::::deep[Chạy `UPDATE expense SET amount = amount + 5000 WHERE id = 15;` hai lần thì sao? Còn `SET amount = 50000`?]
Câu đầu cộng thêm 5.000 mỗi lần chạy, nên khoản chi tăng 10.000. Câu sau chạy bao nhiêu lần cũng ra 50.000. Vì thế khi không chắc câu trước đã chạy chưa, hãy `SELECT` để xem giá trị hiện tại.
::::

::::deep[Vì sao chạy `SELECT` với cùng `WHERE` trước khi `DELETE`?]
`SELECT` chỉ đọc nên sai cũng không mất gì. Nó cho bạn thấy đúng những dòng sắp biến mất và có bao nhiêu dòng.
::::

## Khi phỏng vấn hỏi

:::interview[Làm sao tránh lỡ tay UPDATE cả bảng trên database thật?]{level=junior}
**Chạy SELECT với cùng WHERE trước, đếm số dòng, rồi mới UPDATE trong một transaction.**

Transaction (có bài riêng ở phía sau) cho phép huỷ thay đổi trước khi lưu hẳn: nếu số dòng PostgreSQL báo khác số đã đếm thì chạy `ROLLBACK` để huỷ. Lọc theo khoá chính khi chỉ sửa một dòng. Ở nhiều công ty, câu lệnh như vậy còn được người khác đọc lại trước khi chạy.
:::
