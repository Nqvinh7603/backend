---
title: Nối bảng bằng JOIN
goal: Lấy dữ liệu nằm ở hai bảng trong một câu, và hiểu máy ghép từng dòng ra sao.
minutes: 15
---

Giả sử mỗi khoản chi ghi luôn tên nhóm: "Ăn uống", "Ăn uống", "Ăn uông", "Ăn uống". Chữ thứ ba gõ thiếu dấu, thế là báo cáo có thêm một nhóm lạ. Muốn đổi "Ăn uống" thành "Ăn ngoài" thì phải sửa hàng trăm dòng, sót một dòng là số liệu lệch.

## Nói dễ hiểu

Cách chữa là ghi tên nhóm **một lần** ở bảng `category`. Mỗi khoản chi chỉ giữ con số `category_id`, tức là `id` của nhóm. Đổi tên nhóm thì sửa đúng một dòng.

Đổi lại, nhìn bảng `expense` bạn chỉ thấy số. `JOIN` **ghép dòng của hai bảng lại** theo một điều kiện, để con số thành cái tên.

Giống danh bạ điện thoại: nhật ký cuộc gọi giữ số máy, danh bạ giữ số và tên. Muốn biết ai gọi, bạn tra số đó trong danh bạ.

## Viết thử

Bốn khoản chi từ ngày 7 tới 12/12, chưa nối bảng:

```sql run
SELECT spent_on, note, category_id
FROM expense
WHERE spent_on BETWEEN '2026-12-07' AND '2026-12-12'
ORDER BY spent_on;
```

```output
  spent_on  |      note       | category_id
------------+-----------------+-------------
 2026-12-07 | Cà phê sáng     |           1
 2026-12-08 | Tiền điện       |           3
 2026-12-10 | Mừng cưới       |
 2026-12-12 | Gửi xe tháng 12 |           2
```

`BETWEEN a AND b` lấy từ `a` tới `b`, tính cả hai đầu. Giờ nối thêm bảng `category`:

```sql run
SELECT e.spent_on, e.note, c.name
FROM expense e
JOIN category c ON c.id = e.category_id
WHERE e.spent_on BETWEEN '2026-12-07' AND '2026-12-12'
ORDER BY e.spent_on;
```

```output
  spent_on  |      note       |  name
------------+-----------------+---------
 2026-12-07 | Cà phê sáng     | Ăn uống
 2026-12-08 | Tiền điện       | Nhà ở
 2026-12-12 | Gửi xe tháng 12 | Đi lại
```

- `expense e` đặt tên ngắn `e` cho bảng, để viết `e.note`. Đã đặt tên ngắn thì phải dùng nó: `expense.note` sẽ báo lỗi.
- `JOIN category c` là bảng muốn ghép thêm.
- `ON c.id = e.category_id` là điều kiện ghép: hai dòng đi với nhau khi `id` của nhóm bằng số mà khoản chi đang giữ.

Khoản "Mừng cưới" biến mất. Phần dưới cho thấy vì sao.

## Bên trong máy

Đi từng dòng của `expense`, với mỗi dòng tìm trong `category` những dòng làm điều kiện `ON` đúng:

| Khoản chi | Số đang giữ | Tìm thấy trong `category` | Kết quả |
| --- | --- | --- | --- |
| Cà phê sáng | 1 | `1, Ăn uống` | 1 dòng ghép |
| Tiền điện | 3 | `3, Nhà ở` | 1 dòng ghép |
| Mừng cưới | trống | không có | bỏ |
| Gửi xe tháng 12 | 2 | `2, Đi lại` | 1 dòng ghép |

Luật chỉ có vậy: **mỗi cặp dòng thoả điều kiện cho ra một dòng kết quả**. Từ đó suy ra ba điều:

- Dòng không có cặp thì không xuất hiện. Muốn giữ lại thì cần `LEFT JOIN`, là bài sau.
- Một nhóm có năm khoản chi sẽ góp mặt trong năm dòng kết quả.
- Kết quả là bảng tạm để trả cho bạn. Hai bảng gốc không đổi.

Máy có phải dò cả bảng `category` cho từng khoản chi không? Thường là không. Một cách PostgreSQL hay dùng giống hệt việc bạn làm với `Map` trong Java: đọc `category` một lần, bỏ vào một bảng băm (hash table, thứ nằm bên trong `HashMap`) theo `id`, rồi với mỗi khoản chi thì tra ra ngay. Nó tự chọn cách nhanh nhất theo cỡ hai bảng. Cách nào cũng ra cùng những dòng như nhau.

## Chỗ hay sai

**Ghép nhầm cột.** Câu này không báo lỗi, nhưng kết quả sai:

```sql run
SELECT e.note, c.name
FROM expense e
JOIN category c ON c.id = e.id
ORDER BY e.id
LIMIT 3;
```

```output
        note         |  name
---------------------+---------
 Tiền phòng tháng 12 | Ăn uống
 Đổ xăng             | Đi lại
 Phở bò              | Nhà ở
```

Tiền phòng thành ăn uống, phở thành nhà ở. Dòng "Đổ xăng" đúng chỉ do tình cờ. Máy đang so `id` của khoản chi với `id` của nhóm. Hai cột đều là số nên nó chấp nhận. Trước khi tin một câu `JOIN`, hãy lấy vài dòng bạn biết rõ đáp án và nhìn bằng mắt.

**Không ghi rõ cột của bảng nào.**

```sql fails
SELECT id, note, name
FROM expense
JOIN category ON category.id = expense.category_id;
```

```output
ERROR:  column reference "id" is ambiguous
```

`ambiguous` nghĩa là "có hai cách hiểu". Cả hai bảng đều có `id`, máy không đoán giúp bạn. Khi đã nối bảng, ghi tên bảng (hoặc tên ngắn của nó) trước **mọi** cột, kể cả cột chưa trùng, vì sau này nó có thể trùng.

## Tự làm

Lấy tên sản phẩm kèm tên nhóm hàng. Cả hai bảng đều có cột `name`, nên bạn cần đặt tên mới cho chúng bằng `AS`.

## Tự kiểm tra

::::deep[Bảng `category` có 5 nhóm nhưng kết quả JOIN với `expense` chỉ thấy 4 tên nhóm. Vì sao?]
Có một nhóm chưa có khoản chi nào nên không tạo được cặp nào. `JOIN` chỉ trả về các cặp khớp.
::::

::::deep[Đổi tên "Giải trí" thành "Vui chơi" trong `category` thì các khoản chi cũ hiện tên gì?]
Tên mới. Khoản chi chỉ giữ số 4, tên được tra ở `category` mỗi lần chạy câu `SELECT`.
::::

::::deep[Chuyện gì xảy ra nếu điều kiện ghép luôn đúng, ví dụ `ON true`?]
Mọi khoản chi ghép với mọi nhóm: 14 × 5 = 70 dòng. Thấy số dòng tăng vọt thì xem lại điều kiện `ON` đầu tiên.
::::

## Khi phỏng vấn hỏi

:::interview[INNER JOIN trả về những dòng nào?]{level=junior}
**Mỗi cặp dòng của hai bảng làm điều kiện ON đúng sẽ thành một dòng kết quả. Dòng không có cặp thì bị bỏ.**

`JOIN` viết một mình chính là `INNER JOIN`. Một dòng khớp nhiều dòng bên kia thì lặp lại nhiều lần, nên cộng tiền của dòng đó sau khi nối dễ bị cộng trùng.
:::
