---
title: Ôn SQL và database
goal: Trả lời tám câu hỏi SQL và database hay gặp từ bốn ý bạn đã chạy thử.
minutes: 30
---

Bạn đã viết `JOIN`, tạo index, mở transaction. Khi bị hỏi, dễ nhớ tên mà quên lý do. Bài này gom chúng về bốn ý.

## Nói dễ hiểu

Các câu hỏi trong bài này xoay quanh bốn việc database làm: chạy câu lệnh theo **thứ tự** nào, **giữ luật** gì giúp bạn, **tìm nhanh** bằng cách nào, và làm sao để việc dở dang **không hỏng** dữ liệu.

Cách ôn như bài trước: che câu trả lời, nói thành tiếng, rồi so.

## Viết thử

Một câu SQL chứa bốn câu hỏi phỏng vấn. Yêu cầu: từ ngày 10/12, nhóm nào có ít hơn hai khoản chi, và hết bao nhiêu?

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

Thử giải thích từng dòng trước khi đọc tiếp.

- `LEFT JOIN` giữ cả nhóm chưa có khoản nào.
- Điều kiện ngày để ở `WHERE` thì những nhóm đó bị bỏ, vì ngày của chúng là NULL.
- Số khoản chỉ có sau khi gom nhóm, nên phải lọc bằng `HAVING`.
- `count(*)` đếm dòng, nên nhóm trống vẫn ra 1. `count(e.id)` bỏ qua NULL nên ra 0.

## Bên trong máy

### Ý 1: thứ tự chạy khác thứ tự viết

```text
FROM, JOIN → WHERE → GROUP BY → HAVING → SELECT → ORDER BY → LIMIT
```

**`WHERE` khác `HAVING` thế nào?** `WHERE` lọc từng dòng trước khi gom, `HAVING` lọc từng nhóm sau khi gom. ([Gom nhóm](https://steelreed.com/learn/gom-nhom-group-by/))

**Với `LEFT JOIN`, điều kiện ở `ON` khác gì ở `WHERE`?** `ON` được xét lúc ghép, không khớp thì dòng bên trái vẫn ở lại. `WHERE` chạy sau khi ghép, nên bỏ luôn dòng đó. ([LEFT JOIN và NULL](https://steelreed.com/learn/left-join-va-null/))

### Ý 2: database giữ luật thay bạn

**Vì sao tách thành nhiều bảng?** Để mỗi sự thật nằm ở một chỗ. Tên nhóm nằm trong `category` thì đổi tên chỉ sửa một dòng. ([Thiết kế bảng](https://steelreed.com/learn/thiet-ke-bang/))

**Đã kiểm tra ở Java, cần gì khoá ngoại và `UNIQUE`?** Giữa lúc Java kiểm tra và lúc ghi, request khác có thể chen vào. Chỉ database thấy được mọi lần ghi, nên luật ở đó mới chắc. ([Tạo bảng](https://steelreed.com/learn/tao-bang/))

### Ý 3: index là một bản chép có thứ tự

**Index làm nhanh bằng cách nào, và giá của nó?** Giá trị được xếp sẵn trong một cây, nên máy đi qua vài trang là tới. Đổi lại, mỗi lần ghi phải cập nhật thêm index và tốn chỗ trên đĩa. ([Index](https://steelreed.com/learn/index/))

**Có index mà máy vẫn đọc cả bảng, vì sao?** Bảng nhỏ, câu lấy quá nhiều dòng, hoặc cột bị bọc trong một hàm như `lower(note)`. Chạy `EXPLAIN` để biết.

### Ý 4: xong hết, hoặc không có gì xảy ra

**Transaction và ACID là gì?** Transaction gộp nhiều câu lệnh thành một việc. Bốn chữ ACID: trọn vẹn, đúng luật đã khai báo, không thấy phần dở dang của nhau, đã `COMMIT` thì còn. ([Transaction](https://steelreed.com/learn/transaction/))

**Hai người cùng trừ tiền một ví thì sao?** Đọc số dư ra Java, tính rồi ghi lại thì một lần trừ có thể bị đè mất. Để database tính trong một câu `UPDATE … SET balance = balance - 200000 WHERE … AND balance >= 200000`. Người sau phải chờ khoá, rồi được xét lại với số dư mới.

## Chỗ hay sai

**"Chậm thì thêm index."** Hãy bắt đầu từ việc đo: câu nào chậm, `EXPLAIN` nói gì. Gọi 100 câu nhỏ thì index không chữa được.

**Nghĩ rằng cứ bọc transaction là hai người không đè lên nhau.** Ở mức mặc định của PostgreSQL, hai transaction vẫn cùng đọc được số dư cũ. Phải dùng `UPDATE` có điều kiện, hoặc khoá dòng lúc đọc.

## Tự làm

1. Che phần trả lời, nói cả tám câu.
2. Mở [Luyện SQL](https://steelreed.com/practice/sql/), chọn ba bài về `JOIN` và `GROUP BY`. Vừa viết vừa nói: "em lấy từ bảng này, ghép bảng kia, lọc, rồi gom".
3. Lấy một câu truy vấn thật trong log của Sổ chi tiêu, thay mỗi dấu `?` bằng một giá trị, chạy `EXPLAIN` và giải thích từng dòng.
4. Làm thêm ở các chủ đề [SQL](https://steelreed.com/interview/sql-queries/), [Thiết kế dữ liệu](https://steelreed.com/interview/data-modeling/) và [Transaction](https://steelreed.com/interview/transactions/).

Bạn đã xong khi giải thích được câu SQL đầu bài mà không nhìn phần chú thích.

## Tự kiểm tra

::::deep[Đổi `count(e.id)` thành `count(*)` ở cả hai chỗ trong câu đầu bài. Kết quả đổi thế nào?]
Vẫn ba nhóm đó, vì 1 vẫn nhỏ hơn 2. Nhưng hai nhóm trống ghi 1 lần chi thay vì 0.
::::

::::deep[Bạn lỡ chạy `DELETE` thiếu `WHERE` trên server. Có cứu được không?]
Chưa `COMMIT` thì `ROLLBACK`. Đã chốt thì chỉ còn bản sao lưu.
::::

::::deep[Vì sao email người dùng cần `UNIQUE`, dù lúc đăng ký code đã tìm xem email có chưa?]
Hai request đăng ký cùng email tới một lúc thì cả hai đều thấy "chưa có". `UNIQUE` làm database từ chối người ghi sau.
::::

## Khi phỏng vấn hỏi

:::interview[Trang danh sách khoản chi mở mất 5 giây. Bạn làm gì?]{level=junior}
**Em đo trước: một lần mở trang chạy bao nhiêu câu SQL, và câu nào lâu nhất.**

Nhiều câu giống nhau thì là N+1, em lấy dữ liệu trong một câu. Một câu lâu thì em xem `EXPLAIN`, có thể thiếu index cho cột đang lọc. Lấy hết các dòng thì em phân trang. Sửa xong em đo lại cùng một cách.
:::
