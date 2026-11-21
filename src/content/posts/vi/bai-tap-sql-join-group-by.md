---
title: "Thực hành SQL: JOIN, GROUP BY và chuẩn hoá qua 15 câu trên database thư viện"
description: "Ôn ERD, các loại JOIN, GROUP BY/HAVING, thứ tự thực thi SELECT và chuẩn hoá, rồi giải 15 câu SQL trên database thư viện kèm các bẫy LEFT JOIN, COUNT và điều kiện non-sargable."
date: 2026-11-17
area: database
level: mid
kind: practice
series: backend-fundamentals
tags: [left-join, group-by-having, window-functions, normalization, sargable]
---

> Cụm bài **Thực hành backend**: [1. Yêu cầu và thiết kế dữ liệu](/posts/pet-project-thuc-hanh) · [2. API và chống overbooking](/posts/pet-project-api-va-trien-khai) · [3. Ôn tập phỏng vấn](/posts/pet-project-thuc-hanh-phan-2) · [4. Đệ quy và sắp xếp](/posts/bai-tap-de-quy-va-sap-xep) · **5. Bài tập SQL** · [6. SQL trên database E-Learning](/posts/bai-tap-sql-e-learning)

Bài này ôn nhanh phần database của buổi thực hành rồi giải 15 câu SQL trên database thư viện; ở nhiều câu đáp án gốc sai và mình ghi rõ sai ở đâu, vì sao. Làm xong, bạn viết được JOIN, GROUP BY/HAVING đúng và nhận ra ba bẫy hay gặp: LEFT JOIN, `COUNT` và điều kiện không dùng được index. Lý thuyết đầy đủ ở các bài [Database](/posts/database); bộ 9 câu trên database E-Learning (rating, tiến độ học, tài khoản bị khoá) ở [phần 6](/posts/bai-tap-sql-e-learning).

:::summary
- Thứ tự logic của SELECT: FROM/JOIN → WHERE → GROUP BY → HAVING → SELECT → DISTINCT → ORDER BY → LIMIT.
- `WHERE` lọc dòng trước khi nhóm, `HAVING` lọc nhóm sau khi tổng hợp.
- Đề có chữ "kể cả … chưa có" thì dùng `LEFT JOIN` và đếm `COUNT(cột_bên_phải)`, không phải `COUNT(*)`.
- Bẫy số 1: điều kiện trên bảng bên phải đặt trong `WHERE` biến LEFT JOIN thành INNER JOIN. Đặt nó trong `ON`.
- Đừng bọc cột trong hàm (`DATE(col)`, `DATEDIFF`): viết thành khoảng giá trị để dùng được index.
- "Đã từng có" dùng `EXISTS`: không sinh dòng trùng, dừng ở dòng khớp đầu tiên.
- Đánh đổi: chuẩn hoá để tránh dị thường khi cập nhật, phi chuẩn hoá có chủ đích để đọc nhanh.

**Hình dung:** câu SELECT là một dây chuyền: gom nguyên liệu (FROM/JOIN), loại bớt (WHERE), chia rổ (GROUP BY), bỏ rổ không đạt (HAVING), rồi mới dán nhãn và xếp thứ tự.
:::

::::sheet
### Thứ tự chạy của SELECT
Câu SELECT chạy theo **thứ tự logic** khác thứ tự viết. Vì vậy alias của SELECT không dùng được trong `WHERE`, nhưng dùng được trong `ORDER BY`.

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

### Đếm đúng sau LEFT JOIN
Đề có chữ "**kể cả … chưa có**" thì dùng LEFT JOIN và đếm cột bên phải. Dòng không khớp có bên phải NULL.

| Hàm | Đếm gì | NXB chưa có sách |
| --- | --- | --- |
| `COUNT(*)` | số dòng | 1 (sai) |
| `COUNT(b.book_id)` | dòng có giá trị | 0 |
| `COUNT(DISTINCT col)` | giá trị khác nhau | 0 |

