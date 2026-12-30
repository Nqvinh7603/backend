---
title: Database là gì
goal: Hiểu vì sao dữ liệu cần lưu trong database, và đọc được dữ liệu bằng câu SELECT.
minutes: 14
---

Lan và An ở chung, cùng ghi vào một file Sổ chi tiêu. Tối nọ app của hai người đọc file gần như cùng lúc, Lan thêm tiền gạo rồi ghi lại, vài giây sau An thêm tiền nước rồi cũng ghi lại. An ghi đè cả file, thế là khoản tiền gạo biến mất.

## PostgreSQL là chương trình quản lý database

**Một chương trình riêng giữ dữ liệu, app nào cần đọc hay ghi thì gửi yêu cầu cho chương trình đó.**

Dữ liệu được tổ chức như vậy gọi là cơ sở dữ liệu (database). Chương trình quản lý nó là hệ quản trị cơ sở dữ liệu, trong khoá này là PostgreSQL.

```mermaid
flowchart LR
    A["App trên máy An"] -->|"câu SQL"| P["PostgreSQL"]
    B["App trên máy Bình"] -->|"câu SQL"| P
    P -->|"đọc, ghi"| D[("File trên đĩa")]
```

| Chuyện xảy ra | App tự ghi file | PostgreSQL |
| --- | --- | --- |
| Hai người ghi cùng lúc | Người sau ghi đè người trước | Sắp thứ tự, thêm cả hai dòng |
| Tìm trong 100.000 dòng | Đọc từ đầu tới cuối | Tìm nhanh, học ở bài Index |
| Mất điện giữa lúc ghi | File có thể chỉ còn một nửa | Dữ liệu không hỏng, học ở bài Transaction |

PostgreSQL vẫn lưu mọi thứ vào file trên đĩa, nhưng chỉ mình nó được đọc và ghi các file đó.

## SELECT lấy dữ liệu từ bảng

**`SELECT` ghi các cột muốn lấy, `FROM` ghi tên bảng.**

Yêu cầu gửi cho PostgreSQL viết bằng SQL, ngôn ngữ để làm việc với database. Câu sau lấy toàn bộ bảng `category`, chứa các nhóm chi:

```sql run
SELECT * FROM category;
```

```output
 id |   name
----+----------
  1 | Ăn uống
  2 | Đi lại
  3 | Nhà ở
  4 | Giải trí
  5 | Sức khoẻ
```

Dữ liệu nằm trong các bảng (table). Ở đây mỗi dòng (row) là một nhóm chi, mỗi cột (column) là một thông tin.

Bảng `expense` giữ các khoản chi, giống một `List<Expense>` trong Java. Lần này chỉ lấy hai cột:

```sql run
SELECT note AS item, amount
FROM expense;
```

```output
        item         | amount
---------------------+---------
 Tiền phòng tháng 12 | 3200000
 Đổ xăng             |   80000
 Phở bò              |   50000
 Đi chợ cuối tuần    |  320000
 Vé xem phim         |   95000
 Cà phê sáng         |   35000
 Tiền điện           |  412000
 Mừng cưới           |  500000
 Gửi xe tháng 12     |  120000
                     |   45000
 Mua cà phê hạt      |  180000
 Hát karaoke         |  250000
 Vé xe về quê        |  280000
 Quà Giáng sinh      |  150000
```

| Trong câu lệnh | Nghĩa |
| --- | --- |
| `*` | Lấy mọi cột |
| `AS item` | Đổi tên hiện trong kết quả, cột trong bảng vẫn là `note` |
| `;` | Kết thúc câu lệnh |

Cột `item` có một dòng trống vì khoản đó không ai ghi chú. `SELECT` viết thường cũng chạy, viết hoa để dễ tách với tên cột, tên bảng.

Thử gõ dư chữ `s` ở tên cột `note`:

```sql fails
SELECT notes, amount
FROM expense;
```

```output
ERROR:  column "notes" does not exist
HINT:  Perhaps you meant to reference the column "expense.note".
```

`ERROR` báo không có cột này, `HINT` gợi ý tên có thể bạn định gõ. Hãy đọc thông báo lỗi tới dòng cuối.

Lỗi sau khó thấy hơn, vì PostgreSQL không báo gì:

```sql run
SELECT 'name' AS category_name
FROM category;
```

```output
 category_name
---------------
 name
 name
 name
 name
 name
```

Trong SQL, thứ nằm trong nháy đơn là một đoạn chữ, giống `"name"` trong Java, nên nó lặp lại cho cả năm dòng. Muốn lấy giá trị của cột thì bỏ nháy: `SELECT name`.

## PostgreSQL xử lý câu SELECT qua bốn bước

**Bạn chỉ ghi muốn lấy dữ liệu gì, PostgreSQL tự chọn cách tìm và đọc.**

1. Kiểm tra cú pháp, bảng và cột có thật. Chữ `notes` lúc nãy bị chặn ở đây, chưa dòng nào được đọc.
2. Chọn đọc cả bảng hay tra qua index, cấu trúc giúp tìm nhanh các dòng cần lấy, giống mục lục của một cuốn sách.
3. Đọc dữ liệu, mỗi lần cả một trang 8 KB. Trang hay dùng được giữ trong bộ nhớ để khỏi đọc đĩa lần nữa.
4. Gửi các dòng kết quả về, rồi chờ câu tiếp theo.

## Tự làm

Trang [Luyện SQL](https://steelreed.com/practice/sql/) chạy PostgreSQL ngay trong trình duyệt, bạn chưa cần cài gì. Database ở đó là của một cửa hàng: có `products`, `orders`, không có `expense`.

Bài đầu tiên: lấy tên và giá mọi sản phẩm, trong đó có một cột cần đổi tên bằng `AS`.

## Tự kiểm tra

::::deep[PostgreSQL cũng lưu dữ liệu vào file. Vậy nó khác file của Sổ chi tiêu ở đâu?]
Chỉ PostgreSQL được đọc và ghi các file đó, và mọi thay đổi phải đi qua nó. Vì vậy nó xếp được thứ tự khi nhiều người ghi cùng lúc. Với file của Sổ chi tiêu, người ghi sau xoá mất phần của người ghi trước.
::::

::::deep[Vì sao nên ghi tên cột thay cho `SELECT *` trong code?]
Database chỉ gửi về những cột bạn dùng. Sau này bảng có thêm cột, câu của bạn vẫn trả về đúng những cột cũ.
::::

::::deep[Chuyện gì xảy ra nếu bạn `SELECT` từ một bảng không có thật?]
PostgreSQL báo lỗi `relation "…" does not exist` và không trả dòng nào. `relation` ở đây là cách nó gọi bảng.
::::

## Khi phỏng vấn hỏi

:::interview[Vì sao dùng database mà không lưu ra file?]{level=junior}
**Vì database lo sẵn ba việc rất khó tự viết: nhiều người ghi cùng lúc, tìm nhanh trong dữ liệu lớn, và không hỏng dữ liệu khi máy chết giữa chừng.**

Nó còn từ chối dữ liệu sai theo luật bạn khai báo. File vẫn hợp với thứ chỉ một chương trình dùng và ít khi sửa, ví dụ file cấu hình.
:::
