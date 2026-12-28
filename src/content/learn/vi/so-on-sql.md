---
title: "Sổ ôn: SQL"
goal: Nhắc lại các câu lệnh SQL đã học và tìm ra phần còn chưa chắc.
minutes: 10
kind: sheet
---

Che cột bên phải, nhìn cột bên trái rồi tự giải thích bằng lời. Dòng nào giải thích được thì bỏ qua, dòng nào chưa nhớ thì mở bài đó đọc lại. Cả bài ôn mất chừng mười phút.

## Tóm tắt SQL, mỗi khái niệm một câu

| Khái niệm | Tóm tắt |
| --- | --- |
| [SELECT](https://steelreed.com/learn/database-la-gi/) | Câu lệnh đọc dữ liệu. Bạn viết muốn lấy gì, PostgreSQL tự chọn cách lấy. |
| [WHERE, ORDER BY, LIMIT](https://steelreed.com/learn/loc-va-sap-xep/) | Lọc dòng, sắp xếp, giới hạn số dòng. Không có `ORDER BY` thì thứ tự các dòng không được đảm bảo. |
| [Ràng buộc](https://steelreed.com/learn/tao-bang/) | `NOT NULL`, `CHECK`, `UNIQUE`: database từ chối dữ liệu sai, dù code có quên kiểm tra. |
| [INSERT, UPDATE, DELETE](https://steelreed.com/learn/them-sua-xoa/) | Thêm, sửa, xoá. Sửa và xoá luôn đi với `WHERE`. |
| [JOIN](https://steelreed.com/learn/noi-bang-join/) | Ghép dòng của hai bảng theo một điều kiện. |
| [LEFT JOIN](https://steelreed.com/learn/left-join-va-null/) | Giữ mọi dòng của bảng bên trái, dòng nào không ghép được thì điền NULL. |
| [GROUP BY](https://steelreed.com/learn/gom-nhom-group-by/) | Gom các dòng có cùng giá trị thành một nhóm, mỗi nhóm ra một dòng kết quả. |
| [Khoá chính, khoá ngoại](https://steelreed.com/learn/thiet-ke-bang/) | Khoá chính xác định duy nhất một dòng. Khoá ngoại trỏ tới một dòng có thật ở bảng khác. |
| [Index](https://steelreed.com/learn/index/) | Cấu trúc lưu riêng, giúp tìm dòng không cần đọc cả bảng. Đổi lại, ghi chậm hơn một chút. |
| [Transaction](https://steelreed.com/learn/transaction/) | Gộp nhiều câu lệnh thành một đơn vị: tất cả cùng thành công, hoặc không câu nào có tác dụng. |

Tháng 12, mỗi nhóm chi hết bao nhiêu, kể cả nhóm chưa chi đồng nào? Câu truy vấn này trả lời, trong đó `COALESCE` đổi tổng NULL thành 0:

```sql run
SELECT c.name, COALESCE(SUM(e.amount), 0) AS total
FROM category c
LEFT JOIN expense e
       ON e.category_id = c.id
      AND e.spent_on >= '2026-12-01'
      AND e.spent_on <  '2027-01-01'
GROUP BY c.id, c.name
ORDER BY total DESC;
```

```output
   name   |  total
----------+---------
 Nhà ở    | 3612000
 Ăn uống  |  630000
 Đi lại   |  480000
 Giải trí |  345000
 Sức khoẻ |       0
```

Để ý điều kiện về ngày nằm ở `ON`. Nếu đưa nó xuống `WHERE`, nhóm chưa chi gì có ngày là NULL nên bị loại, và kết quả giống hệt khi dùng `JOIN` thường.

## Lỗi hay gặp khi viết SQL

| Viết | Kết quả | Nên làm |
| --- | --- | --- |
| `UPDATE expense SET amount = 0;` | Mọi dòng thành 0 | Chạy `SELECT` với cùng `WHERE` trước, rồi mới `UPDATE` |
| `note = NULL` | Không ra dòng nào | `note IS NULL` |
| Chọn cột không nằm trong `GROUP BY` | PostgreSQL từ chối | Đưa cột vào `GROUP BY`, hoặc dùng hàm tổng hợp như `SUM`, `MAX` cho nó |

## Câu hỏi ôn tập về SQL

::::deep[Vì sao tách nhóm chi ra bảng riêng, không ghi thẳng tên nhóm vào từng khoản chi?]
Tên chỉ lưu một chỗ thì khi đổi tên, bạn chỉ sửa một dòng. Nếu ghi lặp lại, dễ có dòng "Ăn uống", dòng "ăn uống", và `GROUP BY` tính chúng thành hai nhóm.
::::

::::deep[Đã có index mà PostgreSQL vẫn đọc cả bảng. Có phải lỗi không?]
Chưa chắc. Bảng nhỏ, hoặc câu truy vấn lấy phần lớn số dòng, thì đọc thẳng cả bảng nhanh hơn tìm qua index. Dùng `EXPLAIN` để xem PostgreSQL chọn cách nào.
::::

::::deep[Chuyển tiền là hai câu `UPDATE`. Vì sao phải đặt trong một transaction?]
Nếu máy tắt giữa hai câu, tiền đã trừ mà chưa cộng. Trong transaction, chưa `COMMIT` thì cả hai câu đều chưa có tác dụng.
::::

::::deep[`WHERE` và `HAVING` khác nhau chỗ nào?]
`WHERE` lọc từng dòng trước khi gom nhóm. `HAVING` lọc từng nhóm sau khi đã tính tổng.
::::

## Tự viết một câu GROUP BY trước khi sang chặng sau

Đi tiếp khi bạn viết được câu "tổng chi mỗi nhóm trong một tháng" mà không nhìn bài. Chặng sau học Git, để lưu lại từng lần sửa code và đưa Sổ chi tiêu lên GitHub.