### Lọc bảng phải trong ON
`WHERE` chạy sau JOIN và loại dòng NULL, nên điều kiện trên bảng bên phải đặt trong `WHERE` biến LEFT JOIN thành **INNER JOIN**.

```sql
SELECT e.name, COUNT(i.invoice_no)
FROM employee e
LEFT JOIN book_invoice i
  ON i.emp_id = e.emp_id
 AND i.date_out >= CURDATE()
 AND i.date_out < CURDATE() + INTERVAL 1 DAY
GROUP BY e.emp_id, e.name;
```

### Viết điều kiện dùng được index
Bọc cột trong hàm (`DATE(col)`, `DATEDIFF`) làm điều kiện **non-sargable**: DB phải tính hàm trên từng dòng thay vì tra index.

- Sai: `DATEDIFF(NOW(), due_date) > 7`
- Đúng: `due_date < CURDATE() - INTERVAL 7 DAY`
- "Đã từng có": `EXISTS`, không sinh dòng trùng
- Kiểm tra bằng `EXPLAIN`

### Chuẩn hoá và phi chuẩn hoá
**Chuẩn hoá** để mỗi sự thật lưu một nơi, tránh dị thường khi cập nhật. Phi chuẩn hoá có chủ đích để đọc nhanh.

| Dạng | Vi phạm ví dụ |
| --- | --- |
| 1NF | `phones = "0901,0902"` |
| 2NF | `course_title` trong bảng đăng ký |
| 3NF | `dept_name` trong bảng `employee` |

### Ghi nhớ
- `WHERE` lọc dòng trước khi nhóm, `HAVING` lọc nhóm sau.
- Lọc được ở `WHERE` thì lọc ở `WHERE`: ít dòng để nhóm.
- Top N giữ đồng hạng: `DENSE_RANK` hoặc `RANK`.
- Phi chuẩn hoá phải biết ai giữ dữ liệu đồng bộ.
### Điểm phỏng vấn
- WHERE khác HAVING? → Lọc dòng trước nhóm, so với lọc nhóm sau tổng hợp.
- ROW_NUMBER, RANK, DENSE_RANK? → 1-2-3-4, 1-2-2-4, 1-2-2-3 khi đồng điểm.
- `DATE(created_at) = CURDATE()` chậm dần? → Non-sargable; viết lại thành khoảng trên cột.
### Lỗi thường gặp
- `COUNT(*)` sau LEFT JOIN: đếm dòng không khớp thành 1.
- Lọc bảng bên phải trong `WHERE`, kết quả không bao giờ có 0.
- Dùng alias của SELECT trong `WHERE`: alias chưa tồn tại.
::::

## 1. Ôn tập database

**Ý chính:** quan hệ trong ERD quyết định join qua đâu, loại JOIN quyết định dòng nào được giữ, còn thứ tự thực thi logic giải thích vì sao `WHERE` và `HAVING` khác nhau. Chi tiết ở bài [Database](/posts/database).

**ERD** (Entity Relationship Diagram) mô tả dữ liệu bằng **thực thể** (entity, sẽ thành bảng), **thuộc tính** (attribute, là cột, trong đó có khoá chính) và **quan hệ** (relationship). Mỗi quan hệ có **lực lượng** (cardinality — một bên ứng với bao nhiêu bên kia):

| Lực lượng | Ví dụ | Cài đặt |
| --- | --- | --- |
| 1–1 | một user có một hồ sơ | khoá ngoại unique (hoặc dùng chung khoá chính) |
| 1–N | một khách hàng có nhiều đơn hàng | khoá ngoại ở phía "nhiều" |
| N–M | sinh viên và khoá học | bảng nối có hai khoá ngoại |

**Các loại JOIN:**

