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

Bài này gom phần ôn database của buổi thực hành (ERD, JOIN, GROUP BY/HAVING, thứ tự thực thi, chuẩn hoá) và lời giải của mình cho 15 câu SQL trên database thư viện. Bộ 9 câu trên database E-Learning của pet project (rating, tiến độ học, tài khoản bị khoá) nằm ở [phần 6](/posts/bai-tap-sql-e-learning). Ở nhiều câu, đáp án gốc có lỗi (LEFT JOIN bị biến thành INNER JOIN, quên điều kiện "chưa trả", so sai cột ngày); mình ghi rõ chỗ sai và vì sao. Lý thuyết đầy đủ ở các bài [Database](/posts/database). Cách đọc gợi ý: tự viết câu SQL trước rồi mới so lời giải.

## 1. Ôn tập database

Chi tiết ở bài [Database](/posts/database).

**ERD** (Entity Relationship Diagram) mô tả dữ liệu bằng: **thực thể** (entity — sẽ thành bảng), **thuộc tính** (attribute — cột, trong đó có khoá chính), và **quan hệ** (relationship) kèm **lực lượng** (cardinality):

- **1–1**: một user có một hồ sơ. Cài đặt: khoá ngoại unique (hoặc dùng chung khoá chính).
- **1–N**: một khách hàng có nhiều đơn hàng. Cài đặt: khoá ngoại ở phía "nhiều".
- **N–M**: sinh viên và khoá học. Cài đặt: bảng nối có hai khoá ngoại.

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

**GROUP BY, HAVING, hàm tổng hợp:** hàm tổng hợp (`COUNT`, `SUM`, `AVG`, `MIN`, `MAX`) gộp nhiều dòng thành một giá trị. `GROUP BY` chia dòng thành nhóm để tổng hợp theo từng nhóm. `WHERE` lọc **dòng trước** khi nhóm; `HAVING` lọc **nhóm sau** khi tổng hợp. Lưu ý `COUNT(*)` đếm dòng, `COUNT(col)` bỏ qua NULL — điều này quyết định kết quả của LEFT JOIN.

**Thứ tự thực thi logic của một câu SELECT:**

```mermaid
flowchart LR
  A[FROM / JOIN] --> B[WHERE] --> C[GROUP BY] --> D[HAVING] --> E[SELECT<br/>tính biểu thức, alias, window function] --> F[DISTINCT] --> G[ORDER BY] --> H[LIMIT / OFFSET]
```

Hệ quả: không dùng được alias của SELECT trong WHERE (alias chưa tồn tại); dùng được trong ORDER BY. MySQL nới lỏng cho phép alias trong HAVING, nhưng PostgreSQL và chuẩn SQL thì không. Đây là thứ tự *logic*; optimizer có thể thực thi khác miễn kết quả giống.

**Chuẩn hoá:**

- **1NF**: mỗi ô chứa một giá trị nguyên tử, không có nhóm lặp. Sai: cột `phones = "0901,0902"`. Đúng: bảng `user_phone(user_id, phone)`.
- **2NF**: đạt 1NF và mọi cột không khoá phụ thuộc vào **toàn bộ** khoá chính (chỉ có ý nghĩa với khoá ghép). Sai: `enrollment(student_id, course_id, course_title)` — `course_title` chỉ phụ thuộc `course_id`. Đúng: chuyển `course_title` về bảng `course`.
- **3NF**: đạt 2NF và không có **phụ thuộc bắc cầu** (cột không khoá phụ thuộc vào cột không khoá khác). Sai: `employee(id, dept_id, dept_name)` — `dept_name` phụ thuộc `dept_id`. Đúng: tách bảng `department`.

:::tradeoff[Chuẩn hoá hay phi chuẩn hoá có chủ đích]{level=senior}
Góc nhìn senior: chuẩn hoá để tránh dị thường khi cập nhật; **phi chuẩn hoá có chủ đích** (lưu sẵn tổng, snapshot giá trong đơn hàng, bảng đọc cho báo cáo) để đọc nhanh — miễn là biết ai chịu trách nhiệm giữ dữ liệu đồng bộ.
:::

## Bài tập

### Bài 1 — SQL trên cơ sở dữ liệu thư viện (15 câu)

Đề cho một database thư viện: sách, nhà xuất bản, thành viên (thẻ thư viện), nhân viên, và phiếu mượn. Mình đặt lại tên theo snake_case và **thêm cột `return_date`** — đề có câu hỏi "chưa trả" và "trả không trễ hạn" nhưng nếu không có ngày trả thì không trả lời đúng được.

