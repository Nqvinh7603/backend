---
title: Database là gì
goal: Hiểu vì sao dữ liệu cần một chương trình riêng trông coi, và đọc được nó bằng câu SELECT.
minutes: 14
---

Lan và An góp tiền ở chung, nên cùng ghi vào một file Sổ chi tiêu. Tối nọ hai người mở app gần như cùng lúc. App của Lan đọc file, app của An cũng đọc file. Lan thêm tiền gạo rồi ghi lại, vài giây sau An thêm tiền nước rồi cũng ghi lại. An ghi đè cả file, thế là khoản tiền gạo biến mất.

Lưu bằng file còn hai nhược điểm nữa. Khi file có 100.000 dòng, muốn tìm một khoản thì chương trình phải đọc từ đầu tới cuối. Nếu mất điện giữa lúc ghi, file có thể chỉ còn một nửa.

## PostgreSQL là chương trình quản lý database

Cách giải quyết là không cho app nào tự mở file nữa. Một chương trình riêng giữ dữ liệu, app nào cần đọc hay ghi thì gửi yêu cầu cho nó. Dữ liệu được tổ chức và quản lý như vậy gọi là cơ sở dữ liệu (database). Chương trình quản lý nó gọi là hệ quản trị cơ sở dữ liệu, và trong khoá này bạn học PostgreSQL.

```mermaid
flowchart LR
    A["App trên máy An"] -->|"câu SQL"| P["PostgreSQL"]
    B["App trên máy Bình"] -->|"câu SQL"| P
    P -->|"đọc, ghi"| D[("File trên đĩa")]
```

PostgreSQL vẫn lưu mọi thứ vào file trên đĩa, nhưng chỉ mình nó được đọc và ghi các file đó. Vì mọi yêu cầu đều đi qua PostgreSQL, nó sắp xếp được các yêu cầu đến cùng lúc. Lan và An mỗi người gửi một yêu cầu thêm một dòng, PostgreSQL thêm cả hai dòng, không ai ghi đè ai.

PostgreSQL cũng có cách tìm nhanh trong bảng lớn và cách giữ dữ liệu không hỏng khi mất điện. Bạn sẽ học hai phần đó ở bài Index và bài Transaction.

## SELECT lấy dữ liệu từ bảng

Yêu cầu gửi cho PostgreSQL được viết bằng SQL, ngôn ngữ dùng để làm việc với database. Câu lệnh SQL để đọc dữ liệu là `SELECT`. Database mẫu của Sổ chi tiêu có bảng `category` chứa các nhóm chi. Câu sau lấy toàn bộ bảng đó:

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

Dữ liệu nằm trong các bảng (table) như thế này, mỗi dòng (row) là một nhóm chi, mỗi cột (column) là một thông tin. Dấu `*` nghĩa là lấy mọi cột, `FROM` cho biết lấy từ bảng nào, dấu `;` kết thúc câu lệnh.

Bảng thứ hai là `expense`, giữ các khoản chi, giống một `List<Expense>` trong Java. Bảng này nhiều cột hơn, nên lần này chỉ lấy hai cột:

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

`AS item` đổi cái tên hiện ra trong kết quả, còn cột trong bảng vẫn tên là `note`. Có một dòng trống ở cột `item`, vì khoản 45.000 đồng đó không ai ghi chú gì.

`SELECT` viết thường cũng chạy. Người ta viết hoa để dễ tách từ của SQL với tên cột, tên bảng.

Cột tên là `note`. Thử gõ dư chữ `s`:

```sql fails
SELECT notes, amount
FROM expense;
```

```output
ERROR:  column "notes" does not exist
HINT:  Perhaps you meant to reference the column "expense.note".
```

Dòng `ERROR` báo không có cột này, dòng `HINT` gợi ý tên cột có thể bạn định gõ. Hãy đọc thông báo lỗi tới dòng cuối.

Lỗi sau khó thấy hơn, vì PostgreSQL không báo lỗi gì:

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

Trong SQL, thứ nằm trong nháy đơn là một đoạn chữ, giống `"name"` trong Java. Câu trên yêu cầu trả về đoạn chữ đó cho mỗi dòng của bảng, bảng có năm dòng nên kết quả lặp lại năm lần. Muốn lấy giá trị của cột thì viết tên cột không có nháy: `SELECT name`.

## PostgreSQL xử lý câu SELECT qua bốn bước

Trong câu `SELECT`, bạn chỉ ghi muốn lấy dữ liệu gì. PostgreSQL tự quyết định cách tìm và đọc dữ liệu đó. Khi nhận một câu `SELECT`, nó làm lần lượt:

1. Kiểm tra câu viết đúng cú pháp, bảng và cột có thật. Chữ `notes` lúc nãy bị chặn ở đây, chưa dòng nào được đọc.
2. Chọn cách đọc: đọc cả bảng, hay tra qua index. Index là cấu trúc giúp tìm nhanh các dòng cần lấy, giống mục lục của một cuốn sách.
3. Đọc dữ liệu. Bảng được chia thành các trang 8 KB, mỗi lần đọc là đọc cả trang. Trang hay dùng được giữ lại trong bộ nhớ để khỏi đọc đĩa lần nữa.
4. Gửi các dòng kết quả về.

Trả kết quả xong, PostgreSQL vẫn chạy và chờ câu tiếp theo.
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
