---
title: Nối bảng bằng JOIN
goal: Lấy dữ liệu nằm ở hai bảng trong một câu, và hiểu máy ghép từng dòng ra sao.
minutes: 15
---

Lan ghi tên nhóm vào từng khoản chi, gõ sai "Ăn uông" một lần là báo cáo có thêm một nhóm lạ. Vì vậy Sổ chi tiêu mẫu chỉ ghi tên nhóm một lần ở bảng `category`, còn khoản chi giữ `category_id`, tức là `id` của nhóm. Muốn xem khoản chi kèm tên nhóm, bạn phải lấy dữ liệu từ cả hai bảng.

## Cú pháp JOIN và điều kiện ON

**`JOIN` nêu bảng cần ghép thêm, `ON` nêu điều kiện để hai dòng đi với nhau.**

Đây là các khoản chi từ ngày 7 tới 12/12. `BETWEEN a AND b` tính cả hai đầu:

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

Nhóm 3 là nhóm gì? `JOIN` tra tên cho mọi dòng trong một câu SQL:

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

| Trong câu lệnh | Nghĩa |
| --- | --- |
| `JOIN category c` | Ghép thêm bảng `category` |
| `ON c.id = e.category_id` | `id` của nhóm bằng con số khoản chi đang giữ |
| `e`, `c` | Tên ngắn (alias) của hai bảng. Đã đặt thì phải dùng, viết `expense.note` sẽ bị báo lỗi |

Trước khi ghép có bốn dòng, sau khi ghép còn ba. Khoản "Mừng cưới" không có trong kết quả.

## Cách INNER JOIN ghép từng cặp dòng

**Mỗi cặp dòng khớp điều kiện `ON` cho ra một dòng, dòng không có cặp thì bị bỏ.**

`JOIN` viết một mình là cách viết tắt của `INNER JOIN`. Ghép thử bằng tay:

| Khoản chi | `category_id` | Nhóm tìm được | Kết quả |
| --- | --- | --- | --- |
| Cà phê sáng | 1 | Ăn uống | Một dòng |
| Tiền điện | 3 | Nhà ở | Một dòng |
| Mừng cưới | Để trống | Không có | Không có dòng nào |
| Gửi xe | 2 | Đi lại | Một dòng |

Nhóm ăn uống có năm khoản chi thì tên nó hiện trong năm dòng. Nhóm chưa có khoản nào thì không hiện. Muốn giữ cả dòng không có cặp, bạn cần `LEFT JOIN` ở bài sau. Hai bảng gốc vẫn y nguyên.

PostgreSQL thường không dò cả `category` cho từng khoản chi. Một cách hay dùng là đọc `category` một lần vào bảng băm (hash table, thứ nằm bên trong `HashMap`) theo `id`, rồi tra ra ngay. Cách nào cũng ra cùng những dòng đó.

## Lỗi sai điều kiện ON và lỗi ambiguous column

**Điều kiện `ON` sai về ý nghĩa thì câu lệnh vẫn chạy và cho kết quả sai, không có lỗi nào hiện ra.**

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

Tiền phòng bị xếp vào ăn uống, vì câu này so `id` của khoản chi với `id` của nhóm, trong khi phải so `category_id`. Hai cột đều là số nên PostgreSQL không báo lỗi.

"Đổ xăng" ra đúng nhóm chỉ do trùng hợp. Viết xong một câu `JOIN`, hãy kiểm tra vài dòng bạn biết chắc đáp án.

Khi tên cột không rõ thuộc bảng nào, PostgreSQL mới báo lỗi:

```sql fails
SELECT id, note, name
FROM expense
JOIN category ON category.id = expense.category_id;
```

```output
ERROR:  column reference "id" is ambiguous
```

`ambiguous` nghĩa là hiểu được hai cách: cả hai bảng đều có cột `id`. Khi đã ghép bảng, hãy ghi tên bảng hoặc alias trước mọi cột, như `e.id`, `c.name`. Làm vậy thì sau này bảng kia có thêm cột cùng tên, câu của bạn vẫn chạy.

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