```mermaid
flowchart LR
  I[INNER JOIN<br/>chỉ dòng khớp ở cả hai bảng]
  L[LEFT JOIN<br/>mọi dòng bảng trái + phần khớp bên phải, không khớp thì NULL]
  R[RIGHT JOIN<br/>ngược lại của LEFT]
  F[FULL OUTER JOIN<br/>tất cả hai bên - MySQL không có, giả lập bằng LEFT UNION RIGHT]
  C[CROSS JOIN<br/>tích Descartes]
  S[SELF JOIN<br/>bảng join với chính nó]
```

**GROUP BY, HAVING, hàm tổng hợp:**

- Hàm tổng hợp (`COUNT`, `SUM`, `AVG`, `MIN`, `MAX`) gộp nhiều dòng thành một giá trị.
- `GROUP BY` chia dòng thành nhóm để tổng hợp theo từng nhóm.
- `WHERE` lọc **dòng trước** khi nhóm; `HAVING` lọc **nhóm sau** khi tổng hợp.
- `COUNT(*)` đếm dòng, `COUNT(col)` bỏ qua NULL. Điều này quyết định kết quả của LEFT JOIN.

**Thứ tự thực thi logic của một câu SELECT:**

```mermaid
flowchart LR
  A[FROM / JOIN] --> B[WHERE] --> C[GROUP BY] --> D[HAVING] --> E[SELECT<br/>tính biểu thức, alias, window function] --> F[DISTINCT] --> G[ORDER BY] --> H[LIMIT / OFFSET]
```

Hệ quả:

- Không dùng được alias của SELECT trong WHERE (alias chưa tồn tại); dùng được trong ORDER BY.
- MySQL nới lỏng, cho phép alias trong HAVING. PostgreSQL và chuẩn SQL thì không.
- Đây là thứ tự *logic*; optimizer có thể thực thi khác miễn kết quả giống.

**Chuẩn hoá** (tách bảng để mỗi sự thật chỉ lưu một nơi):

| Dạng | Yêu cầu | Sai | Đúng |
| --- | --- | --- | --- |
| **1NF** | mỗi ô chứa một giá trị nguyên tử, không có nhóm lặp | cột `phones = "0901,0902"` | bảng `user_phone(user_id, phone)` |
| **2NF** | đạt 1NF, mọi cột không khoá phụ thuộc vào **toàn bộ** khoá chính (chỉ có ý nghĩa với khoá ghép) | `enrollment(student_id, course_id, course_title)`: `course_title` chỉ phụ thuộc `course_id` | chuyển `course_title` về bảng `course` |
| **3NF** | đạt 2NF và không có **phụ thuộc bắc cầu** (cột không khoá phụ thuộc vào cột không khoá khác) | `employee(id, dept_id, dept_name)`: `dept_name` phụ thuộc `dept_id` | tách bảng `department` |

:::tradeoff[Chuẩn hoá hay phi chuẩn hoá có chủ đích]{level=senior}
Chuẩn hoá để tránh dị thường khi cập nhật. **Phi chuẩn hoá có chủ đích** (lưu sẵn tổng, snapshot giá trong đơn hàng, bảng đọc cho báo cáo) để đọc nhanh, miễn là biết ai chịu trách nhiệm giữ dữ liệu đồng bộ.
:::

## Bài tập

### Bài 1 — SQL trên cơ sở dữ liệu thư viện (15 câu)

Đề cho một database thư viện: sách, nhà xuất bản, thành viên (thẻ thư viện), nhân viên và phiếu mượn. Mình đặt lại tên theo snake_case và **thêm cột `return_date`**: đề hỏi "chưa trả" và "trả không trễ hạn", không có ngày trả thì không trả lời đúng được.

```sql
publisher(pub_id PK, name, city)
book(book_id PK, title, pub_id FK, price, type)
member(card_no PK, name, address, phone)

employee(emp_id PK, name)
book_invoice(invoice_no PK, book_id FK, card_no FK, emp_id FK,
             date_out DATE, due_date DATE, return_date DATE NULL)  -- mỗi phiếu là một cuốn sách
```

Tự viết câu SQL trước rồi mới mở lời giải. Ba bẫy đáng nhớ nhất nằm dưới câu 2, 12 và 13.

