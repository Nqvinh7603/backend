---
title: "Database: ERD, foreign key, JOIN và GROUP BY"
description: "Dashboard báo khách Lan chi 45 triệu, kế toán cộng ra 15 triệu, câu SQL không báo lỗi gì. Lần theo con số đó để hiểu các bảng nối với nhau thế nào, vì sao JOIN làm số dòng nhân lên, và cách viết báo cáo cho đúng."
date: 2026-11-17
area: database
level: junior
access: free
kind: concept
series: backend-fundamentals
tags: [erd, foreign-key, join, group-by, sql-execution-order]
---

> Cụm bài **Database**: [1. Bảng và SQL cơ bản](/posts/database) · **2. ERD, JOIN, GROUP BY** · [3. Chuẩn hoá](/posts/database-phan-2) · [4. Bài tập thư viện](/posts/database-bai-tap-thu-vien) · [5. Index và hiệu năng truy vấn](/posts/database-phan-3) · [6. Transaction và locking](/posts/transaction-isolation-locking)

:::summary
`JOIN` tạo ra một bảng mới, mỗi dòng là một cặp khớp nhau, nên số dòng có thể nhân lên và tổng tiền nhân theo. Cần cộng từ hai bảng con thì gom mỗi bảng về một dòng cho mỗi khách trước, xong mới nối. Muốn giữ cả khách chưa mua gì thì dùng `LEFT JOIN` và đừng lọc bảng bên phải ở `WHERE`.
:::

::::sheet
### Quan hệ 1-1, 1-n, n-n trong ERD
**ERD** là bản vẽ thực thể, thuộc tính và quan hệ, vẽ trước khi viết `CREATE TABLE`. Mỗi quan hệ được cài bằng một **foreign key** (FK) hoặc một bảng trung gian.

| Quan hệ | Ví dụ | Cài đặt |
| --- | --- | --- |
| 1-1 | Sinh viên và thẻ | FK kèm `UNIQUE` |
| 1-n | Khoá học có nhiều chương | FK ở bảng phía nhiều |
| n-n | Sinh viên và môn học | Bảng trung gian, PK ghép |

### ON DELETE: NO ACTION, CASCADE và SET NULL
Mặc định (`NO ACTION`), database không cho xoá dòng cha còn dòng con. `CASCADE` xoá luôn dòng con, `SET NULL` đặt FK con về NULL.

- Dữ liệu quan trọng như đơn hàng nên giữ mặc định.
- Với `CASCADE`, một lệnh `DELETE` có thể xoá nghìn dòng.
- MySQL tự tạo index cho cột FK, PostgreSQL thì không.

### INNER JOIN và LEFT JOIN
`INNER JOIN` chỉ giữ các cặp dòng khớp điều kiện `ON`. `LEFT JOIN` giữ mọi dòng bảng trái, dòng không khớp thì cột bảng phải là NULL.

```sql
-- Mọi sinh viên, ai không mượn thì NULL
SELECT s.name, b.title
FROM student s
LEFT JOIN book b
  ON b.borrower_id = s.id
 AND b.year > 2020; -- đặt ở ON, không ở WHERE
```

### GROUP BY, WHERE và HAVING
`WHERE` lọc từng dòng trước khi gom nhóm. `HAVING` lọc nhóm theo kết quả tổng hợp như `SUM`, `COUNT`.

```sql
SELECT customer_id, SUM(total) AS spent
FROM orders
WHERE status = 'PAID'
GROUP BY customer_id
HAVING SUM(total) > 10000000;
```

### Thứ tự thực thi câu SELECT
Về logic, database xử lý `FROM` trước `SELECT`. Vì thế `WHERE` không dùng được alias, còn `ORDER BY` thì dùng được.

```mermaid
flowchart TD
  A["FROM + JOIN"] --> B["WHERE"]
  B --> C["GROUP BY"]
  C --> D["HAVING"]
  D --> E["SELECT, DISTINCT"]
  E --> F["ORDER BY"]
  F --> G["LIMIT"]
```