```sql
publisher(pub_id PK, name, city)
book(book_id PK, title, pub_id FK, price, type)
member(card_no PK, name, address, phone)
employee(emp_id PK, name)
book_invoice(invoice_no PK, book_id FK, card_no FK, emp_id FK,
             date_out DATE, due_date DATE, return_date DATE NULL)  -- mỗi phiếu là một cuốn sách
```

**Câu 1. Sách đã được mượn ít nhất một lần, kèm tên nhà xuất bản.**

```sql
SELECT b.title, p.name AS publisher
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
WHERE EXISTS (SELECT 1 FROM book_invoice i WHERE i.book_id = b.book_id);
```

`EXISTS` dừng ngay khi tìm thấy một phiếu và không tạo dòng trùng; cách `JOIN ... DISTINCT title` sẽ gộp nhầm hai cuốn khác nhau nhưng trùng tên.

**Câu 2. Số sách mỗi nhà xuất bản đã xuất bản** (kể cả nhà xuất bản chưa có sách nào).

```sql
SELECT p.pub_id, p.name, COUNT(b.book_id) AS total_books
FROM publisher p
LEFT JOIN book b ON b.pub_id = p.pub_id
GROUP BY p.pub_id, p.name;
```

:::pitfall[COUNT(*) sau LEFT JOIN đếm cả dòng không khớp thành 1]{level=mid}
Khi đếm qua `LEFT JOIN` (ví dụ số sách của mỗi nhà xuất bản), dùng `COUNT(b.book_id)` chứ không phải `COUNT(*)` — nhà xuất bản không có sách vẫn có một dòng (bên phải NULL), `COUNT(*)` sẽ đếm thành 1.
:::

**Câu 3. Sách có giá cao hơn giá trung bình, kèm nhà xuất bản.**

```sql
SELECT b.title, p.name AS publisher, b.price
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
WHERE b.price > (SELECT AVG(price) FROM book);
```

**Câu 4. Mọi thành viên và số sách họ đã mượn** (kể cả người chưa mượn).

```sql
SELECT m.card_no, m.name, COUNT(i.invoice_no) AS total_borrowed
FROM member m
LEFT JOIN book_invoice i ON i.card_no = m.card_no
GROUP BY m.card_no, m.name;
```

**Câu 5. Sách đắt nhất và rẻ nhất, kèm nhà xuất bản** (lấy hết nếu có nhiều cuốn đồng giá).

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

:::tradeoff[Lấy giá trị lớn nhất và nhỏ nhất: window function hay hai subquery]{level=mid}
Lấy các dòng có giá lớn nhất và nhỏ nhất (giữ cả các dòng đồng giá): cách dùng hai subquery `price = (SELECT MAX(...)) OR price = (SELECT MIN(...))` cũng đúng; window function `RANK() OVER (ORDER BY price ...)` (MySQL 8+) chỉ quét bảng một lần.
:::

**Câu 6. Tổng số sách mà tất cả các nhà xuất bản đã xuất bản.** Đề gốc ghi câu này gần như trùng câu 2; mình hiểu là *một con số tổng*:

```sql
SELECT COUNT(*) AS total_books FROM book WHERE pub_id IS NOT NULL;
```

**Câu 7. Sách có ít nhất một lần mượn được trả đúng hạn, kèm nhà xuất bản.**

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

Đính chính: đáp án gốc so `due_date >= date_out` — điều kiện này gần như luôn đúng (hạn trả luôn sau ngày mượn) nên không nói gì về việc trễ hạn. "Không trễ" phải so **ngày trả thực tế** với hạn trả.

**Câu 8. Thành viên đã mượn sách và số sách đã mượn, giảm dần.**

```sql
SELECT m.*, COUNT(*) AS total_borrowed
FROM member m
JOIN book_invoice i ON i.card_no = m.card_no
GROUP BY m.card_no
ORDER BY total_borrowed DESC;
```

Đính chính: đáp án gốc dùng `LEFT JOIN` (lấy cả người chưa mượn, trái với đề) và thiếu `ORDER BY`. `SELECT m.*` với `GROUP BY m.card_no` hợp lệ trong MySQL vì các cột phụ thuộc hàm vào khoá chính.

**Câu 9. Nhà xuất bản có từ hai sách trở lên.**

```sql
SELECT p.pub_id, p.name, COUNT(*) AS total_books
FROM publisher p
JOIN book b ON b.pub_id = p.pub_id
GROUP BY p.pub_id, p.name
HAVING COUNT(*) >= 2;
```

**Câu 10. Thành viên đã mượn sách thể loại "crime story" ít nhất hai lần.**

```sql
SELECT m.card_no, m.name, COUNT(*) AS crime_borrowed
FROM member m
JOIN book_invoice i ON i.card_no = m.card_no
JOIN book b         ON b.book_id = i.book_id
WHERE b.type = 'crime story'
GROUP BY m.card_no, m.name
HAVING COUNT(*) >= 2;
```