**Câu 1. Sách đã được mượn ít nhất một lần, kèm tên nhà xuất bản.**

::::deep[Lời giải câu 1: EXISTS thay vì JOIN + DISTINCT]
```sql
SELECT b.title, p.name AS publisher
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
WHERE EXISTS (SELECT 1 FROM book_invoice i WHERE i.book_id = b.book_id);
```

`EXISTS` dừng ngay khi tìm thấy một phiếu và không tạo dòng trùng. Cách `JOIN ... DISTINCT title` sẽ gộp nhầm hai cuốn khác nhau nhưng trùng tên.
::::

**Câu 2. Số sách mỗi nhà xuất bản đã xuất bản** (kể cả nhà xuất bản chưa có sách nào).

::::deep[Lời giải câu 2: LEFT JOIN và COUNT(b.book_id)]
```sql
SELECT p.pub_id, p.name, COUNT(b.book_id) AS total_books
FROM publisher p
LEFT JOIN book b ON b.pub_id = p.pub_id
GROUP BY p.pub_id, p.name;
```
::::

:::pitfall[COUNT(*) sau LEFT JOIN đếm cả dòng không khớp thành 1]{level=mid}
Khi đếm qua `LEFT JOIN` (ví dụ số sách của mỗi nhà xuất bản), dùng `COUNT(b.book_id)` chứ không phải `COUNT(*)`. Nhà xuất bản không có sách vẫn có một dòng (bên phải NULL), nên `COUNT(*)` đếm thành 1.
:::

**Câu 3. Sách có giá cao hơn giá trung bình, kèm nhà xuất bản.**

::::deep[Lời giải câu 3: subquery tính AVG]
```sql
SELECT b.title, p.name AS publisher, b.price
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
WHERE b.price > (SELECT AVG(price) FROM book);
```
::::

**Câu 4. Mọi thành viên và số sách họ đã mượn** (kể cả người chưa mượn).

::::deep[Lời giải câu 4: LEFT JOIN và COUNT(i.invoice_no)]
```sql
SELECT m.card_no, m.name, COUNT(i.invoice_no) AS total_borrowed
FROM member m
LEFT JOIN book_invoice i ON i.card_no = m.card_no
GROUP BY m.card_no, m.name;
```
::::

**Câu 5. Sách đắt nhất và rẻ nhất, kèm nhà xuất bản** (lấy hết nếu có nhiều cuốn đồng giá).

::::deep[Lời giải câu 5: RANK() hai chiều]
```sql
SELECT title, publisher, price
FROM (
  SELECT b.title, p.name AS publisher, b.price,
         RANK() OVER (ORDER BY b.price DESC) AS r_desc,
         RANK() OVER (ORDER BY b.price ASC)  AS r_asc
  FROM book b JOIN publisher p ON p.pub_id = b.pub_id
) t
WHERE r_desc = 1 OR r_asc = 1;
```

`RANK()` là window function — hàm tính trên một "cửa sổ" các dòng liên quan mà không gộp chúng lại như `GROUP BY`.

:::tradeoff[Lấy giá trị lớn nhất và nhỏ nhất: window function hay hai subquery]{level=mid}
Lấy các dòng có giá lớn nhất và nhỏ nhất (giữ cả các dòng đồng giá): hai subquery `price = (SELECT MAX(...)) OR price = (SELECT MIN(...))` cũng đúng. Window function `RANK() OVER (ORDER BY price ...)` (MySQL 8+) chỉ quét bảng một lần.
:::
::::

**Câu 6. Tổng số sách mà tất cả các nhà xuất bản đã xuất bản.**

::::deep[Lời giải câu 6: một con số tổng]
Đề gốc ghi câu này gần như trùng câu 2; mình hiểu là *một con số tổng*:

```sql
SELECT COUNT(*) AS total_books FROM book WHERE pub_id IS NOT NULL;
```
::::

**Câu 7. Sách có ít nhất một lần mượn được trả đúng hạn, kèm nhà xuất bản.**

