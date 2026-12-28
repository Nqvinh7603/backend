---
title: Ôn SQL và database
goal: Trả lời được tám câu hỏi SQL và database hay gặp, dựa vào những câu lệnh bạn đã chạy.
minutes: 30
---

Người phỏng vấn yêu cầu bạn viết một câu SQL: "Từ ngày 10/12, nhóm nào có ít hơn hai khoản chi, và hết bao nhiêu? Tính cả nhóm chưa chi gì."

Bạn đã viết những câu khó hơn vậy. Phần khó khi phỏng vấn là vừa viết vừa giải thích.

## Câu SQL có LEFT JOIN, GROUP BY và HAVING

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

`LEFT JOIN` để giữ cả nhóm chưa có khoản nào. Điều kiện ngày nằm ở `ON`. Nếu đưa nó xuống `WHERE` thì các nhóm trống bị loại, vì ngày của chúng là NULL (không có giá trị). Số khoản chỉ có sau khi gom nhóm nên phải lọc bằng `HAVING`. `count(e.id)` chỉ đếm dòng có khoản chi, còn `count(*)` đếm mọi dòng nên nhóm trống cũng ra 1. `coalesce` đổi tổng NULL thành 0.

Hai câu hỏi rất hay gặp là "`WHERE` khác `HAVING` thế nào" và "điều kiện ở `ON` khác gì ở `WHERE`". Cả hai dựa vào thứ tự xử lý câu `SELECT`:

```text
FROM, JOIN → WHERE → GROUP BY → HAVING → SELECT → ORDER BY → LIMIT
```

`ON` được xét lúc ghép, `WHERE` lọc từng dòng sau khi ghép, `HAVING` lọc từng nhóm sau khi gom. ([Gom nhóm](https://steelreed.com/learn/gom-nhom-group-by/), [LEFT JOIN và NULL](https://steelreed.com/learn/left-join-va-null/))

## Câu hỏi về thiết kế bảng, khoá ngoại và index

Vì sao tách nhóm chi ra bảng riêng? Để tên nhóm chỉ lưu ở một chỗ, đổi tên nhóm chỉ sửa một dòng. ([Thiết kế bảng](https://steelreed.com/learn/thiet-ke-bang/))

Java đã kiểm tra dữ liệu, vì sao vẫn cần khoá ngoại và `UNIQUE`? Giữa lúc Java kiểm tra và lúc ghi, request khác có thể ghi trước. Mọi lần ghi đều qua database, nên ràng buộc đặt ở đó luôn được kiểm tra. ([Tạo bảng](https://steelreed.com/learn/tao-bang/))

Index làm truy vấn nhanh hơn bằng cách nào? Index lưu các giá trị đã sắp xếp trong một cây (B-tree), nên database chỉ đọc vài khối dữ liệu là tìm được dòng. Đổi lại, mỗi lần ghi phải cập nhật thêm index, và nó tốn chỗ trên đĩa. ([Index](https://steelreed.com/learn/index/))

Vì sao có index mà database vẫn đọc cả bảng? Có thể bảng nhỏ, câu lấy quá nhiều dòng, hoặc cột bị bọc trong một hàm như `lower(note)`. Chạy `EXPLAIN` để biết. Nghe "trang này chậm", đừng trả lời ngay "thêm index": trang chạy 100 câu SQL nhỏ thì index không giải quyết được.

## Câu hỏi về transaction và hai người cùng sửa một dòng

Nói định nghĩa trước: transaction gộp nhiều câu lệnh thành một việc, thành công hết hoặc không câu nào có hiệu lực. ACID là Atomicity (làm hết hoặc không làm gì), Consistency (đúng các ràng buộc đã khai báo), Isolation (không thấy phần chưa xong của nhau) và Durability (đã `COMMIT` thì không mất). ([Transaction](https://steelreed.com/learn/transaction/))

Câu tiếp theo thường là: hai người cùng trừ tiền một ví thì sao? Nhiều người trả lời "bọc trong transaction là được", như vậy chưa đủ. Ở mức mặc định của PostgreSQL (Read Committed), hai transaction vẫn cùng đọc được số dư cũ. Nếu Java đọc số dư, tính rồi ghi lại thì một lần trừ có thể bị ghi đè, gọi là lost update.

Cách sửa là để database tính trong một câu `UPDATE … SET balance = balance - 200000 WHERE … AND balance >= 200000`. Transaction sau phải chờ, rồi `WHERE` được xét lại với số dư mới. Cách khác là khoá dòng lúc đọc bằng `SELECT … FOR UPDATE`.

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