### Ghi nhớ
- Quan hệ 1-1 mà FK thiếu `UNIQUE` thì thành 1-n.
- Bảng n-n dùng PK ghép và thêm index cho FK thứ hai.
- Sau `LEFT JOIN`, đếm bằng `COUNT(cột bảng phải)`.
- Cột ở `SELECT` phải nằm trong `GROUP BY` hoặc hàm tổng hợp.
### Điểm phỏng vấn
- WHERE khác HAVING thế nào? → WHERE lọc dòng trước, HAVING lọc nhóm sau.
- Vì sao WHERE không dùng được alias? → WHERE chạy trước SELECT nên alias chưa có.
- Cài đặt quan hệ n-n thế nào? → Bảng trung gian có PK ghép hai FK.
### Lỗi thường gặp
- Đặt điều kiện bảng phải ở `WHERE` làm `LEFT JOIN` thành `INNER JOIN`.
- Join hai bảng con 1-n cùng lúc gây **fan-out**, `SUM` bị nhân lên.
- MySQL 8 báo lỗi 1055 với `SELECT * ... GROUP BY age`.
::::

Dashboard báo khách Lan chi 45 triệu tháng này. Kế toán cộng từng đơn ra 15 triệu. Câu SQL phía sau chạy 20 ms, không báo lỗi, test cũng xanh. Lan có 5 đơn hàng và lưu 3 địa chỉ giao, còn khách trong dữ liệu test thì ai cũng chỉ có một địa chỉ.

45 đúng bằng 15 nhân 3, và 3 là số địa chỉ. Muốn biết vì sao địa chỉ lại nhân được tiền thì xem ba bảng này nối với nhau thế nào đã.

## Quan hệ 1-n, foreign key và ERD

Một khách có nhiều đơn, mỗi đơn thuộc về một khách. Quan hệ này gọi là một-nhiều (1-n). Để lưu nó, mỗi dòng trong bảng `orders` có cột `customer_id` ghi id của khách. Cột trỏ sang bảng khác như vậy là khoá ngoại (foreign key), và database sẽ không nhận một đơn trỏ tới khách không tồn tại. Bảng `address` cũng vậy. Khoá ngoại luôn nằm ở phía "nhiều".

Còn hai kiểu nữa. Mỗi người dùng có một hồ sơ là một-một, khoá ngoại thêm `UNIQUE` để không ai có hai hồ sơ. Sinh viên và môn học là nhiều-nhiều, nên cần một bảng đứng giữa, mỗi dòng là một cặp sinh viên và môn.

Vẽ các bảng thành ô rồi kẻ đường nối trước khi gõ `CREATE TABLE`, bạn có một bản ERD (entity relationship diagram). Đầu đường có hình chân chim nghĩa là "nhiều".

Khoá ngoại còn quyết định điều gì xảy ra khi xoá. Mặc định, khách còn đơn thì database không cho xoá. Thêm `ON DELETE CASCADE` thì xoá khách là mất luôn mọi đơn của họ. Mình chỉ dùng nó cho thứ vô nghĩa khi đứng một mình, như các món trong giỏ hàng.

## JOIN hai bảng con làm số dòng nhân lên (fan-out)

`JOIN` ghép dòng của hai bảng theo điều kiện viết sau `ON`. Lúc mới học dễ nghĩ rằng nó tra thêm thông tin cho từng đơn. Thật ra nó tạo ra một bảng mới, mỗi dòng là một cặp khớp nhau. Nối Lan với đơn hàng được 5 dòng. Nối tiếp với địa chỉ thì mỗi dòng trong 5 dòng đó khớp với cả 3 địa chỉ.

```mermaid
flowchart LR
  C["1 khách"] --> O["5 đơn"]
  C --> A["3 địa chỉ"]
  O --> J["JOIN cả hai: 15 dòng"]
  A --> J
  J --> S["SUM(total) gấp 3"]
```

`GROUP BY c.id` gom 15 dòng ấy lại thành một dòng cho Lan, và `SUM` cộng mỗi đơn ba lần. Database làm đúng thứ được bảo nên chẳng có lỗi nào hiện ra. Lỗi này có tên là fan-out.

Trước khi viết `SUM` hay `COUNT`, mình tự hỏi mỗi dòng lúc này đại diện cho cái gì. Chưa nối địa chỉ thì là một đơn. Nối rồi thì là một đơn đi với một địa chỉ, và cộng tiền trên những dòng như vậy là sai.