::::deep[Lời giải câu 7: so return_date với due_date]
```sql
SELECT b.title, p.name AS publisher
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
WHERE EXISTS (
  SELECT 1 FROM book_invoice i
  WHERE i.book_id = b.book_id
    AND i.return_date IS NOT NULL
    AND i.return_date <= i.due_date
);
```

Đính chính: đáp án gốc so `due_date >= date_out`. Điều kiện này gần như luôn đúng (hạn trả luôn sau ngày mượn) nên không nói gì về việc trễ hạn. "Không trễ" phải so **ngày trả thực tế** với hạn trả.
::::

**Câu 8. Thành viên đã mượn sách và số sách đã mượn, giảm dần.**

::::deep[Lời giải câu 8: INNER JOIN và ORDER BY]
```sql
SELECT m.*, COUNT(*) AS total_borrowed
FROM member m
JOIN book_invoice i ON i.card_no = m.card_no
GROUP BY m.card_no
ORDER BY total_borrowed DESC;
```

Đính chính: đáp án gốc dùng `LEFT JOIN` (lấy cả người chưa mượn, trái với đề) và thiếu `ORDER BY`.

`SELECT m.*` với `GROUP BY m.card_no` hợp lệ trong MySQL vì các cột phụ thuộc hàm vào khoá chính (biết khoá chính là biết đúng một giá trị của mỗi cột).
::::

**Câu 9. Nhà xuất bản có từ hai sách trở lên.**

::::deep[Lời giải câu 9: HAVING COUNT(*) >= 2]
```sql
SELECT p.pub_id, p.name, COUNT(*) AS total_books
FROM publisher p
JOIN book b ON b.pub_id = p.pub_id
GROUP BY p.pub_id, p.name
HAVING COUNT(*) >= 2;
```
::::

**Câu 10. Thành viên đã mượn sách thể loại "crime story" ít nhất hai lần.**

::::deep[Lời giải câu 10: INNER JOIN, WHERE rồi HAVING]
```sql
SELECT m.card_no, m.name, COUNT(*) AS crime_borrowed
FROM member m
JOIN book_invoice i ON i.card_no = m.card_no
JOIN book b         ON b.book_id = i.book_id
WHERE b.type = 'crime story'
GROUP BY m.card_no, m.name
HAVING COUNT(*) >= 2;
```

Đáp án gốc viết `LEFT JOIN` rồi lọc `WHERE b.type = ...`. Điều kiện trên bảng bên phải biến LEFT JOIN thành INNER JOIN, nên viết thẳng INNER JOIN cho rõ ý.

`HAVING alias >= 2` chỉ chạy trên MySQL; viết `HAVING COUNT(*) >= 2` thì chạy mọi nơi.
::::

**Câu 11. Sách đang được mượn chưa trả, ngày mượn và số ngày quá hạn.**

::::deep[Lời giải câu 11: return_date IS NULL và GREATEST]
```sql
SELECT b.title, i.date_out, i.due_date,
       GREATEST(DATEDIFF(CURRENT_DATE, i.due_date), 0) AS days_overdue
FROM book_invoice i
JOIN book b ON b.book_id = i.book_id
WHERE i.return_date IS NULL;
```

Đính chính: đáp án gốc chỉ lọc `due_date < NOW()` mà không kiểm tra **chưa trả**, nên sách đã trả từ lâu vẫn hiện là "quá hạn". `GREATEST(..., 0)` để sách chưa đến hạn có số ngày quá hạn bằng 0 thay vì số âm.
::::

**Câu 12. Sách chưa trả và quá hạn hơn 7 ngày, kèm nhà xuất bản.**

::::deep[Lời giải câu 12: so due_date với một hằng số]
```sql
SELECT b.title, p.name AS publisher, DATEDIFF(CURRENT_DATE, i.due_date) AS days_overdue
FROM book_invoice i
JOIN book b      ON b.book_id = i.book_id
JOIN publisher p ON p.pub_id = b.pub_id
WHERE i.return_date IS NULL
  AND i.due_date < CURRENT_DATE - INTERVAL 7 DAY;
```
::::

