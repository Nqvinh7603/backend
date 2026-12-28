---
title: Nối bảng bằng JOIN
goal: Lấy dữ liệu nằm ở hai bảng trong một câu, và hiểu máy ghép từng dòng ra sao.
minutes: 15
---

Lan ghi tên nhóm vào từng khoản chi: "Ăn uống", "Ăn uống", "Ăn uông", "Ăn uống". Chữ thứ ba thiếu dấu, thế là báo cáo có thêm một nhóm lạ. Hôm sau Lan muốn đổi "Ăn uống" thành "Ăn ngoài", phải sửa hàng trăm dòng, sót một dòng là số lại lệch.

Sổ chi tiêu mẫu tránh chuyện này bằng cách ghi tên nhóm một lần duy nhất, ở bảng `category`. Khoản chi chỉ giữ con số `category_id`, tức là `id` của nhóm. Đổi tên nhóm thì sửa đúng một dòng.

Đổi lại, khi mở bảng `expense` bạn chỉ thấy số của nhóm, không thấy tên. Muốn có tên, bạn phải lấy dữ liệu từ cả hai bảng.

## Cú pháp JOIN và điều kiện ON

Đây là các khoản chi từ ngày 7 tới 12/12. `BETWEEN a AND b` lấy từ `a` tới `b`, tính cả hai đầu:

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

Nhóm 3 là nhóm gì? Bạn phải sang bảng `category` tra. `JOIN` nối hai bảng lại và tra tên cho mọi dòng trong một câu SQL:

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

`JOIN category c` nói bảng muốn ghép thêm. `ON c.id = e.category_id` nói hai dòng nào đi với nhau: `id` của nhóm bằng con số khoản chi đang giữ.

Chữ `e` và `c` là tên ngắn (alias) đặt cho hai bảng, để khỏi viết dài. Đã đặt alias thì phải dùng nó, viết `expense.note` trong câu này sẽ bị báo lỗi.

Trước khi ghép có bốn dòng, sau khi ghép còn ba. Khoản "Mừng cưới" không có trong kết quả.

## Cách INNER JOIN ghép từng cặp dòng

`JOIN` viết một mình là cách viết tắt của `INNER JOIN`. Để hiểu nó ghép thế nào, bạn thử làm bằng tay: lấy từng khoản chi, tìm trong `category` những dòng làm điều kiện `ON` đúng.

Cà phê sáng giữ số 1, tìm được "Ăn uống", ra một dòng. Tiền điện giữ số 3, tìm được "Nhà ở", ra một dòng. Tới "Mừng cưới", ô `category_id` để trống nên không nhóm nào khớp, và không có cặp thì không có dòng nào được viết ra. Gửi xe giữ số 2, ra "Đi lại".

Luật của `JOIN` chỉ có vậy: mỗi cặp khớp nhau cho ra một dòng. Nhóm ăn uống có năm khoản chi thì tên nó sẽ hiện trong năm dòng. Nhóm chưa có khoản nào thì không hiện. Muốn giữ cả những dòng không có cặp, bạn cần `LEFT JOIN` ở bài sau. Kết quả chỉ là một bảng tạm trả về cho bạn, hai bảng gốc vẫn y nguyên.

Máy thường không dò cả `category` cho từng khoản chi như bạn vừa làm. Một cách PostgreSQL hay dùng là đọc `category` một lần, bỏ vào một bảng băm (hash table, thứ nằm bên trong `HashMap`) theo `id`, rồi mỗi khoản chi tra ra ngay. Nó tự chọn cách theo cỡ hai bảng, và cách nào cũng ra cùng những dòng đó.

## Lỗi sai điều kiện ON và lỗi ambiguous column

PostgreSQL ghép theo đúng điều kiện bạn viết. Điều kiện sai về ý nghĩa thì câu lệnh vẫn chạy, không có lỗi nào hiện ra:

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

Tiền phòng bị xếp vào ăn uống, phở bò bị xếp vào nhà ở. Câu này so `id` của khoản chi với `id` của nhóm, trong khi phải so `category_id`. Hai cột đều là số nên PostgreSQL so được và không báo lỗi. "Đổ xăng" ra đúng nhóm chỉ do trùng hợp, nên nhìn riêng dòng đó bạn sẽ tưởng câu lệnh đúng. Viết xong một câu `JOIN`, hãy kiểm tra vài dòng bạn biết chắc đáp án.

Còn khi tên cột không rõ thuộc bảng nào, PostgreSQL sẽ báo lỗi:

```sql fails
SELECT id, note, name
FROM expense
JOIN category ON category.id = expense.category_id;
```

```output
ERROR:  column reference "id" is ambiguous
```

`ambiguous` nghĩa là hiểu được hai cách. Cả hai bảng đều có cột `id`, và PostgreSQL không tự chọn thay bạn. Khi đã ghép bảng, hãy ghi tên bảng hoặc alias trước mọi cột, như `e.id`, `c.name`. Một cột hôm nay chỉ có ở một bảng, sau này bảng kia có thể được thêm cột cùng tên, và câu đang chạy tốt sẽ báo lỗi này.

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
