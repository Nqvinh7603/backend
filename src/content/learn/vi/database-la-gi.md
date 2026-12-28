---
title: Database là gì
goal: Hiểu vì sao dữ liệu cần một chương trình riêng trông coi, và đọc được nó bằng câu SELECT.
minutes: 14
---

Lan và An góp tiền ở chung, nên cùng ghi vào một file Sổ chi tiêu. Tối nọ hai người mở app gần như cùng lúc. App của Lan đọc file, app của An cũng đọc file. Lan thêm tiền gạo rồi ghi lại, vài giây sau An thêm tiền nước rồi cũng ghi lại. An ghi đè cả file, thế là khoản tiền gạo biến mất.

File còn hai chỗ yếu nữa. Có 100.000 dòng thì tìm một khoản phải đọc từ đầu tới cuối. Mất điện giữa lúc ghi thì có thể chỉ còn nửa file.

## Để một chương trình giữ dữ liệu

Cách thoát là không cho app nào tự mở file nữa. Dữ liệu giao cho một chương trình riêng giữ, ai cần gì thì gửi yêu cầu cho nó. Nơi giữ dữ liệu như vậy gọi là cơ sở dữ liệu (database), và chương trình bạn sẽ học là PostgreSQL.

```mermaid
flowchart LR
    A["App trên máy An"] -->|"câu SQL"| P["PostgreSQL"]
    B["App trên máy Bình"] -->|"câu SQL"| P
    P -->|"đọc, ghi"| D[("File trên đĩa")]
```

Nó giống người thủ thư. Bạn không được vào kho sách, chỉ đưa phiếu qua quầy. Mọi phiếu đều qua một quầy nên không ai làm rối việc của ai, và thủ thư tìm nhanh hơn việc lục từng kệ.

PostgreSQL vẫn lưu mọi thứ vào file trên đĩa, nhưng chỉ mình nó được đụng vào các file đó. Lan và An mỗi người gửi một yêu cầu thêm một dòng, nó thêm cả hai, không ai ghi đè ai. Chuyện tìm nhanh và chuyện mất điện nó cũng lo, xem ở bài Index và bài Transaction.

## Hỏi nó bằng SELECT

Phiếu yêu cầu viết bằng một thứ tiếng riêng tên là SQL. Sổ chi tiêu mẫu có một bảng nhóm chi tên `category`. Xem hết bảng đó:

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

Dữ liệu nằm trong các bảng (table) như thế này, mỗi dòng (row) là một nhóm chi, mỗi cột (column) là một thông tin. Dấu `*` nghĩa là lấy mọi cột, `FROM` nói lấy từ bảng nào, dấu `;` là hết câu.

Bảng thứ hai là `expense`, giữ các khoản chi, giống một `List<Expense>` trong Java. Nó nhiều cột hơn, nên lần này chỉ xin hai cột:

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

Cột tên là `note`, thử gõ dư chữ `s`:

```sql fails
SELECT notes, amount
FROM expense;
```

```output
ERROR:  column "notes" does not exist
HINT:  Perhaps you meant to reference the column "expense.note".
```

Dòng `ERROR` nói không có cột này, dòng `HINT` còn đoán giúp bạn tên đúng. Nhớ đọc tới dòng cuối.

Lỗi sau khó thấy hơn, vì máy không báo gì cả:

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

Trong SQL, thứ nằm trong nháy đơn là một đoạn chữ, giống `"name"` trong Java. Bạn vừa bảo máy in chữ đó cho mỗi dòng của bảng, bảng có năm dòng nên nó in năm lần. Tên cột thì để trần: `SELECT name`.

## Từ câu SQL tới dòng kết quả

Bạn chỉ nói muốn lấy gì, còn tìm ở đâu, đọc thế nào là việc của PostgreSQL. Nhận một câu `SELECT`, nó làm lần lượt:

1. Kiểm tra câu viết đúng cú pháp, bảng và cột có thật. Chữ `notes` lúc nãy bị chặn ở đây, chưa dòng nào được đọc.
2. Chọn đường đi: đọc cả bảng, hay tra qua một mục lục có sẵn.
3. Đọc dữ liệu. Bảng được chia thành các trang 8 KB, mỗi lần đọc là đọc cả trang. Trang hay dùng được giữ lại trong bộ nhớ để khỏi đọc đĩa lần nữa.
4. Gửi các dòng kết quả về.

Xong nó chờ câu tiếp theo, không tắt đi như các chương trình bạn đã viết.

## Tự làm

Trang [Luyện SQL](https://steelreed.com/practice/sql/) chạy PostgreSQL ngay trong trình duyệt, bạn chưa cần cài gì. Database ở đó là của một cửa hàng: có `products`, `orders`, không có `expense`.

Bài đầu tiên: lấy tên và giá mọi sản phẩm, trong đó có một cột cần đổi tên bằng `AS`.

## Tự kiểm tra

::::deep[PostgreSQL cũng lưu dữ liệu vào file. Vậy nó khác file của Sổ chi tiêu ở đâu?]
Chỉ một chương trình được đụng vào các file đó, và mọi thay đổi phải đi qua nó. Vì vậy nó xếp được thứ tự cho nhiều người ghi cùng lúc, còn file của bạn thì ai ghi sau thắng.
::::

::::deep[Vì sao nên ghi tên cột thay cho `SELECT *` trong code?]
Máy chỉ gửi về thứ bạn dùng. Sau này bảng có thêm cột, câu của bạn vẫn trả về đúng những cột cũ.
::::

::::deep[Chuyện gì xảy ra nếu bạn `SELECT` từ một bảng không có thật?]
PostgreSQL báo lỗi `relation "…" does not exist` và không trả dòng nào. `relation` ở đây là cách nó gọi bảng.
::::

## Khi phỏng vấn hỏi

:::interview[Vì sao dùng database mà không lưu ra file?]{level=junior}
**Vì database lo sẵn ba việc rất khó tự viết: nhiều người ghi cùng lúc, tìm nhanh trong dữ liệu lớn, và không hỏng dữ liệu khi máy chết giữa chừng.**

Nó còn từ chối dữ liệu sai theo luật bạn khai báo. File vẫn hợp với thứ chỉ một chương trình dùng và ít khi sửa, ví dụ file cấu hình.
:::
