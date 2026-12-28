---
title: LEFT JOIN và NULL
goal: Giữ lại những dòng không có cặp, và lọc đúng những ô còn trống.
minutes: 16
---

Bài trước, khoản "Mừng cưới" 500.000 đồng rơi khỏi kết quả vì chưa được xếp nhóm. Nếu cộng tiền từ câu đó, bạn sẽ tưởng tháng này mình tiêu ít hơn nửa triệu. Máy không báo lỗi gì, vì `JOIN` vẫn làm đúng việc của nó.

## Giữ đủ dòng bên trái

Thêm một chữ `LEFT`:

```sql run
SELECT e.note, c.name AS category,
       COALESCE(c.name, 'Chưa xếp nhóm') AS label
FROM expense e
LEFT JOIN category c ON c.id = e.category_id
WHERE e.spent_on BETWEEN '2026-12-07' AND '2026-12-12'
ORDER BY e.spent_on;
```

```output
      note       | category |     label
-----------------+----------+---------------
 Cà phê sáng     | Ăn uống  | Ăn uống
 Tiền điện       | Nhà ở    | Nhà ở
 Mừng cưới       |          | Chưa xếp nhóm
 Gửi xe tháng 12 | Đi lại   | Đi lại
```

`LEFT JOIN` hứa thêm một điều: mọi dòng của bảng đứng bên trái, ở đây là `expense`, đều có mặt. Dòng nào không tìm được cặp thì các cột lấy từ bảng bên phải để trống. Giống điểm danh theo danh sách lớp, ai vắng vẫn còn tên trên giấy.

Ô trống đó có tên là NULL. Cột `label` cho người xem một chữ dễ đọc hơn nhờ `COALESCE(a, b)`, nó lấy giá trị đầu tiên không NULL.

## Ô trống nghĩa là không biết

Giờ tìm mọi khoản chưa xếp nhóm. Câu đầu là cách ai cũng viết lần đầu, câu sau mới đúng:

```sql run
SELECT id, note FROM expense WHERE category_id = NULL;
SELECT id, note FROM expense WHERE category_id IS NULL ORDER BY id;
```

```output
 id | note
----+------

 id |      note
----+----------------
  8 | Mừng cưới
 14 | Quà Giáng sinh
```

Câu đầu không ra dòng nào. NULL nghĩa là không biết, hoặc không có. Nó khác số 0, cũng khác chuỗi rỗng. So một thứ với "không biết" thì câu trả lời cũng là không biết:

```sql run
SELECT 1 = 1 AS a,
       1 = NULL AS b,
       NULL = NULL AS c,
       NULL IS NULL AS d,
       100 + NULL AS e;
```

```output
 a | b | c | d | e
---+---+---+---+---
 t |   |   | t |
```

`t` là đúng, ô trống là NULL. Bạn không rõ tuổi của hai người lạ, hỏi họ có bằng tuổi nhau không thì đành chịu, nên `NULL = NULL` cũng không ra đúng. 100 cộng với một số không biết thì vẫn không biết. Vì vậy SQL có phép riêng để hỏi ô trống: `IS NULL` và `IS NOT NULL`.

`WHERE` chỉ giữ dòng có điều kiện đúng. Sai thì bỏ, không biết cũng bỏ. Nhớ điều này khi viết `category_id <> 1`: hai khoản chưa xếp nhóm cũng biến mất, muốn giữ phải thêm `OR category_id IS NULL`.

## Nhóm nào chưa tiêu đồng nào

Đổi bảng đứng bên trái thì câu hỏi cũng đổi. Đặt `category` bên trái, mọi nhóm đều có mặt, rồi chỉ giữ những nhóm không ghép được khoản chi nào:

```sql run
SELECT c.name
FROM category c
LEFT JOIN expense e ON e.category_id = c.id
WHERE e.id IS NULL;
```

```output
   name
----------
 Sức khoẻ
```

Câu này kiểm tra cột `e.id` vì nó là khoá chính, khoản chi có thật không bao giờ trống ở đây. Nó trống thì chỉ có một lý do là không ghép được gì.

## Điều kiện đặt nhầm chỗ

Lan muốn xem đủ năm nhóm, nhóm nào có khoản chi ngày 5/12 thì ghi kèm:

```sql run
SELECT c.name, e.note
FROM category c
LEFT JOIN expense e ON e.category_id = c.id
WHERE e.spent_on = '2026-12-05'
ORDER BY c.id;
```

```output
   name   |       note
----------+------------------
 Ăn uống  | Đi chợ cuối tuần
 Giải trí | Vé xem phim
```

Chỉ còn hai nhóm, dù đã viết `LEFT JOIN`. Máy tính câu này như theo hai bước. Bước một ghép: nhóm "Sức khoẻ" không có cặp nên được giữ lại, với `e.spent_on` là NULL. Bước hai mới tới `WHERE`, hỏi NULL có bằng ngày 5/12 không, câu trả lời là không biết, và nhóm này bị bỏ. Nhóm "Đi lại" và "Nhà ở" chỉ ghép được với khoản của ngày khác, nên cũng bị bỏ.

Điều kiện này cần có mặt ngay lúc ghép, nên nó thuộc về `ON`:

```sql run
SELECT c.name, e.note
FROM category c
LEFT JOIN expense e ON e.category_id = c.id
                   AND e.spent_on = '2026-12-05'
ORDER BY c.id;
```

```output
   name   |       note
----------+------------------
 Ăn uống  | Đi chợ cuối tuần
 Đi lại   |
 Nhà ở    |
 Giải trí | Vé xem phim
 Sức khoẻ |
```

Đủ năm nhóm. Khi một câu `LEFT JOIN` ra ít dòng hơn bạn nghĩ, hãy tìm trong `WHERE` xem có cột nào của bảng bên phải không.

## Tự làm

Tìm người đã đăng ký mà chưa đặt đơn nào. Trước khi viết, tự hỏi: bảng nào phải giữ đủ dòng? Bảng đó đứng bên trái.

## Tự kiểm tra

::::deep[Vì sao tìm "không ghép được" thì nên kiểm tra khoá chính của bảng bên phải, không phải cột `note`?]
`note` có thể trống ở một khoản chi có thật, nên bạn không phân biệt được "không có khoản chi" với "có mà không ghi chú". Khoá chính không bao giờ trống trong dòng có thật.
::::

::::deep[Bảng có 14 khoản chi, 2 khoản chưa xếp nhóm. `expense LEFT JOIN category` ra mấy dòng, còn `JOIN` ra mấy dòng?]
14 và 12. Mỗi khoản chi có nhiều nhất một nhóm nên không dòng nào bị lặp. `LEFT JOIN` giữ thêm 2 dòng không có cặp.
::::

::::deep[Chuyện gì xảy ra nếu dùng `COALESCE(amount, 0)` cho một khoản chưa biết số tiền?]
Báo cáo sẽ coi "chưa biết" là "không tốn đồng nào". Số ra đẹp nhưng sai nghĩa. Chỉ thay NULL khi giá trị thay thế thật sự đúng với câu hỏi.
::::

## Khi phỏng vấn hỏi

:::interview[Với LEFT JOIN, đặt điều kiện ở ON khác gì ở WHERE?]{level=junior}
**Điều kiện ở `ON` quyết định dòng nào được ghép. Điều kiện ở `WHERE` lọc kết quả sau khi đã ghép.**

Lọc cột của bảng bên phải trong `WHERE` sẽ loại các dòng được điền NULL, nên `LEFT JOIN` cho kết quả như `INNER JOIN`. Ngoại lệ là `IS NULL`, dùng để tìm đúng những dòng không có cặp.
:::
