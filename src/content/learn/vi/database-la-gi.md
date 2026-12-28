---
title: Database là gì
goal: Hiểu vì sao dữ liệu cần một chương trình riêng trông coi, và đọc được nó bằng câu SELECT.
minutes: 14
---

Sổ chi tiêu của bạn đang lưu vào một file. Một người dùng thì ổn. Giờ hai người cùng mở app: cả hai đọc file, mỗi người thêm một dòng rồi ghi đè lại, người ghi sau xoá mất dòng của người ghi trước. File lớn tới 100.000 dòng thì tìm một khoản chi phải đọc từ đầu tới cuối. Máy mất điện giữa lúc ghi thì file có thể chỉ còn một nửa.

## Nói dễ hiểu

**Cơ sở dữ liệu** (database) là nơi giữ dữ liệu có tổ chức, do một chương trình riêng trông coi. Chương trình bạn sẽ học là **PostgreSQL**. Code của bạn không tự mở file nữa mà gửi yêu cầu cho nó.

Giống thư viện mà chỉ thủ thư được vào kho sách. Bạn đưa phiếu yêu cầu qua quầy. Có hai điểm giống: mọi người đều qua một quầy nên không ai làm rối việc của ai, và thủ thư biết cách tìm nhanh hơn việc lục từng kệ.

Phiếu yêu cầu viết bằng **SQL**. Bạn nói **muốn lấy gì**, còn lấy bằng cách nào là việc của PostgreSQL.

Dữ liệu nằm trong **bảng** (table). Bảng `expense` khá giống một `List<Expense>` trong Java: mỗi **dòng** (row) là một khoản chi, mỗi **cột** (column) là một thông tin như ngày, ghi chú, số tiền.

## Viết thử

Sổ chi tiêu mẫu có hai bảng: `category` là nhóm chi, `expense` là khoản chi. Xem bảng nhỏ trước:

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

Bảng `expense` có nhiều cột hơn, nên chỉ lấy hai cột cần xem:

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

| Phần | Nghĩa |
| --- | --- |
| `SELECT note, amount` | Các cột muốn lấy, cách nhau bằng dấu phẩy. Dấu `*` là mọi cột. |
| `FROM expense` | Lấy từ bảng nào. |
| `AS item` | Tên hiện ra trong kết quả. Tên cột trong bảng không đổi. |
| `;` | Hết một câu lệnh. |

`SELECT` viết hoa hay thường đều chạy. Viết hoa từ khoá là thói quen cho dễ nhìn. Có một dòng trống ở cột `item`: khoản chi đó không có ghi chú.

Bạn chưa cần cài gì. Trang [Luyện SQL](https://steelreed.com/practice/sql/) chạy PostgreSQL ngay trong trình duyệt. Ở đó là database của một cửa hàng, có bảng `products`, `orders`, không có bảng `expense`.

## Bên trong máy

PostgreSQL là một chương trình chạy liên tục, chờ người khác gửi câu SQL tới. Nó vẫn lưu dữ liệu trong file trên đĩa, nhưng chỉ mình nó được đụng vào các file đó.

```mermaid
flowchart LR
    A["App trên máy An"] -->|"câu SQL"| P["PostgreSQL"]
    B["App trên máy Bình"] -->|"câu SQL"| P
    P -->|"đọc, ghi"| D[("File trên đĩa")]
```

Nhận một câu `SELECT`, nó làm bốn việc:

1. Kiểm tra câu viết đúng cú pháp, bảng và cột có thật.
2. Chọn đường đi: đọc cả bảng, hay tra qua một mục lục có sẵn.
3. Đọc dữ liệu. Bảng được chia thành các **trang** 8 KB, mỗi lần đọc là đọc cả trang. Trang hay dùng được giữ trong bộ nhớ để khỏi đọc đĩa lại.
4. Gửi các dòng kết quả về.

Nhờ mọi yêu cầu đi qua một chỗ, ba vấn đề ở đầu bài có lời giải. Hai người cùng thêm khoản chi thì mỗi người thêm **một dòng**, không ai ghi đè cả file. Tìm kiếm có mục lục, là bài Index. Mất điện giữa chừng có nhật ký để khôi phục, là bài Transaction.

## Chỗ hay sai

**Gõ sai tên cột.**

```sql fails
SELECT notes, amount
FROM expense;
```

```output
ERROR:  column "notes" does not exist
HINT:  Perhaps you meant to reference the column "expense.note".
```

PostgreSQL dừng ở bước 1, chưa đọc dòng nào. Dòng `HINT` đoán giúp bạn tên đúng, nên hãy đọc hết thông báo.

**Đặt tên cột trong nháy đơn.** Câu này chạy được nhưng ra kết quả lạ:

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

Trong SQL, thứ nằm trong nháy đơn là **một đoạn chữ**, giống `"name"` trong Java. Bạn bảo máy in chữ đó cho mỗi dòng của bảng, và nó làm đúng như vậy. Tên cột thì để trần: `SELECT name`.

## Tự làm

Lấy tên và giá mọi sản phẩm của cửa hàng. Bài cần đổi tên một cột bằng `AS`.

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
