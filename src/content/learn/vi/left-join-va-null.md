---
title: LEFT JOIN và NULL
goal: Giữ lại những dòng không có cặp, và lọc đúng những ô còn trống.
minutes: 16
---

Bài trước, khoản "Mừng cưới" 500.000 đồng biến mất khỏi kết quả vì chưa được xếp nhóm. Cộng tiền từ câu đó, bạn sẽ thấy tháng này mình tiêu ít hơn thật. Không có lỗi nào hiện ra để báo cho bạn biết.

## Nói dễ hiểu

Ô trống trong bảng mang tên **NULL**, nghĩa là **không biết** hoặc **không có**. NULL không phải số 0, cũng không phải chuỗi rỗng. Ghi chú NULL là "không ai ghi gì".

`LEFT JOIN` giống `JOIN`, thêm một lời hứa: **mọi dòng của bảng bên trái đều có mặt**. Dòng nào không tìm được cặp thì các cột của bảng bên phải được điền NULL.

Giống điểm danh theo danh sách lớp: bạn vắng mặt vẫn có tên trên giấy, chỉ là ô bên cạnh để trống.

## Viết thử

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

"Mừng cưới" đã trở lại. `COALESCE(a, b)` lấy giá trị đầu tiên không NULL, nên hợp để thay ô trống bằng một chữ dễ đọc.

Đổi bảng đứng bên trái thì câu hỏi cũng đổi. Nhóm nào chưa có khoản chi nào?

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

`e.id` là khoá chính nên khoản chi có thật không bao giờ trống ở cột này. Nó trống chỉ khi `LEFT JOIN` không ghép được gì.

## Bên trong máy

NULL là "không biết", nên so với nó cũng ra "không biết":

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

`t` là đúng (true), ô trống là NULL. Hai người đều không rõ tuổi thì có bằng tuổi nhau không? Không ai trả lời được, nên `NULL = NULL` không phải là đúng. Cộng 100 với một số không biết cũng ra không biết. Muốn hỏi "ô này có trống không", SQL có phép riêng: `IS NULL` và `IS NOT NULL`.

`WHERE` chỉ giữ dòng có điều kiện **đúng**. "Sai" bị bỏ, "không biết" cũng bị bỏ. Đó là lý do nhiều dòng biến mất mà không có lỗi.

Kết quả của câu có `LEFT JOIN` được tính như theo hai bước, và thứ tự này quan trọng:

1. Với mỗi dòng bên trái, tìm các dòng bên phải làm `ON` đúng. Không có dòng nào thì điền NULL.
2. **Sau đó** `WHERE` mới lọc trên các dòng đã ghép.

## Chỗ hay sai

**Viết `= NULL`.** Tìm khoản chi chưa xếp nhóm:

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

Câu đầu ra 0 dòng: điều kiện luôn là "không biết". Phép khác cũng vậy: `category_id <> 1` bỏ luôn hai khoản chưa xếp nhóm. Muốn giữ chúng thì thêm `OR category_id IS NULL`.

**Lọc bảng bên phải trong `WHERE`.** Bạn muốn xem đủ các nhóm, kèm khoản chi của ngày 5/12 nếu có:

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

Chỉ còn hai nhóm. Nhóm "Sức khoẻ" được giữ ở bước 1 với `e.spent_on` là NULL, rồi bị `WHERE` bỏ ở bước 2. `LEFT JOIN` coi như thành `JOIN` thường. Đưa điều kiện vào `ON` để nó tham gia lúc ghép:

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
