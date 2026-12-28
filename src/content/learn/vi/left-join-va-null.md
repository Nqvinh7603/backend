---
title: LEFT JOIN và NULL
goal: Giữ lại những dòng không có cặp, và lọc đúng những ô còn trống.
minutes: 16
---

Bài trước, khoản "Mừng cưới" 500.000 đồng không có trong kết quả vì chưa được xếp nhóm. Nếu cộng tiền từ câu đó, bạn sẽ tưởng tháng này mình tiêu ít hơn nửa triệu. PostgreSQL không báo lỗi, vì `JOIN` chỉ trả về những dòng ghép được với bảng kia.

## LEFT JOIN giữ đủ dòng của bảng bên trái

Muốn giữ cả khoản chưa xếp nhóm, thêm chữ `LEFT` trước `JOIN`:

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

`LEFT JOIN` giữ lại mọi dòng của bảng bên trái, tức là bảng viết trước chữ `LEFT JOIN`, ở đây là `expense`. Dòng nào không ghép được với dòng nào của bảng bên phải thì các cột lấy từ bảng bên phải để trống.

Ô trống đó có tên là NULL. Cột `label` thay ô trống bằng chữ "Chưa xếp nhóm" nhờ hàm `COALESCE(a, b)`, hàm này trả về giá trị đầu tiên không NULL.

## So sánh với NULL phải dùng IS NULL

Giờ tìm mọi khoản chưa xếp nhóm. Câu đầu dùng dấu `=` như khi so với số và bị sai, câu sau dùng `IS NULL` mới đúng:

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

Câu đầu không ra dòng nào. NULL nghĩa là không biết, hoặc không có. Nó khác số 0, cũng khác chuỗi rỗng. So sánh một giá trị với NULL thì kết quả cũng là NULL:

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

`t` là đúng, ô trống là NULL. Hai giá trị đều chưa biết thì không thể khẳng định chúng bằng nhau, nên `NULL = NULL` cũng không ra đúng. 100 cộng với một số không biết thì vẫn không biết. Vì vậy SQL có phép riêng để kiểm tra ô trống: `IS NULL` và `IS NOT NULL`.

`WHERE` chỉ giữ dòng có điều kiện đúng. Dòng có điều kiện sai hoặc NULL đều bị bỏ. Vì vậy `category_id <> 1` (khác 1) cũng bỏ luôn hai khoản chưa xếp nhóm, muốn giữ chúng phải thêm `OR category_id IS NULL`.

## LEFT JOIN và IS NULL tìm dòng không có cặp

Giờ tìm nhóm chi chưa có khoản nào. Đặt `category` bên trái để mọi nhóm đều có trong kết quả ghép, rồi chỉ giữ những nhóm không ghép được khoản chi nào:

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

Câu này kiểm tra cột `e.id` vì nó là khoá chính (primary key), cột định danh từng dòng và không bao giờ NULL ở một khoản chi có thật. Nếu `e.id` là NULL thì chắc chắn nhóm đó không ghép được với khoản chi nào.

## Điều kiện ở WHERE làm mất dòng của LEFT JOIN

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

Chỉ còn hai nhóm, dù đã viết `LEFT JOIN`. Có thể hiểu PostgreSQL xử lý câu này theo hai bước. Bước một là ghép bảng: nhóm "Sức khoẻ" không có cặp nên được giữ lại, với `e.spent_on` là NULL. Bước hai là lọc bằng `WHERE`: so NULL với ngày 5/12 ra NULL, nên nhóm này bị bỏ. Nhóm "Đi lại" và "Nhà ở" chỉ ghép được với khoản của ngày khác, nên cũng bị bỏ.

Điều kiện này phải được xét ngay lúc ghép bảng, nên đặt nó trong `ON`:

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

Kết quả có đủ năm nhóm. Khi một câu `LEFT JOIN` ra ít dòng hơn bạn nghĩ, hãy tìm trong `WHERE` xem có cột nào của bảng bên phải không.

## Tự làm

Tìm người đã đăng ký mà chưa đặt đơn nào. Trước khi viết, xác định bảng nào phải giữ đủ dòng và đặt bảng đó bên trái.

## Tự kiểm tra

::::deep[Vì sao tìm "không ghép được" thì nên kiểm tra khoá chính của bảng bên phải, không phải cột `note`?]
`note` có thể trống ở một khoản chi có thật, nên bạn không phân biệt được "không có khoản chi" với "có mà không ghi chú". Khoá chính không bao giờ trống trong dòng có thật.
::::

::::deep[Bảng có 14 khoản chi, 2 khoản chưa xếp nhóm. `expense LEFT JOIN category` ra mấy dòng, còn `JOIN` ra mấy dòng?]
14 và 12. Mỗi khoản chi có nhiều nhất một nhóm nên không dòng nào bị lặp. `LEFT JOIN` giữ thêm 2 dòng không có cặp.
::::

::::deep[Chuyện gì xảy ra nếu dùng `COALESCE(amount, 0)` cho một khoản chưa biết số tiền?]
Báo cáo sẽ coi "chưa biết" là "không tốn đồng nào". Tổng tiền vẫn tính ra được nhưng sai ý nghĩa. Chỉ thay NULL khi giá trị thay thế thật sự đúng với câu hỏi.
::::

## Khi phỏng vấn hỏi

:::interview[Với LEFT JOIN, đặt điều kiện ở ON khác gì ở WHERE?]{level=junior}
**Điều kiện ở `ON` quyết định dòng nào được ghép. Điều kiện ở `WHERE` lọc kết quả sau khi đã ghép.**

Lọc cột của bảng bên phải trong `WHERE` sẽ loại các dòng được điền NULL, nên `LEFT JOIN` cho kết quả như `INNER JOIN`. Ngoại lệ là `IS NULL`, dùng để tìm đúng những dòng không có cặp.
:::
