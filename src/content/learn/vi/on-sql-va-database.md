---
title: Ôn SQL và database
goal: Trả lời được tám câu hỏi SQL và database hay gặp, dựa vào những câu lệnh bạn đã chạy.
minutes: 30
---

Người phỏng vấn yêu cầu bạn viết một câu SQL: "Từ ngày 10/12, nhóm nào có ít hơn hai khoản chi, và hết bao nhiêu? Tính cả nhóm chưa chi gì." Phần khó là vừa viết vừa giải thích.

## Câu SQL có LEFT JOIN, GROUP BY và HAVING

**`LEFT JOIN` giữ cả nhóm chưa chi gì, với điều kiện ngày nằm ở `ON`. Lọc theo số khoản phải dùng `HAVING`.**

```sql run
SELECT c.name, count(e.id) AS times, coalesce(sum(e.amount), 0) AS total
FROM category c
LEFT JOIN expense e ON e.category_id = c.id AND e.spent_on >= '2026-12-10'
GROUP BY c.id, c.name
HAVING count(e.id) < 2
ORDER BY total DESC, c.name;
```

```output
   name   | times | total
----------+-------+--------
 Giải trí |     1 | 250000
 Nhà ở    |     0 |      0
 Sức khoẻ |     0 |      0
```

Che phần dưới lại, tự giải thích từng dòng trước.

- Đưa điều kiện ngày xuống `WHERE` thì các nhóm trống bị loại, vì ngày của chúng là NULL (không có giá trị).
- `count(e.id)` chỉ đếm dòng có khoản chi. `count(*)` đếm mọi dòng nên nhóm trống cũng ra 1.
- `coalesce` đổi tổng NULL thành 0.

`WHERE` khác `HAVING` và khác `ON` thế nào cũng hay được hỏi. Câu trả lời nằm ở thứ tự xử lý:

```text
FROM, JOIN → WHERE → GROUP BY → HAVING → SELECT → ORDER BY → LIMIT
```

`ON` được xét lúc ghép, `WHERE` lọc từng dòng sau khi ghép, `HAVING` lọc từng nhóm sau khi gom. Xem lại: [Gom nhóm](https://steelreed.com/learn/gom-nhom-group-by/), [LEFT JOIN và NULL](https://steelreed.com/learn/left-join-va-null/).

## Câu hỏi về thiết kế bảng, khoá ngoại và index

**Ràng buộc ở database luôn được kiểm tra. Index giúp đọc nhanh nhưng làm mỗi lần ghi tốn thêm việc.**

| Câu hỏi | Trả lời |
| --- | --- |
| Vì sao tách nhóm chi ra bảng riêng? | Tên nhóm chỉ lưu ở một chỗ, đổi tên chỉ sửa một dòng. ([Thiết kế bảng](https://steelreed.com/learn/thiet-ke-bang/)) |
| Java đã kiểm tra, sao vẫn cần khoá ngoại và `UNIQUE`? | Giữa lúc Java kiểm tra và lúc ghi, request khác có thể ghi trước. ([Tạo bảng](https://steelreed.com/learn/tao-bang/)) |
| Index làm truy vấn nhanh hơn bằng cách nào? | Giá trị được sắp xếp trong một cây (B-tree), nên chỉ đọc vài khối dữ liệu. Đổi lại, index tốn chỗ trên đĩa. ([Index](https://steelreed.com/learn/index/)) |
| Có index, sao vẫn đọc cả bảng? | Có thể bảng nhỏ, câu lấy quá nhiều dòng, hoặc cột bị bọc trong hàm như `lower(note)`. Chạy `EXPLAIN` để biết. |

Nghe "trang này chậm", đừng trả lời ngay "thêm index". Trang chạy 100 câu SQL nhỏ thì index không giải quyết được.

## Câu hỏi về transaction và hai người cùng sửa một dòng

**Transaction làm hết hoặc không làm gì, nhưng tự nó chưa đủ để ngăn hai người ghi đè số dư của nhau.**

| ACID | Nghĩa |
| --- | --- |
| Atomicity | Làm hết hoặc không làm gì |
| Consistency | Đúng các ràng buộc đã khai báo |
| Isolation | Không thấy phần chưa xong của nhau |
| Durability | Đã `COMMIT` thì không mất |

Hai người cùng trừ tiền một ví thì sao? Ở mức mặc định của PostgreSQL (Read Committed), hai transaction vẫn cùng đọc được số dư cũ. Nếu Java tính rồi ghi lại, một lần trừ có thể bị ghi đè, gọi là lost update.

- Cách sửa: để database tính trong một câu `UPDATE … SET balance = balance - 200000 WHERE … AND balance >= 200000`. Transaction sau phải chờ, rồi `WHERE` được xét lại với số dư mới.
- Cách khác: khoá dòng lúc đọc bằng `SELECT … FOR UPDATE`.

Xem lại: [Transaction](https://steelreed.com/learn/transaction/).

## Tự làm

1. Viết lại câu SQL đầu bài trên giấy, không nhìn, vừa viết vừa nói lý do từng dòng.
2. Mở [Luyện SQL](https://steelreed.com/practice/sql/), chọn ba bài về `JOIN` và `GROUP BY`. Vừa làm vừa nói: "em lấy từ bảng này, ghép bảng kia, lọc, rồi gom".
3. Lấy một câu truy vấn thật trong log của Sổ chi tiêu, thay mỗi dấu `?` bằng một giá trị, chạy `EXPLAIN` và giải thích từng dòng.
4. Làm thêm ở các chủ đề [SQL](https://steelreed.com/interview/sql-queries/), [Thiết kế dữ liệu](https://steelreed.com/interview/data-modeling/) và [Transaction](https://steelreed.com/interview/transactions/).

## Tự kiểm tra

::::deep[Đổi `count(e.id)` thành `count(*)` ở cả hai chỗ trong câu đầu bài. Kết quả đổi thế nào?]
Vẫn ba nhóm đó, vì 1 vẫn nhỏ hơn 2. Nhưng hai nhóm trống ghi 1 lần chi thay vì 0.
::::

::::deep[Bạn lỡ chạy `DELETE` thiếu `WHERE` trên server. Có cứu được không?]
Chưa `COMMIT` thì `ROLLBACK`. Đã `COMMIT` thì phải khôi phục từ bản sao lưu.
::::

::::deep[Vì sao email người dùng cần `UNIQUE`, dù lúc đăng ký code đã tìm xem email có chưa?]
Hai request đăng ký cùng email tới một lúc thì cả hai đều thấy "chưa có". `UNIQUE` làm database từ chối lần ghi sau.
::::

## Khi phỏng vấn hỏi

:::interview[Trang danh sách khoản chi mở mất 5 giây. Bạn làm gì?]{level=junior}
**Em đo trước: một lần mở trang chạy bao nhiêu câu SQL, và câu nào lâu nhất.**

Nhiều câu giống nhau thường là lỗi N+1, em lấy dữ liệu trong một câu. Một câu chạy lâu thì em xem `EXPLAIN`, có thể thiếu index cho cột đang lọc. Trang lấy hết các dòng thì em phân trang. Sửa xong em đo lại cùng một cách.
:::