## GROUP BY trong subquery trước khi JOIN

```sql
-- Sai: 5 đơn × 3 địa chỉ = 15 dòng, SUM gấp ba
SELECT c.id, SUM(o.total) AS spent, COUNT(a.id) AS addresses
FROM customer c
JOIN orders o  ON o.customer_id = c.id
JOIN address a ON a.customer_id = c.id
GROUP BY c.id;

-- Đúng: mỗi bảng con gom về một dòng mỗi khách rồi mới join
SELECT c.id, COALESCE(o.spent, 0) AS spent, COALESCE(a.addresses, 0) AS addresses
FROM customer c
LEFT JOIN (SELECT customer_id, SUM(total) AS spent
           FROM orders WHERE status = 'PAID'
           GROUP BY customer_id) o ON o.customer_id = c.id
LEFT JOIN (SELECT customer_id, COUNT(*) AS addresses
           FROM address GROUP BY customer_id) a ON a.customer_id = c.id;
```

Với dữ liệu của Lan, câu đầu ra 45.000.000 và 15 địa chỉ, câu sau ra 15.000.000 và 3. Phần trong ngoặc là câu truy vấn con (subquery). Nó cho ra một bảng tạm, trong đó mỗi khách chỉ còn một dòng, nên nối vào không nhân lên được nữa.

Trên mạng có người chữa bằng `SUM(DISTINCT o.total)`. Đừng dùng, vì Lan có hai đơn cùng giá 3 triệu thì một đơn sẽ bị bỏ.

## LEFT JOIN giữ cả khách chưa có đơn

`JOIN` thường, tên đầy đủ là `INNER JOIN`, chỉ giữ dòng có cặp, nên khách chưa có đơn sẽ biến mất khỏi báo cáo. `LEFT JOIN` giữ mọi dòng của bảng bên trái, ai không có cặp thì các ô bên phải là NULL, tức là trống. `COALESCE(o.spent, 0)` đổi ô trống đó thành 0.

Có một lỗi hay gặp làm `LEFT JOIN` mất tác dụng. Nếu bạn viết `WHERE o.status = 'PAID'` ở cuối câu, khách chưa mua có `o.status` là NULL, không khớp, và bị loại. Đặt điều kiện đó sau `ON`, hoặc trong câu con như ở trên. Đếm cũng vậy, `COUNT(*)` đếm luôn dòng trống nên khách không có đơn nào hiện số 1. Đếm một cột của bảng bên phải, `COUNT(o.id)`, thì ra 0.

## HAVING lọc nhóm theo tổng, WHERE lọc từng dòng

Giả sử chỉ cần những khách chi trên 10 triệu. Viết `WHERE SUM(total) > 10000000` thì database báo lỗi, vì `WHERE` lọc từng dòng trước khi `GROUP BY` gom nhóm, lúc đó chưa có tổng nào để so. Lọc theo tổng của nhóm thì dùng `HAVING SUM(total) > 10000000`. `SELECT` tuy đứng đầu nhưng chạy sau cả `HAVING`, nên `WHERE` cũng không biết tên `spent` bạn đặt ở đó.