Đáp án gốc viết `LEFT JOIN` rồi lọc `WHERE b.type = ...` — điều kiện trên bảng bên phải biến LEFT JOIN thành INNER JOIN, nên viết thẳng INNER JOIN cho rõ ý. Và `HAVING alias >= 2` chỉ chạy trên MySQL; viết `HAVING COUNT(*) >= 2` thì chạy mọi nơi.

**Câu 11. Sách đang được mượn chưa trả, ngày mượn và số ngày quá hạn.**

```sql
SELECT b.title, i.date_out, i.due_date,
       GREATEST(DATEDIFF(CURRENT_DATE, i.due_date), 0) AS days_overdue
FROM book_invoice i
JOIN book b ON b.book_id = i.book_id
WHERE i.return_date IS NULL;
```

Đính chính: đáp án gốc chỉ lọc `due_date < NOW()` mà không kiểm tra **chưa trả**, nên sách đã trả từ lâu vẫn hiện là "quá hạn". `GREATEST(..., 0)` để sách chưa đến hạn có số ngày quá hạn bằng 0 thay vì số âm.

**Câu 12. Sách chưa trả và quá hạn hơn 7 ngày, kèm nhà xuất bản.**

```sql
SELECT b.title, p.name AS publisher, DATEDIFF(CURRENT_DATE, i.due_date) AS days_overdue
FROM book_invoice i
JOIN book b      ON b.book_id = i.book_id
JOIN publisher p ON p.pub_id = b.pub_id
WHERE i.return_date IS NULL
  AND i.due_date < CURRENT_DATE - INTERVAL 7 DAY;
```

:::pitfall[Bọc cột trong hàm khiến điều kiện non-sargable, không dùng được index]{level=mid}
Viết điều kiện dưới dạng `due_date < (hằng số)` thay vì `DATEDIFF(NOW(), due_date) > 7` để MySQL dùng được index trên `due_date` (biểu thức bọc cột là *non-sargable*).
:::

**Câu 13. Hôm nay mỗi nhân viên lập bao nhiêu phiếu** (kể cả nhân viên chưa lập phiếu nào).

```sql
SELECT e.emp_id, e.name, COUNT(i.invoice_no) AS invoices_today
FROM employee e
LEFT JOIN book_invoice i
       ON i.emp_id = e.emp_id
      AND i.date_out >= CURRENT_DATE
      AND i.date_out <  CURRENT_DATE + INTERVAL 1 DAY
GROUP BY e.emp_id, e.name;
```

:::pitfall[Điều kiện trên bảng bên phải đặt trong WHERE biến LEFT JOIN thành INNER JOIN]{level=mid}
Bẫy LEFT JOIN kinh điển: đặt điều kiện lọc bảng bên phải (ví dụ ngày lập phiếu) trong `WHERE` khiến các dòng bên trái không khớp (cột bên phải NULL) bị loại — kết quả không bao giờ có số 0. Điều kiện lọc bảng bên phải phải nằm trong `ON`. Dùng khoảng `[hôm nay, ngày mai)` thay vì `DATE(date_out) = CURDATE()` để dùng được index (và đúng cả khi `date_out` là DATETIME).
:::

**Câu 14. Sách của nhà xuất bản ở Hà Nội đã được mượn, kèm số lần mượn.**

```sql
SELECT b.book_id, b.title, COUNT(*) AS times_borrowed
FROM book b
JOIN publisher p    ON p.pub_id = b.pub_id
JOIN book_invoice i ON i.book_id = b.book_id
WHERE p.city = 'Hanoi'
GROUP BY b.book_id, b.title;
```

**Câu 15. Sách của nhà xuất bản ở Hà Nội có giá thấp hơn giá trung bình.**

```sql
SELECT b.title, b.price
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
WHERE p.city = 'Hanoi'
  AND b.price < (SELECT AVG(price) FROM book);
```

Đề mơ hồ: "trung bình của tất cả sách" hay "trung bình của sách Hà Nội"? Mình theo nghĩa đen (tất cả sách). Nếu là trung bình của sách Hà Nội, subquery phải lọc thêm `city = 'Hanoi'`. Gặp chỗ mơ hồ như vậy trong công việc thì hỏi lại, đừng đoán.

## Câu hỏi phỏng vấn

### Junior

:::interview[WHERE và HAVING khác nhau thế nào?]{level=junior}

WHERE lọc từng dòng trước khi GROUP BY và không dùng được hàm tổng hợp. HAVING lọc các nhóm sau khi tổng hợp, nên dùng được `COUNT(*) >= 2`. Lọc được ở WHERE thì nên lọc ở WHERE — ít dòng hơn để nhóm.
:::