:::pitfall[Bọc cột trong hàm khiến điều kiện non-sargable, không dùng được index]{level=mid}
Viết điều kiện dưới dạng `due_date < (hằng số)` thay vì `DATEDIFF(NOW(), due_date) > 7` để MySQL dùng được index trên `due_date`. Biểu thức bọc cột là *non-sargable* — DB không tra được index mà phải tính hàm trên từng dòng.
:::

**Câu 13. Hôm nay mỗi nhân viên lập bao nhiêu phiếu** (kể cả nhân viên chưa lập phiếu nào).

::::deep[Lời giải câu 13: điều kiện ngày nằm trong ON]
```sql
SELECT e.emp_id, e.name, COUNT(i.invoice_no) AS invoices_today
FROM employee e
LEFT JOIN book_invoice i
       ON i.emp_id = e.emp_id
      AND i.date_out >= CURRENT_DATE
      AND i.date_out <  CURRENT_DATE + INTERVAL 1 DAY
GROUP BY e.emp_id, e.name;
```
::::

:::pitfall[Điều kiện trên bảng bên phải đặt trong WHERE biến LEFT JOIN thành INNER JOIN]{level=mid}
Bẫy LEFT JOIN kinh điển: đặt điều kiện lọc bảng bên phải (ví dụ ngày lập phiếu) trong `WHERE` khiến các dòng bên trái không khớp (cột bên phải NULL) bị loại. Kết quả không bao giờ có số 0. Điều kiện lọc bảng bên phải phải nằm trong `ON`.

Dùng khoảng `[hôm nay, ngày mai)` thay vì `DATE(date_out) = CURDATE()` để dùng được index (và đúng cả khi `date_out` là DATETIME).
:::

**Câu 14. Sách của nhà xuất bản ở Hà Nội đã được mượn, kèm số lần mượn.**

::::deep[Lời giải câu 14: join ba bảng rồi GROUP BY]
```sql
SELECT b.book_id, b.title, COUNT(*) AS times_borrowed
FROM book b
JOIN publisher p    ON p.pub_id = b.pub_id
JOIN book_invoice i ON i.book_id = b.book_id
WHERE p.city = 'Hanoi'
GROUP BY b.book_id, b.title;
```
::::

**Câu 15. Sách của nhà xuất bản ở Hà Nội có giá thấp hơn giá trung bình.**

::::deep[Lời giải câu 15: đề mơ hồ về "giá trung bình"]
```sql
SELECT b.title, b.price
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
WHERE p.city = 'Hanoi'
  AND b.price < (SELECT AVG(price) FROM book);
```

Đề mơ hồ: "trung bình của tất cả sách" hay "trung bình của sách Hà Nội"? Mình theo nghĩa đen (tất cả sách). Nếu là trung bình của sách Hà Nội, subquery phải lọc thêm `city = 'Hanoi'`. Gặp chỗ mơ hồ như vậy trong công việc thì hỏi lại, đừng đoán.
::::

## Ghi nhớ

- Đọc được thứ tự thực thi logic của SELECT và giải thích vì sao alias không dùng được trong `WHERE`.
- Giải thích được vì sao điều kiện bảng bên phải phải nằm trong `ON` khi cần giữ dòng không khớp.
- Biết khi nào dùng `COUNT(*)`, `COUNT(col)`, `COUNT(DISTINCT col)`.
- Nhận ra điều kiện non-sargable và viết lại thành khoảng giá trị.
- Biết khi nào dùng `EXISTS` thay cho `JOIN ... DISTINCT`, và `RANK` thay cho hai subquery.

## Câu hỏi phỏng vấn

### Junior

:::interview[WHERE và HAVING khác nhau thế nào?]{level=junior}
**WHERE lọc từng dòng trước khi GROUP BY; HAVING lọc các nhóm sau khi tổng hợp.**

