---
title: "Thực hành SQL: JOIN, GROUP BY và bẫy NULL trên database thư viện"
description: "Báo cáo cuối ngày của thư viện thiếu mất ba nhân viên mà không có lỗi nào hiện ra. Sửa dần một câu SQL để thấy LEFT JOIN mất dòng ở đâu, vì sao đếm rỗng lại ra 1, và vì sao một năm sau nó chạy mất 9 giây."
date: 2026-11-17
area: database
level: mid
access: pro
kind: practice
series: backend-fundamentals
tags: [left-join, group-by-having, window-functions, normalization, sargable]
---

> Cụm bài **Thực hành backend**: [1. Yêu cầu và thiết kế dữ liệu](/posts/pet-project-thuc-hanh) · [2. API và chống overbooking](/posts/pet-project-api-va-trien-khai) · [3. Ôn tập phỏng vấn](/posts/pet-project-thuc-hanh-phan-2) · [4. Đệ quy và sắp xếp](/posts/bai-tap-de-quy-va-sap-xep) · **5. Bài tập SQL** · [6. SQL trên database E-Learning](/posts/bai-tap-sql-e-learning)

:::summary
`LEFT JOIN` giữ đủ dòng bên trái, nhưng một điều kiện của bảng bên phải đặt trong `WHERE` là đủ làm mất chúng. Đưa điều kiện đó vào `ON`, đếm bằng một cột của bảng bên phải, và để yên cột ngày, đừng bọc nó trong hàm, thì số vừa đúng vừa dùng được index.
:::

::::sheet
### Thứ tự thực thi của câu SELECT
Câu SELECT chạy khác thứ tự viết. `WHERE` chạy trước `SELECT` nên không dùng được alias, còn `ORDER BY` chạy sau nên dùng được.

```mermaid
flowchart TD
  A["FROM / JOIN"] --> B["WHERE: lọc dòng"]
  B --> C["GROUP BY"]
  C --> D["HAVING: lọc nhóm"]
  D --> E["SELECT"]
  E --> F["DISTINCT"]
  F --> G["ORDER BY"]
  G --> H["LIMIT"]
```

### COUNT(cột) sau LEFT JOIN
Đề có chữ "kể cả … chưa có" thì dùng `LEFT JOIN` và đếm một cột của bảng bên phải. Dòng không khớp có cột đó là NULL nên không được đếm.

| Hàm | Đếm gì | NXB chưa có sách |
| --- | --- | --- |
| `COUNT(*)` | số dòng | 1 (sai) |
| `COUNT(b.book_id)` | giá trị khác NULL | 0 |
| `COUNT(DISTINCT col)` | giá trị khác nhau | 0 |

### Điều kiện của bảng bên phải đặt trong ON
`WHERE` chạy sau JOIN và loại dòng có bên phải là NULL. Điều kiện của bảng bên phải đặt ở đó biến `LEFT JOIN` thành `INNER JOIN`.

```sql
SELECT e.name, COUNT(i.invoice_no)
FROM employee e
LEFT JOIN book_invoice i
  ON i.emp_id = e.emp_id
 AND i.date_out >= CURDATE()
 AND i.date_out < CURDATE() + INTERVAL 1 DAY
GROUP BY e.emp_id, e.name;
```

### Viết điều kiện WHERE dùng được index
Bọc cột trong hàm như `DATE(col)` làm điều kiện thành **non-sargable**, tức là database phải tính hàm trên từng dòng và không tra được index.

- Sai: `DATEDIFF(NOW(), due_date) > 7`
- Đúng: `due_date < CURDATE() - INTERVAL 7 DAY`
- Hỏi "đã từng có chưa" thì dùng `EXISTS` để tránh dòng trùng
- Kiểm tra lại bằng `EXPLAIN`

### Normalization và denormalization
**Normalization** lưu mỗi thông tin ở một nơi để cập nhật không làm lệch dữ liệu. **Denormalization** lưu lặp để đọc nhanh hơn.

| Dạng | Vi phạm ví dụ |
| --- | --- |
| 1NF | `phones = "0901,0902"` |
| 2NF | `course_title` trong bảng đăng ký |
| 3NF | `dept_name` trong bảng `employee` |

### Ghi nhớ
- `WHERE` lọc dòng trước khi nhóm, `HAVING` lọc nhóm sau.
- Lọc được ở `WHERE` thì lọc ở đó để ít dòng phải nhóm.
- Top N giữ đồng hạng thì dùng `DENSE_RANK` hoặc `RANK`.
- Khi denormalize, phải có nơi chịu trách nhiệm đồng bộ các bản sao.
### Điểm phỏng vấn
- WHERE khác HAVING? → WHERE lọc dòng trước khi nhóm, HAVING lọc nhóm.
- ROW_NUMBER, RANK, DENSE_RANK? → Khi đồng hạng 2, chúng cho 1-2-3-4, 1-2-2-4 và 1-2-2-3.
- Vì sao `DATE(created_at) = CURDATE()` chậm dần? → Không dùng được index, hãy viết thành khoảng ngày.
### Lỗi thường gặp
- Dùng `COUNT(*)` sau LEFT JOIN làm dòng không khớp được đếm là 1.
- Lọc bảng bên phải trong `WHERE` nên kết quả không bao giờ có 0.
- Dùng alias của SELECT trong `WHERE` khi alias chưa tồn tại.
::::

