---
title: Thêm, sửa, xoá
goal: Thay đổi dữ liệu bằng INSERT, UPDATE, DELETE mà không lỡ tay sửa cả bảng.
minutes: 14
---

Bạn gõ nhầm tô phở 50.000 đồng thành 5.000 đồng và muốn sửa lại. Câu lệnh sửa chỉ có một dòng. Thiếu một phần nhỏ ở cuối, nó đổi luôn mọi khoản chi trong bảng, và PostgreSQL không hỏi lại.

## Nói dễ hiểu

Có ba câu lệnh đổi dữ liệu:

- `INSERT` **thêm** dòng mới.
- `UPDATE` **sửa** dòng đang có.
- `DELETE` **xoá** dòng.

`UPDATE` và `DELETE` dùng `WHERE` y như `SELECT`: điều kiện đúng ở dòng nào thì dòng đó bị đổi. `WHERE` giống phần "gửi tới" của một tin nhắn. Bỏ trống phần đó ở đây nghĩa là gửi cho tất cả.

## Viết thử

Thêm hai khoản chi trong một câu:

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

`RETURNING` trả về các dòng vừa đổi. Nhờ nó bạn biết ngay `id` mới là 15 mà không phải hỏi lại. Dòng `INSERT 0 2` là lời báo: thêm 2 dòng. Số 0 đứng trước còn lại từ những bản PostgreSQL rất cũ, bạn bỏ qua được.

Sửa giá tô phở, xoá vé xem phim:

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

`UPDATE 1` và `DELETE 1` cho biết mỗi câu đụng tới 1 dòng. Hãy tập nhìn con số này sau mỗi lần chạy.

**Thói quen giữ an toàn**: viết `SELECT` trước, thấy đúng những dòng cần đổi rồi mới thay phần đầu bằng `UPDATE` hoặc `DELETE`, giữ nguyên `WHERE`.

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

Hai dòng hiện ra trước, hai dòng được sửa sau. Khớp nhau là yên tâm.

## Bên trong máy

Với câu `UPDATE` vừa rồi, máy làm như sau:

1. Tìm các dòng thoả `WHERE`. Không có `WHERE` thì dòng nào cũng thoả.
2. Với mỗi dòng, tính vế phải của `SET` bằng **giá trị cũ của chính dòng đó**. Vì vậy `amount + 5000` cho mỗi dòng một kết quả riêng.
3. Kiểm tra các luật của bảng, như `amount > 0`.
4. Ghi một **bản mới** của dòng và đánh dấu bản cũ là hết hạn.

PostgreSQL không ghi đè lên chỗ cũ. Ai đang đọc dở vẫn thấy bản cũ, không phải chờ bạn sửa xong. `DELETE` cũng vậy: dòng bị đánh dấu hết hạn, chỗ trống được một việc chạy nền tên là `VACUUM` dọn sau để dùng lại.

Bản cũ còn nằm đó một lúc, nhưng SQL không có câu lệnh nào lấy nó lại. Câu lệnh đã xong là xong. Cách để kịp đổi ý trước khi "xong" nằm ở bài Transaction.

## Chỗ hay sai

**Dùng `AND` để sửa hai cột.** Trong `SET`, các cột cách nhau bằng dấu phẩy:

```sql fails
UPDATE expense
SET note = 'Phở gà' AND amount = 45000
WHERE id = 15;
```

```output
ERROR:  invalid input syntax for type boolean: "Phở gà"
```

`AND` nối hai điều kiện đúng sai, nên máy cố hiểu `'Phở gà'` là đúng hay sai, và không được. Viết `SET note = 'Phở gà', amount = 45000`.

**Quên `WHERE`.** Câu này chạy êm, không một lời cảnh báo:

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

`UPDATE 15`: tiền phòng giờ cũng là 50.000 đồng. Muốn lấy lại số cũ chỉ còn cách khôi phục từ bản sao lưu. `DELETE FROM expense;` cũng vậy, nó xoá sạch mọi dòng. Khi sửa một dòng cụ thể, hãy lọc theo `id`, vì `note = 'Phở bò'` có thể khớp nhiều dòng.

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