WHERE không dùng được hàm tổng hợp, còn HAVING dùng được `COUNT(*) >= 2`. Lọc được ở WHERE thì nên lọc ở WHERE: ít dòng hơn để nhóm.
:::

:::interview[INNER JOIN và LEFT JOIN khác nhau thế nào? Cho ví dụ cần LEFT JOIN.]{level=junior}
**INNER JOIN chỉ giữ các cặp dòng khớp ở cả hai bảng; LEFT JOIN giữ mọi dòng của bảng bên trái, dòng nào không khớp thì các cột bên phải là NULL.**

Cần LEFT JOIN khi kết quả phải có cả những thực thể "không có gì": liệt kê mọi nhà xuất bản kèm số sách, kể cả nhà xuất bản chưa có sách nào (đếm bằng `COUNT(b.book_id)` để ra 0).
:::

:::interview[UNION và UNION ALL khác nhau thế nào? UNION khác JOIN ra sao?]{level=junior}
**`UNION` chồng kết quả hai query rồi khử dòng trùng; `UNION ALL` giữ nguyên mọi dòng nên nhanh hơn. JOIN ghép cột theo chiều ngang, UNION chồng dòng theo chiều dọc.**

Khử trùng phải sort hoặc hash cả kết quả, nên mặc định dùng `UNION ALL`, chỉ dùng `UNION` khi thật sự cần bỏ trùng. Hai query phải cùng số cột, kiểu tương thích, tên cột lấy theo query đầu. JOIN cần điều kiện nối hai bảng; UNION không cần, chỉ cần hai kết quả cùng "hình dạng".
:::

### Mid

:::interview[Vì sao đặt điều kiện lọc bảng bên phải trong WHERE lại làm hỏng LEFT JOIN?]{level=mid}
**Vì WHERE chạy sau JOIN và loại luôn các dòng không khớp, nên LEFT JOIN trở thành INNER JOIN.**

LEFT JOIN giữ dòng bên trái không khớp bằng cách điền NULL cho bên phải. Điều kiện như `i.date_out = today` với NULL cho kết quả unknown nên dòng đó bị loại. Muốn giữ dòng không khớp (để đếm ra 0), đặt điều kiện vào mệnh đề ON.
:::

:::interview[COUNT(*), COUNT(col) và COUNT(DISTINCT col) khác nhau thế nào?]{level=mid}
**`COUNT(*)` đếm số dòng, `COUNT(col)` chỉ đếm dòng mà `col` khác NULL, `COUNT(DISTINCT col)` đếm số giá trị khác nhau.**

- `COUNT(*)` đếm cả dòng toàn NULL. Sau LEFT JOIN, `COUNT(cột_bên_phải)` cho ra 0 với dòng không khớp, còn `COUNT(*)` cho ra 1.
- `COUNT(DISTINCT col)` dùng để chống fan-out (dòng cha bị nhân bản khi join xuống bảng con), ví dụ đếm chương khi đã join xuống bài học.
- Hiệu năng: InnoDB không lưu sẵn số dòng, `COUNT(*)` trên bảng lớn vẫn phải quét một index.
:::

:::interview[ROW_NUMBER, RANK và DENSE_RANK khác nhau thế nào?]{level=mid}
**Cả ba là window function đánh số theo `ORDER BY` trong `OVER`; chúng khác nhau ở cách xử lý dòng đồng hạng.**

Với điểm 10, 9, 9, 8:

- `ROW_NUMBER` cho 1, 2, 3, 4: luôn khác nhau. Ai đứng trước trong hai dòng bằng nhau thì không xác định nếu không thêm tiêu chí phụ.
- `RANK` cho 1, 2, 2, 4: đồng hạng rồi nhảy cóc.
- `DENSE_RANK` cho 1, 2, 2, 3: đồng hạng, không nhảy.

"Top 5 giữ cả người đồng hạng" dùng `DENSE_RANK` hoặc `RANK` tuỳ cách hiểu. "Mỗi nhóm lấy đúng một dòng mới nhất" dùng `ROW_NUMBER() OVER (PARTITION BY ...)`.
:::