Bài tiếp theo nói về [chuẩn hoá](https://steelreed.com/posts/database-phan-2/), tức là chia dữ liệu ra bảng nào cho đúng.

## Bài tập

### Bài 1: Tìm lỗi LEFT JOIN trong báo cáo AI viết

Bạn cần danh sách mọi khách, kèm doanh thu từ đơn đã thanh toán tính từ đầu năm 2026 và số phiếu hỗ trợ. AI đưa câu này, ghi thêm "dùng LEFT JOIN nên không sót khách nào". Tìm lỗi, nghĩ ra dữ liệu làm lỗi lộ ra, rồi sửa.

```sql
SELECT c.name, SUM(o.total) AS revenue, COUNT(t.id) AS tickets
FROM customer c
LEFT JOIN orders o ON o.customer_id = c.id
LEFT JOIN ticket t ON t.customer_id = c.id
WHERE o.status = 'PAID' AND o.created_at >= '2026-01-01'
GROUP BY c.id, c.name;
```

::::deep[Lời giải Bài 1]
Câu này có cả hai lỗi trong bài. `WHERE o.status = 'PAID'` loại mọi khách không có đơn. Đơn và phiếu hỗ trợ là hai bảng con được nối cùng lúc, nên khách có 2 đơn và 3 phiếu thành 6 dòng, doanh thu gấp ba còn số phiếu gấp đôi.

Dữ liệu để thử: khách A có 2 đơn đã trả (100 và 200) cùng 3 phiếu, khách B không có gì. Kết quả đúng là A = (300, 3) và B = (0, 0). Câu của AI cho A = (900, 6) và không có B.

Sửa theo mẫu ở trên: một câu con gom `orders`, điều kiện `PAID` và ngày nằm bên trong, một câu con gom `ticket`, `LEFT JOIN` cả hai vào `customer` rồi `COALESCE` về 0.
::::

### Bài 2: ON DELETE CASCADE xoá nhầm 41.000 dòng

Quản trị viên chạy `DELETE FROM teacher WHERE id = 17` cho một giáo viên đã nghỉ việc, không có lỗi gì. Một giờ sau mới thấy 6 khoá học, 3.200 dòng `enrollment` (đăng ký học) và 41.000 dòng `lesson_progress` (tiến độ học) biến mất. Tuần trước AI viết một migration đặt `ON DELETE CASCADE` trên mọi khoá ngoại "cho sạch". Chuyện gì đã xảy ra, 15 phút đầu làm gì, và sửa gốc ở đâu?

::::deep[Lời giải Bài 2]
Xoá giáo viên kéo theo khoá học, khoá học kéo theo chương, bài học, tiến độ học và cả đăng ký học. Database chỉ làm theo những gì đã khai.

Trước hết tắt chức năng xoá giáo viên. Sau đó khôi phục bản sao lưu cùng nhật ký thay đổi (binlog của MySQL) tới ngay trước câu `DELETE`, làm trên một máy database riêng, rồi chép những dòng đã mất về.

Về lâu dài, `course.teacher_id` nên là `SET NULL` hoặc `RESTRICT`. Khoá ngoại tới `enrollment` và `lesson_progress` giữ mặc định, không cho xoá lan. Giáo viên nghỉ việc thì chỉ đổi trạng thái thành `INACTIVE`, không cần xoá.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| entity | /ˈentɪti/ | thực thể | "I started by listing the core entities: user, course, and enrollment." |
| attribute | /ˈætrɪbjuːt/ | thuộc tính | "Each attribute becomes a column with a concrete data type." |
| relationship | /rɪˈleɪʃnʃɪp/ | quan hệ | "It's a many-to-many relationship, so I added a junction table." |
| foreign key | /ˈfɒrən kiː/ | khoá ngoại | "The foreign key lives on the 'many' side of a one-to-many relationship." |
| junction table | /ˈdʒʌŋkʃn ˈteɪbl/ | bảng trung gian | "The junction table has a composite primary key on both foreign keys." |
| referential integrity | /ˌrefəˈrenʃl ɪnˈteɡrəti/ | toàn vẹn tham chiếu | "Referential integrity guarantees that every order points to a real customer." |
| aggregate function | /ˈæɡrɪɡət ˈfʌŋkʃn/ | hàm tổng hợp | "Aggregate functions like COUNT and AVG ignore NULL values." |
| clause | /klɔːz/ | mệnh đề | "The HAVING clause filters groups, while WHERE filters rows." |
| cardinality | /ˌkɑːdɪˈnæləti/ | lực lượng quan hệ / số giá trị khác nhau | "The cardinality between student and card is one-to-one." |
| fan-out | /ˈfæn aʊt/ | nhân dòng khi join | "Joining two child tables caused a fan-out, so the totals were doubled." |
| anti-join | /ˈænti dʒɔɪn/ | lấy dòng bên trái **không** có dòng khớp bên phải | "I'd write it as an anti-join with NOT EXISTS instead of NOT IN." |
| conditional aggregation | /kənˈdɪʃənl ˌæɡrɪˈɡeɪʃn/ | tổng hợp có điều kiện trong một lần quét | "With conditional aggregation I get all three counts in a single pass." |
| grain | /ɡreɪn/ | độ hạt: mỗi dòng kết quả đại diện cho cái gì | "After the join the grain changed from one order to one order-address pair." |
