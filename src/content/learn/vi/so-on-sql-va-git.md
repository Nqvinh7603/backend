---
title: "Sổ ôn: SQL và Git"
goal: Nhắc lại cả chặng trong mười phút và tìm ra chỗ còn hổng.
minutes: 12
kind: sheet
---

Hai công cụ này theo bạn mỗi ngày đi làm. SQL giữ dữ liệu, Git giữ lịch sử code. Che cột phải, tự nói ra, chỗ nào vướng thì mở đúng bài đó.

## SQL, mỗi thứ một câu

| Thứ | Nhớ là |
| --- | --- |
| [SELECT](https://steelreed.com/learn/database-la-gi/) | Nói muốn lấy gì. Lấy cách nào là việc của PostgreSQL. |
| [WHERE, ORDER BY, LIMIT](https://steelreed.com/learn/loc-va-sap-xep/) | Giữ dòng nào, xếp thế nào, lấy mấy dòng. Không có `ORDER BY` thì thứ tự không được hứa trước. |
| [Ràng buộc](https://steelreed.com/learn/tao-bang/) | `NOT NULL`, `CHECK`, `UNIQUE`: database từ chối dữ liệu sai, dù code có quên kiểm tra. |
| [INSERT, UPDATE, DELETE](https://steelreed.com/learn/them-sua-xoa/) | Thêm, sửa, xoá. Sửa và xoá luôn đi với `WHERE`. |
| [JOIN](https://steelreed.com/learn/noi-bang-join/) | Ghép dòng của hai bảng theo một điều kiện. |
| [LEFT JOIN](https://steelreed.com/learn/left-join-va-null/) | Giữ mọi dòng bên trái, chỗ không có cặp thì điền NULL. |
| [GROUP BY](https://steelreed.com/learn/gom-nhom-group-by/) | Xếp dòng thành từng chồng, mỗi chồng ra một dòng kết quả. |
| [Khoá chính, khoá ngoại](https://steelreed.com/learn/thiet-ke-bang/) | Khoá chính nhận ra một dòng. Khoá ngoại chỉ sang dòng ở bảng khác, và phải có thật. |
| [Index](https://steelreed.com/learn/index/) | Phần tra từ ở cuối sách: tìm nhanh hơn, đổi lại ghi chậm hơn một chút. |
| [Transaction](https://steelreed.com/learn/transaction/) | Nhiều câu lệnh thành một việc: xong hết, hoặc coi như chưa làm gì. |

Câu này dùng gần hết các thứ ở trên. Nó hỏi: tháng 12, mỗi nhóm chi bao nhiêu, kể cả nhóm chưa chi đồng nào?

```sql run
SELECT c.name, COALESCE(SUM(e.amount), 0) AS total
FROM category c
LEFT JOIN expense e
       ON e.category_id = c.id
      AND e.spent_on >= DATE '2026-12-01'
      AND e.spent_on <  DATE '2027-01-01'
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

Điều kiện về ngày nằm ở `ON`, không nằm ở `WHERE`. Đưa xuống `WHERE` thì nhóm chưa chi gì có ngày là NULL, bị loại, và `LEFT JOIN` mất tác dụng.

## Git, mỗi việc một lệnh

| Muốn | Gõ |
| --- | --- |
| Xem đang có gì thay đổi | `git status`, rồi `git diff` |
| Lưu một mốc | `git add <file>`, rồi `git commit -m "…"` |
| Xem các mốc đã lưu | `git log --oneline` |
| Làm việc mới mà không đụng `main` | `git switch -c ten-nhanh` |
| Bỏ thay đổi chưa lưu của một file | `git restore <file>` (mất hẳn, không lấy lại được) |
| Gửi nhánh lên GitHub | `git push -u origin ten-nhanh`, rồi mở pull request |
| Lấy phần mới từ GitHub về | `git switch main`, rồi `git pull` |

## Dễ nhầm

| Viết | Chuyện xảy ra | Nên làm |
| --- | --- | --- |
| `UPDATE expense SET amount = 0;` | Mọi dòng thành 0 | Chạy `SELECT` với cùng `WHERE` trước, rồi mới `UPDATE` |
| `note = NULL` | Không ra dòng nào | `note IS NULL` |
| Chọn cột không nằm trong `GROUP BY` | PostgreSQL từ chối | Đưa cột vào `GROUP BY`, hoặc gộp nó |
| Commit file chứa mật khẩu, rồi xoá ở commit sau | Mật khẩu vẫn còn trong lịch sử | Đổi mật khẩu ngay, thêm file vào `.gitignore` |
| Sửa thẳng trên `main` | Khó tách việc đang dở với việc đã xong | Mỗi việc một nhánh |

## Tự hỏi mình

::::deep[Vì sao tách nhóm chi ra bảng riêng, không ghi thẳng tên nhóm vào từng khoản chi?]
Tên nhóm nằm một chỗ nên đổi tên chỉ sửa một dòng. Ghi lặp lại thì sẽ có lúc chỗ này "Ăn uống", chỗ kia "ăn uống", và tổng bị tách đôi.
::::

::::deep[Đã có index mà PostgreSQL vẫn đọc cả bảng. Có phải lỗi không?]
Chưa chắc. Bảng nhỏ, hoặc câu truy vấn lấy phần lớn số dòng, thì đọc thẳng cả bảng rẻ hơn đi vòng qua index. Dùng `EXPLAIN` để xem nó chọn gì.
::::

::::deep[Chuyển tiền là hai câu `UPDATE`. Vì sao phải đặt trong một transaction?]
Nếu máy tắt giữa hai câu, tiền đã trừ mà chưa cộng. Trong transaction, chưa `COMMIT` thì cả hai coi như chưa xảy ra.
::::

::::deep[`WHERE` và `HAVING` khác nhau chỗ nào?]
`WHERE` lọc từng dòng trước khi gom nhóm. `HAVING` lọc từng nhóm sau khi đã tính tổng.
::::

::::deep[Hai người cùng sửa một dòng, Git báo xung đột. Git đang nói gì?]
Nó thấy hai bản sửa khác nhau ở cùng một chỗ và không biết bản nào đúng. Bạn đọc cả hai, viết lại cho đúng, rồi commit.
::::

::::deep[`git pull` làm những gì?]
Lấy commit mới từ remote về, rồi gộp vào nhánh bạn đang đứng.
::::

## Đi tiếp khi nào

Bạn viết được câu "tổng chi mỗi nhóm trong một tháng" mà không nhìn bài, và dự án Sổ chi tiêu của bạn đã nằm trên GitHub. Chặng sau ghép hai thứ lại: code Java của bạn sẽ tự nói chuyện với PostgreSQL, qua một địa chỉ web.