:::interview[Viết SQL lấy mức lương cao thứ 2 (hay thứ N), tính cả đồng hạng, không có thì trả NULL.]{level=mid}
**Xếp hạng các mức lương bằng `DENSE_RANK`, lấy hạng N, rồi bọc trong một subquery vô hướng để không có dòng nào thì ra NULL.**

```sql
SELECT (
  SELECT DISTINCT salary
  FROM (SELECT salary, DENSE_RANK() OVER (ORDER BY salary DESC) AS rnk
        FROM employee WHERE salary IS NOT NULL) t
  WHERE rnk = 2
) AS second_highest;
```

`DISTINCT` cần vì nhiều người cùng mức lương hạng 2 sẽ làm subquery trả nhiều dòng và lỗi. `ROW_NUMBER` sai khi có đồng hạng; `LIMIT 1 OFFSET N-1` không bọc subquery thì trả về rỗng chứ không phải NULL. Lọc NULL vì PostgreSQL xếp NULL lên đầu khi `DESC`. Riêng N = 2 có cách gọn: `MAX(salary) WHERE salary < (SELECT MAX(salary) ...)`.
:::

:::interview[Tìm và xoá dòng trùng, giữ lại một dòng, rồi chặn trùng về sau thế nào?]{level=mid}
**Đánh số các dòng trong mỗi nhóm trùng bằng `ROW_NUMBER`, xoá mọi dòng từ số 2 trở đi, rồi thêm unique constraint.**

```sql
SELECT email, COUNT(*) FROM users GROUP BY email HAVING COUNT(*) > 1;

DELETE FROM users WHERE id IN (
  SELECT id FROM (SELECT id, ROW_NUMBER() OVER (PARTITION BY email ORDER BY id) AS rn
                  FROM users) t
  WHERE rn > 1);
ALTER TABLE users ADD CONSTRAINT uq_users_email UNIQUE (email);
```

Lớp bọc `t` cần cho MySQL (không cho subquery đọc thẳng bảng đang `DELETE`). Bảng lớn thì xoá theo lô. Chặn trùng phải bằng unique constraint ở DB: kiểm tra "SELECT rồi INSERT" ở ứng dụng vẫn lọt khi hai request chạy song song; ghi bằng `ON DUPLICATE KEY UPDATE` (MySQL) hoặc `ON CONFLICT` (PostgreSQL).
:::

### Senior

:::interview[Khi nào bạn chủ động phi chuẩn hoá dữ liệu?]{level=senior}
**Khi một truy vấn đọc quan trọng phải join nhiều bảng hoặc tổng hợp lại liên tục, hoặc khi dữ liệu cần được "đóng băng" theo thời điểm.**

- Đọc nặng: tiến độ khoá học, số bình luận, tổng đơn hàng.
- Đóng băng: giá trong đơn hàng, địa chỉ giao hàng.
- Điều kiện: biết rõ nguồn sự thật, có cơ chế đồng bộ (cùng transaction, event, job đối soát) và chấp nhận được độ trễ hoặc chi phí ghi tăng thêm.
:::

:::interview[Một query báo cáo dùng DATE(created_at) = CURDATE() chạy ngày càng chậm. Vì sao, sửa thế nào?]{level=senior}
**Bọc cột trong hàm khiến biểu thức non-sargable, MySQL phải quét toàn bộ; sửa bằng cách viết lại thành một khoảng trên chính cột đó.**

- Vì sao: MySQL không dùng được B-tree index trên `created_at`, nên chậm dần khi bảng lớn.
- Sửa: `created_at >= CURDATE() AND created_at < CURDATE() + INTERVAL 1 DAY`, kiểm tra bằng `EXPLAIN`.
- Cách khác: functional index (MySQL 8.0.13+) hoặc generated column có index. Viết lại điều kiện vẫn là đơn giản nhất.
:::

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

---

*Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
