---
title: Ôn SQL và database
goal: Trả lời tám câu hỏi SQL và database hay gặp từ bốn ý bạn đã chạy thử.
minutes: 30
---

Người phỏng vấn đưa cho bạn cây bút và một yêu cầu: "Từ ngày 10/12, nhóm nào có ít hơn hai khoản chi, và hết bao nhiêu? Tính cả nhóm chưa chi gì."

Bạn đã viết những câu khó hơn vậy. Cái khó lúc này là vừa viết vừa nói được vì sao.

## Viết câu này và giải thích từng dòng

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

Che phần dưới lại, tự giải thích trước đã.

`LEFT JOIN` để giữ cả nhóm chưa có khoản nào. Điều kiện ngày nằm ở `ON`. Nếu đưa nó xuống `WHERE` thì các nhóm trống bị bỏ, vì ngày của chúng là NULL. Số khoản chỉ có sau khi gom nhóm nên phải lọc bằng `HAVING`. Và phải là `count(e.id)`: `count(*)` đếm dòng, nhóm trống cũng ra 1.

Hai câu hỏi rất hay gặp nằm gọn trong đó. "`WHERE` khác `HAVING` thế nào" và "điều kiện ở `ON` khác gì ở `WHERE`" đều trả lời được từ thứ tự chạy:

```text
FROM, JOIN → WHERE → GROUP BY → HAVING → SELECT → ORDER BY → LIMIT
```

`ON` được xét lúc ghép, `WHERE` lọc từng dòng sau khi ghép, `HAVING` lọc từng nhóm sau khi gom. ([Gom nhóm](https://steelreed.com/learn/gom-nhom-group-by/), [LEFT JOIN và NULL](https://steelreed.com/learn/left-join-va-null/))

## Rồi họ hỏi sang cái bảng

Vì sao tách nhóm chi ra bảng riêng? Để mỗi sự thật nằm ở một chỗ, đổi tên nhóm chỉ sửa một dòng. ([Thiết kế bảng](https://steelreed.com/learn/thiet-ke-bang/))

Java kiểm tra rồi, cần gì khoá ngoại với `UNIQUE`? Giữa lúc Java kiểm tra và lúc ghi, request khác có thể chen vào. Chỉ database thấy được mọi lần ghi, nên luật ở đó mới chắc. ([Tạo bảng](https://steelreed.com/learn/tao-bang/))

Index làm nhanh bằng cách nào? Giá trị được xếp sẵn trong một cây, máy đi qua vài trang là tới. Đổi lại, mỗi lần ghi phải cập nhật thêm index, và nó tốn chỗ trên đĩa. ([Index](https://steelreed.com/learn/index/))

Có index mà máy vẫn đọc cả bảng thì sao? Có thể bảng nhỏ, câu lấy quá nhiều dòng, hoặc cột bị bọc trong một hàm như `lower(note)`. Chạy `EXPLAIN` để biết. Nghe "trang này chậm" mà trả lời ngay "thêm index" thì hơi vội: trang gọi 100 câu nhỏ thì index không chữa được.

## Câu cuối thường là transaction

Nói định nghĩa trước: nhiều câu lệnh gộp thành một việc, xong hết hoặc không có gì xảy ra. ACID là trọn vẹn, đúng luật đã khai báo, không thấy phần dở dang của nhau, đã `COMMIT` thì còn. ([Transaction](https://steelreed.com/learn/transaction/))

Rồi họ hỏi: hai người cùng trừ tiền một ví thì sao? Nhiều người trả lời "bọc trong transaction là được", và đó là chỗ sai. Ở mức mặc định của PostgreSQL, hai transaction vẫn cùng đọc được số dư cũ. Đọc ra Java, tính rồi ghi lại thì một lần trừ có thể bị đè mất.

Để database tính trong một câu `UPDATE … SET balance = balance - 200000 WHERE … AND balance >= 200000`. Người sau phải chờ khoá, rồi được xét lại với số dư mới. Cách khác là khoá dòng ngay lúc đọc.

## Tự làm

1. Viết lại câu SQL đầu bài trên giấy, không nhìn, vừa viết vừa nói lý do từng dòng.
2. Mở [Luyện SQL](https://steelreed.com/practice/sql/), chọn ba bài về `JOIN` và `GROUP BY`. Làm thành tiếng: "em lấy từ bảng này, ghép bảng kia, lọc, rồi gom".
3. Lấy một câu truy vấn thật trong log của Sổ chi tiêu, thay mỗi dấu `?` bằng một giá trị, chạy `EXPLAIN` và giải thích từng dòng.
4. Làm thêm ở các chủ đề [SQL](https://steelreed.com/interview/sql-queries/), [Thiết kế dữ liệu](https://steelreed.com/interview/data-modeling/) và [Transaction](https://steelreed.com/interview/transactions/).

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