Thư viện có 12 nhân viên đi làm hôm nay. Báo cáo cuối ngày có 9 dòng. Câu SQL AI viết là đây, chạy trên MySQL, không lỗi, không cảnh báo:

```sql
SELECT e.name, COUNT(*) AS invoices_today
FROM employee e
LEFT JOIN book_invoice i ON i.emp_id = e.emp_id
WHERE DATE(i.date_out) = CURRENT_DATE
GROUP BY e.emp_id, e.name;
```

Người viết biết phải dùng `LEFT JOIN` để giữ cả người chưa lập phiếu nào. Vậy mà ba người đó vẫn mất.

## Điều kiện WHERE làm mất dòng của LEFT JOIN

Database chạy câu lệnh theo thứ tự khác với thứ tự ta viết:

```mermaid
flowchart LR
  A["FROM / JOIN"] --> B["WHERE"] --> C["GROUP BY"] --> D["HAVING"] --> E["SELECT"] --> F["ORDER BY / LIMIT"]
```

`LEFT JOIN` làm đúng việc của nó: ba người không có phiếu vẫn còn, các cột của `book_invoice` mang giá trị NULL. Tới `WHERE`, phép so NULL với ngày hôm nay không ra đúng cũng không ra sai, nó ra UNKNOWN, và `WHERE` chỉ giữ những dòng đúng. Vì vậy một điều kiện trên bảng bên phải đặt ở `WHERE` là đủ biến `LEFT JOIN` thành join thường.

Điều kiện đó phải đặt trong `ON`. Ở đó nó chỉ quyết định phiếu nào được ghép vào, còn nhân viên thì giữ nguyên. Điều kiện trên bảng bên trái, ví dụ chỉ lấy nhân viên ca sáng, vẫn để ở `WHERE`. Còn điều kiện trên kết quả đếm, như "ai lập trên 20 phiếu", phải chờ nhóm xong nên nằm ở `HAVING`.

## COUNT(*) sau LEFT JOIN đếm người không có phiếu thành 1

Chuyển điều kiện xong, báo cáo đủ 12 dòng, nhưng ba người kia mỗi người có 1 phiếu. Người ấy vẫn chiếm một dòng sau khi join, dù phần bên phải trống, mà `COUNT(*)` thì đếm dòng. Đếm một cột của bảng bên phải, `COUNT(i.invoice_no)`, thì NULL bị bỏ qua và ra 0. Báo cáo sách theo nhà xuất bản hay sai kiểu này: nhà xuất bản mới ký, chưa có cuốn nào, mà hiện "1 sách".

Câu đã sửa:

```sql
SELECT e.emp_id, e.name, COUNT(i.invoice_no) AS invoices_today   -- người không có phiếu: 0
FROM employee e
LEFT JOIN book_invoice i
       ON i.emp_id = e.emp_id
      AND i.date_out >= CURRENT_DATE
      AND i.date_out <  CURRENT_DATE + INTERVAL 1 DAY
GROUP BY e.emp_id, e.name;                                       -- 12 dòng
```

PostgreSQL thì viết `INTERVAL '1 day'`. Khi duyệt một câu báo cáo, mình tìm chữ "kể cả" trong đề trước. Có chữ đó thì dữ liệu thử phải có một người chưa có gì, vì với dữ liệu đẹp thì bản sai và bản đúng cho ra cùng kết quả.

## Bọc cột ngày trong hàm làm truy vấn không dùng được index

Trong bản sửa còn một thay đổi nữa: `DATE(i.date_out) = CURRENT_DATE` thành một khoảng từ đầu ngày hôm nay tới trước đầu ngày mai. Kết quả như nhau, khác ở chỗ database có dùng được index hay không.

Báo cáo "quá hạn hơn 7 ngày" cho thấy không dùng được index thì chậm tới mức nào. Lúc ra mắt nó chạy 40 ms. Một năm sau `book_invoice` có 8 triệu dòng, nó mất 9 giây, và `EXPLAIN` ghi `type: ALL`, `rows: 8100000`, tức là đọc cả bảng. Điều kiện của nó là:

```sql
WHERE i.return_date IS NULL AND DATEDIFF(NOW(), i.due_date) > 7
```

Index trên `due_date` lưu các giá trị theo thứ tự của cột này. Ở đây cột bị bọc trong hàm, nên database phải tính `DATEDIFF` cho từng dòng rồi mới biết dòng nào cần. Chuyển phép tính sang vế bên kia thì cột đứng một mình:

```sql
WHERE i.return_date IS NULL AND i.due_date < CURRENT_DATE - INTERVAL 7 DAY
```

Thêm index `(return_date, due_date)` rồi xem lại `EXPLAIN`, `type` phải thành `range`. Điều kiện viết để index dùng được như vậy gọi là sargable. Nếu báo cáo đang làm nghẽn cả hệ thống thì chuyển nó sang bản replica trước, sửa câu SQL sau. Index xếp ra sao thì có ở [bài về index và hiệu năng](https://steelreed.com/posts/database-phan-3/).

## Bài tập

### Bài 1: Tìm thành viên chưa từng mượn sách bằng NOT IN

AI viết câu này, ghi "chạy trên cả MySQL lẫn PostgreSQL". Đúng là chạy, nhưng production trả về 0 dòng, trong khi có 300 thẻ chưa mượn lần nào. Cột `book_invoice.card_no` cho phép NULL. Lỗi ở đâu, cần ít nhất dữ liệu gì để dựng lại, và bạn sửa thế nào?

```sql
SELECT m.card_no, m.name
FROM member m
WHERE m.card_no NOT IN (SELECT card_no FROM book_invoice);
```

::::deep[Lời giải Bài 1]
Chỉ cần một phiếu có `card_no` NULL. Khi đó `11 NOT IN (10, NULL)` nghĩa là `11 <> 10 AND 11 <> NULL`, vế sau là UNKNOWN nên cả biểu thức là UNKNOWN, và thẻ nào cũng bị loại. Dựng lại với hai thành viên 10 và 11, một phiếu của thẻ 10, một phiếu không có thẻ: đúng ra phải thấy thẻ 11, thực tế rỗng.

```sql
SELECT m.card_no, m.name
FROM member m
WHERE NOT EXISTS (SELECT 1 FROM book_invoice i WHERE i.card_no = m.card_no);
```

`NOT EXISTS` chỉ hỏi có dòng nào khớp không, nên NULL không làm hỏng được. Nếu phiếu nào cũng bắt buộc có thẻ thì đặt luôn `NOT NULL` cho cột.
::::

### Bài 2: Chọn LIMIT hoặc DENSE_RANK để lấy top 3 khi bằng điểm

Thư viện tặng quà cho 3 thành viên mượn nhiều nhất tháng. Số lượt của năm người đứng đầu là 41, 38, 38, 38, 30. AI đưa hai cách: `ORDER BY total DESC LIMIT 3`, hoặc lấy những ai có `DENSE_RANK() OVER (ORDER BY total DESC) <= 3`. Bạn chọn cách nào?

::::deep[Lời giải Bài 2]
`LIMIT 3` trả đúng 3 người, nhưng hai trong ba người cùng 38 lượt được chọn tuỳ ý, chạy lại có thể ra người khác. `DENSE_RANK() <= 3` thì trả cả 5 người, vì hạng của họ là 1, 2, 2, 2, 3.

Chỉ có 3 phần quà nên mình dùng `LIMIT 3`, kèm luật phân hạng khi bằng điểm, ví dụ ai mượn trước thì xếp trên: `ORDER BY total DESC, first_borrow_at, card_no`. Luật này phải hỏi thư viện, đừng tự nghĩ ra. Nếu là bảng vinh danh ba mức điểm cao nhất, không giới hạn số người, thì `DENSE_RANK` mới đúng.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| aggregate function | /ˈæɡrɪɡət ˈfʌŋkʃn/ | hàm tổng hợp | "COUNT and AVG are aggregate functions, so I filter on them in HAVING." |
| correlated subquery | /ˈkɔːrəleɪtɪd ˈsʌbkwɪri/ | truy vấn con tương quan | "An EXISTS correlated subquery avoids duplicate rows from the join." |
| fan-out | /ˈfæn aʊt/ | nhân bản dòng khi join | "Joining down to lessons fans out the chapters, so I count distinct ids." |
| sargable | /ˈsɑːrɡəbl/ | dùng được index khi lọc | "Wrapping the column in DATE() makes the predicate non-sargable." |
| window function | /ˈwɪndoʊ ˈfʌŋkʃn/ | hàm cửa sổ | "I used DENSE_RANK as a window function to keep ties in the top five." |
| normalization | /ˌnɔːrmələˈzeɪʃn/ | chuẩn hoá dữ liệu | "Normalization removes update anomalies; denormalization trades them for read speed." |
| transitive dependency | /ˈtrænsətɪv dɪˈpendənsi/ | phụ thuộc bắc cầu | "Department name depends on department id, which is a transitive dependency." |
| cardinality | /ˌkɑːr.dəˈnæl.ə.ti/ | lực lượng quan hệ (1–1, 1–N, N–M) | "The cardinality between students and courses is many-to-many." |
| functional dependency | /ˈfʌŋk.ʃən.əl dɪˈpen.dən.si/ | phụ thuộc hàm | "Every column has a functional dependency on the primary key, so MySQL accepts the GROUP BY." |