:::interview[INNER JOIN và LEFT JOIN khác nhau thế nào? Cho ví dụ cần LEFT JOIN.]{level=junior}
INNER JOIN chỉ giữ các cặp dòng khớp điều kiện ở cả hai bảng. LEFT JOIN giữ mọi dòng của bảng bên trái, dòng nào không khớp thì các cột bên phải là NULL. Cần LEFT JOIN khi kết quả phải có cả những thực thể "không có gì": liệt kê mọi nhà xuất bản kèm số sách, kể cả nhà xuất bản chưa có sách nào (đếm bằng `COUNT(b.book_id)` để ra 0).
:::

### Mid

:::interview[Vì sao đặt điều kiện lọc bảng bên phải trong WHERE lại làm hỏng LEFT JOIN?]{level=mid}

LEFT JOIN giữ dòng bên trái không khớp bằng cách điền NULL cho bên phải. WHERE chạy sau JOIN, và điều kiện như `i.date_out = today` với NULL cho kết quả unknown nên dòng đó bị loại — LEFT JOIN trở thành INNER JOIN. Muốn giữ dòng không khớp (để đếm ra 0), đặt điều kiện vào mệnh đề ON.
:::

:::interview[COUNT(*), COUNT(col) và COUNT(DISTINCT col) khác nhau thế nào?]{level=mid}
`COUNT(*)` đếm số dòng, kể cả dòng toàn NULL. `COUNT(col)` chỉ đếm dòng mà `col` khác NULL, nên sau LEFT JOIN, `COUNT(cột_bên_phải)` cho ra 0 với dòng không khớp, còn `COUNT(*)` cho ra 1. `COUNT(DISTINCT col)` đếm số giá trị khác nhau, dùng để chống fan-out khi join xuống bảng con (đếm chương khi đã join xuống bài học). Về hiệu năng, InnoDB không lưu sẵn số dòng, `COUNT(*)` trên bảng lớn vẫn phải quét một index.
:::

:::interview[ROW_NUMBER, RANK và DENSE_RANK khác nhau thế nào?]{level=mid}
Cả ba là window function đánh số theo `ORDER BY` trong `OVER`. Với điểm 10, 9, 9, 8: `ROW_NUMBER` cho 1, 2, 3, 4 (luôn khác nhau, ai đứng trước trong hai dòng bằng nhau thì không xác định nếu không thêm tiêu chí phụ); `RANK` cho 1, 2, 2, 4 (đồng hạng rồi nhảy cóc); `DENSE_RANK` cho 1, 2, 2, 3 (đồng hạng, không nhảy). "Top 5 giữ cả người đồng hạng" dùng `DENSE_RANK` hoặc `RANK` tuỳ cách hiểu; "mỗi nhóm lấy đúng một dòng mới nhất" dùng `ROW_NUMBER() OVER (PARTITION BY ...)`.
:::

### Senior

:::interview[Khi nào bạn chủ động phi chuẩn hoá dữ liệu?]{level=senior}

Khi một truy vấn đọc quan trọng phải join nhiều bảng hoặc tổng hợp lại liên tục (tiến độ khoá học, số bình luận, tổng đơn hàng), hoặc khi dữ liệu cần được "đóng băng" theo thời điểm (giá trong đơn hàng, địa chỉ giao hàng). Điều kiện: biết rõ nguồn sự thật, cơ chế đồng bộ (cùng transaction, event, job đối soát) và chấp nhận được độ trễ hoặc chi phí ghi tăng thêm.
:::

:::interview[Một query báo cáo dùng DATE(created_at) = CURDATE() chạy ngày càng chậm. Vì sao, sửa thế nào?]{level=senior}

Bọc cột trong hàm khiến biểu thức non-sargable: MySQL không dùng được B-tree index trên `created_at` mà phải quét toàn bộ, nên chậm dần khi bảng lớn. Viết lại thành khoảng `created_at >= CURDATE() AND created_at < CURDATE() + INTERVAL 1 DAY`, kiểm tra bằng `EXPLAIN`. Cách khác là functional index (MySQL 8.0.13+) hoặc generated column có index, nhưng viết lại điều kiện là đơn giản nhất.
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
| common table expression (CTE) | /ˈkɑː.mən ˈteɪ.bəl ɪkˈspreʃ.ən/ | biểu thức bảng tạm `WITH` | "I aggregate in two CTEs first and join them, so the counts don't fan out." |
| functional dependency | /ˈfʌŋk.ʃən.əl dɪˈpen.dən.si/ | phụ thuộc hàm | "Every column has a functional dependency on the primary key, so MySQL accepts the GROUP BY." |

---

*Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
