---
title: "Database: bài tập thiết kế và truy vấn hệ thống thư viện"
description: "Bài tập trọn vẹn: phân tích và sửa đề, vẽ ERD, tạo bảng với ràng buộc đúng, giả lập partial unique index trên MySQL, rồi viết 30 câu truy vấn từ cơ bản đến GROUP BY, EXISTS, ROLLUP."
date: 2026-11-17
area: database
level: mid
kind: concept
series: backend-fundamentals
tags: [schema-design, partial-unique-index, check-constraint, sargable, semi-join]
---

> Cụm bài **Database**: [1. Bảng và SQL cơ bản](/posts/database) · [2. ERD, JOIN, GROUP BY](/posts/database-erd-join-group-by) · [3. Chuẩn hoá](/posts/database-phan-2) · **4. Bài tập thư viện** · [5. Index và hiệu năng truy vấn](/posts/database-phan-3) · [6. Transaction và locking](/posts/transaction-isolation-locking)

Bài này là một bài tập lớn, luyện lại toàn bộ ba bài đầu của cụm: [bảng và SQL cơ bản](/posts/database), [ERD, JOIN, GROUP BY](/posts/database-erd-join-group-by) và [chuẩn hoá](/posts/database-phan-2). Ta đi đúng trình tự làm việc thật: đọc đề, tìm chỗ đề thiếu hoặc sai, vẽ ERD, tạo bảng với ràng buộc để database tự giữ dữ liệu đúng, nạp dữ liệu mẫu, rồi viết 30 câu truy vấn. Cuối bài là những thứ một senior sẽ làm thêm trước khi đưa schema này lên production.

Dialect: MySQL 8. Mọi câu SQL trong bài đã chạy thử trên MySQL 8.4.

## 1. Đề bài

**Đề (diễn giải lại):** thư viện quản lý **thành viên**, **nhân viên**, **nhà xuất bản**, **sách** và **phiếu mượn**. Quy tắc:

- Một thành viên mượn được nhiều sách. Tại một thời điểm, một cuốn sách chỉ nằm trong tay một thành viên.
- Mỗi lần mượn tạo một phiếu mượn. Mỗi phiếu do đúng một nhân viên lập; một nhân viên lập nhiều phiếu.
- Một nhà xuất bản in nhiều sách; mỗi sách thuộc đúng một nhà xuất bản.

Thuộc tính và ràng buộc chính:

- Thành viên: mã thẻ (chuỗi ≤ 5 ký tự, khoá), họ, tên (≤ 15), địa chỉ (≤ 50), ngày sinh, giới tính (chỉ `M`/`F`), số điện thoại (≤ 15); tất cả bắt buộc.
- Nhân viên: mã tự tăng, họ, tên, ngày sinh (bắt buộc), ngày vào làm.
- Sách: mã (≤ 5 ký tự), thể loại (một trong: novel, historical, for kids, poems, crime story, science fiction, science), giá (decimal 3 chữ số thập phân), tiêu đề (bắt buộc).
- Nhà xuất bản: mã tự tăng, tên, thành phố (≤ 50), điện thoại (≤ 15); bắt buộc.
- Phiếu mượn: số phiếu tự tăng, ngày mượn, hạn trả (ngày mượn phải trước hạn trả), tiền phạt (decimal 3 chữ số thập phân, không âm, mặc định 0).

## 2. Phân tích và sửa đề trước khi code

Đây là bước người làm senior nên làm với mọi yêu cầu: **đọc kỹ xem mô hình có trả lời được các câu hỏi nghiệp vụ không**.

1. **Thiếu ngày trả thực tế.** Đề hỏi "sách đã mượn nhưng chưa trả", "phiếu không bị trễ hạn", nhưng không có cột nào cho biết sách đã trả hay chưa. Mình thêm `returned_at DATETIME NULL` (NULL = chưa trả).

:::til[MySQL không có partial index: giả lập bằng generated column + UNIQUE]{level=mid}
**"Một cuốn sách chỉ được mượn bởi một thành viên".** Lời giải gốc cài bằng `UNIQUE(book_id)` trên phiếu mượn. Như vậy mỗi cuốn sách **cả đời chỉ được mượn một lần**, không hợp lý. Ý đúng là "tại một thời điểm chỉ có một phiếu *đang mở*". MySQL không có partial index, nên mình dùng generated column + unique: cột `open_book_id` bằng `book_id` khi chưa trả, `NULL` khi đã trả. MySQL cho phép nhiều NULL trong unique index, nên chỉ phiếu đang mở bị kiểm tra. PostgreSQL viết gọn hơn: `CREATE UNIQUE INDEX ... ON loan(book_id) WHERE returned_at IS NULL`.
:::

3. Quan hệ "Book 1-1 Book_Invoice" trong lời giải gốc vì thế phải sửa thành **Book 1-n Loan** (theo thời gian), với tối đa một phiếu mở.
4. Ngày mượn, hạn trả nên `NOT NULL`. Lời giải gốc để nullable, và thiếu `CHECK (penalty >= 0)` dù đề yêu cầu.
5. Thể loại sách: `CHECK ... IN (...)` chạy được (MySQL ≥ 8.0.16). Nếu thể loại thay đổi thường xuyên, bảng tra cứu `book_type` + FK sẽ tốt hơn vì thêm thể loại không cần `ALTER TABLE`.

## 3. ERD

```mermaid
erDiagram
  MEMBER    ||--o{ LOAN : borrows
  EMPLOYEE  ||--o{ LOAN : issues
  BOOK      ||--o{ LOAN : "is lent in"
  PUBLISHER ||--o{ BOOK : publishes
  MEMBER {
    string card_no PK
    string surname
    string given_name
    string address
    date birth_date
    char gender
    string phone
  }
  EMPLOYEE {
    int emp_id PK
    string surname
    string given_name
    date birth_date
    datetime hired_at
  }
  PUBLISHER {
    int pub_id PK
    string name
    string city
    string phone
  }
  BOOK {
    string book_id PK
    string type
    decimal price
    string title
    int pub_id FK
  }
  LOAN {
    int invoice_no PK
    string card_no FK
    int emp_id FK
    string book_id FK
    datetime date_out
    datetime due_date
    datetime returned_at
    decimal penalty
  }
```

## 4. Tạo bảng

```sql
CREATE TABLE member (
  card_no    VARCHAR(5)  PRIMARY KEY,
  surname    VARCHAR(15) NOT NULL,
  given_name VARCHAR(15) NOT NULL,
  address    VARCHAR(50) NOT NULL,
  birth_date DATE        NOT NULL,
  gender     CHAR(1)     NOT NULL CHECK (gender IN ('M', 'F')),
  phone      VARCHAR(15) NOT NULL
);

CREATE TABLE employee (
  emp_id     INT AUTO_INCREMENT PRIMARY KEY,
  surname    VARCHAR(15) NOT NULL,
  given_name VARCHAR(15) NOT NULL,
  birth_date DATE        NOT NULL,
  hired_at   DATETIME
);

CREATE TABLE publisher (
  pub_id INT AUTO_INCREMENT PRIMARY KEY,
  name   VARCHAR(50) NOT NULL,
  city   VARCHAR(50) NOT NULL,
  phone  VARCHAR(15) NOT NULL
);

CREATE TABLE book (
  book_id VARCHAR(5)    PRIMARY KEY,
  type    VARCHAR(20)   NOT NULL CHECK (type IN ('novel', 'historical', 'for kids', 'poems',
                                                 'crime story', 'science fiction', 'science')),
  price   DECIMAL(10,3) NOT NULL CHECK (price >= 0),
  title   VARCHAR(255)  NOT NULL,
  pub_id  INT           NOT NULL,
  CONSTRAINT fk_book_publisher FOREIGN KEY (pub_id) REFERENCES publisher(pub_id)
);

CREATE TABLE loan (
  invoice_no   INT AUTO_INCREMENT PRIMARY KEY,
  card_no      VARCHAR(5)    NOT NULL,
  emp_id       INT           NOT NULL,
  book_id      VARCHAR(5)    NOT NULL,
  date_out     DATETIME      NOT NULL,
  due_date     DATETIME      NOT NULL,
  returned_at  DATETIME      NULL,
  penalty      DECIMAL(10,3) NOT NULL DEFAULT 0 CHECK (penalty >= 0),
  -- chỉ có giá trị khi phiếu còn mở -> unique chỉ áp lên phiếu đang mở
  open_book_id VARCHAR(5) AS (CASE WHEN returned_at IS NULL THEN book_id END) STORED,
  CONSTRAINT chk_loan_dates CHECK (date_out < due_date),
  CONSTRAINT uq_loan_one_open_per_book UNIQUE (open_book_id),
  CONSTRAINT fk_loan_member   FOREIGN KEY (card_no) REFERENCES member(card_no),
  CONSTRAINT fk_loan_employee FOREIGN KEY (emp_id)  REFERENCES employee(emp_id),
  CONSTRAINT fk_loan_book     FOREIGN KEY (book_id) REFERENCES book(book_id),
  KEY idx_loan_card (card_no),
  KEY idx_loan_book (book_id),
  KEY idx_loan_emp_date (emp_id, date_out)
);
```

:::pitfall[Check-then-insert ở tầng ứng dụng không chặn được hai lượt mượn đồng thời]{level=mid}
Bảng `loan` có unique index `uq_loan_one_open_per_book` để mỗi cuốn sách chỉ có một phiếu mượn đang mở. Thử cho mượn một cuốn đang có người giữ sẽ bị chặn ngay ở tầng database:

```text
ERROR 1062 (23000): Duplicate entry 'B0001' for key 'loan.uq_loan_one_open_per_book'
```

Ràng buộc này quan trọng hơn mọi `if` trong code Java. Hai thủ thư cùng bấm "cho mượn" cùng lúc, check-then-insert ở tầng ứng dụng sẽ lọt, còn unique index thì không (xem race condition ở [bài transaction và locking](/posts/transaction-isolation-locking)).
:::

## 5. Dữ liệu mẫu

Ngày mượn tính tương đối theo `NOW()` để kết quả "quá hạn", "hôm nay" luôn có ý nghĩa bất kể bạn chạy lúc nào.

```sql
INSERT INTO member VALUES
 ('M0001', 'Vu',   'Minh Anh',  '12 Hang Bai, Hanoi',  '1996-02-14', 'F', '0901000001'),
 ('M0002', 'Dang', 'Quoc Bao',  '45 Le Loi, Hue',      '1991-08-30', 'M', '0901000002'),
 ('M0003', 'Ngo',  'Thanh Tam', '7 Tran Phu, Da Nang', '2000-12-01', 'M', '0901000003'),
 ('M0004', 'Ly',   'Thu Ha',    '88 Nguyen Hue, HCMC', '1989-05-19', 'F', '0901000004');

INSERT INTO employee (surname, given_name, birth_date, hired_at) VALUES
 ('Bui', 'Duc Long', '1990-03-03', '2023-01-09 08:00:00'),
 ('Mai', 'Ngoc Lan', '1995-10-21', '2024-06-01 08:00:00'),
 ('Cao', 'Van Khoa', '1987-07-07', '2022-02-14 08:00:00');

INSERT INTO publisher (name, city, phone) VALUES
 ('Red River Books',   'Hanoi',            '0241000001'),
 ('Southern Press',    'Ho Chi Minh City', '0281000002'),
 ('Central Coast Pub', 'Da Nang',          '0236100003'),
 ('Tiny Shelf',        'Hanoi',            '0241000004');

INSERT INTO book VALUES
 ('B0001', 'novel',           21.500, 'The Quiet Harbor',       1),
 ('B0002', 'historical',      18.000, 'Dynasties of the Delta', 2),
 ('B0003', 'crime story',     24.900, 'The Last Alibi',         1),
 ('B0004', 'crime story',     19.750, 'Cold Ledger',            3),
 ('B0005', 'science fiction', 27.000, 'Orbit of Glass',         2),
 ('B0006', 'for kids',         8.500, 'Little Lantern',         4),
 ('B0007', 'science',         32.000, 'How Engines Think',      1),
 ('B0008', 'poems',           12.250, 'Monsoon Lines',          3),
 ('B0009', 'novel',           16.000, 'Paper Kites',            1);

INSERT INTO loan (card_no, emp_id, book_id, date_out, due_date, returned_at) VALUES
 ('M0001', 1, 'B0003', NOW() - INTERVAL 60 DAY, NOW() - INTERVAL 46 DAY, NOW() - INTERVAL 50 DAY), -- trả đúng hạn
 ('M0001', 2, 'B0004', NOW() - INTERVAL 40 DAY, NOW() - INTERVAL 26 DAY, NOW() - INTERVAL 20 DAY), -- trả trễ
 ('M0001', 1, 'B0001', NOW() - INTERVAL 20 DAY, NOW() - INTERVAL 6 DAY,  NULL),                    -- quá hạn 6 ngày
 ('M0002', 3, 'B0005', NOW() - INTERVAL 30 DAY, NOW() - INTERVAL 16 DAY, NULL),                    -- quá hạn 16 ngày
 ('M0002', 1, 'B0002', NOW() - INTERVAL 10 DAY, NOW() + INTERVAL 4 DAY,  NULL),                    -- đang mượn, chưa tới hạn
 ('M0003', 2, 'B0003', NOW() - INTERVAL 1 HOUR, NOW() + INTERVAL 14 DAY, NULL),                    -- mượn hôm nay
 ('M0003', 2, 'B0006', NOW() - INTERVAL 2 HOUR, NOW() + INTERVAL 14 DAY, NULL);                    -- mượn hôm nay
```

## 6. 30 câu truy vấn

Đề gốc có 30 yêu cầu, nhưng đáp án chỉ có cho 15 câu đầu, và câu 15 trong đáp án lọc nhầm mã thành viên (đề hỏi M0002, đáp án dùng M0001). Dưới đây là lời giải của mình cho cả 30 câu.

**1. Toàn bộ thông tin sách.**

```sql
SELECT * FROM book;
```

Trong code thật nên liệt kê cột thay vì `*`: tránh kéo cột thừa qua mạng, và thêm cột mới vào bảng không làm vỡ mapping.

**2. Tên và địa chỉ của các thành viên nam.**

```sql
SELECT CONCAT(surname, ' ', given_name) AS full_name, address
FROM member
WHERE gender = 'M';
```

**3. Tổng giá của tất cả sách.**

```sql
SELECT SUM(price) AS total_price FROM book;
```

**4. Tên và ngày sinh nhân viên, sắp theo ngày sinh tăng dần.**

```sql
SELECT surname, given_name, birth_date
FROM employee
ORDER BY birth_date ASC;
```

**5. Tên và giá sách loại `novel`, giá từ cao xuống thấp.**

```sql
SELECT title, price
FROM book
WHERE type = 'novel'
ORDER BY price DESC;
```

**6. Số nhà xuất bản trong hệ thống.**

```sql
SELECT COUNT(*) AS publisher_count FROM publisher;
```

**7. Tên sách và hạn trả của những phiếu đang quá hạn.**

```sql
SELECT b.title, l.due_date
FROM loan l
JOIN book b ON b.book_id = l.book_id
WHERE l.returned_at IS NULL
  AND l.due_date < NOW();
```

Không có `returned_at IS NULL` thì sách đã trả từ lâu vẫn bị tính là quá hạn. Đây chính là lỗi của đáp án gốc, vì mô hình gốc không có cột ngày trả.

**8. Số sách theo từng thể loại.**

```sql
SELECT type, COUNT(*) AS book_count
FROM book
GROUP BY type
ORDER BY book_count DESC;
```

**9. Mọi thông tin sách mà thành viên M0001 đã mượn.**

```sql
SELECT DISTINCT b.*
FROM loan l
JOIN book b ON b.book_id = l.book_id
WHERE l.card_no = 'M0001';
```

`DISTINCT` vì một người có thể mượn cùng một cuốn nhiều lần. Dạng `WHERE b.book_id IN (SELECT book_id FROM loan WHERE card_no = 'M0001')` cũng đúng và tự loại trùng.

**10. Đặt giá mọi sách `historical` thành 25.99.**

```sql
UPDATE book SET price = 25.990 WHERE type = 'historical';
```

**11. Xoá các sách có giá dưới 10.**

```sql
DELETE FROM book
WHERE price < 10
  AND NOT EXISTS (SELECT 1 FROM loan l WHERE l.book_id = book.book_id);
```

:::tradeoff[Xoá dòng đã có lịch sử: bỏ qua, xoá lịch sử hay soft delete]{level=mid}
`DELETE FROM book WHERE price < 10` trơn sẽ **lỗi FK** nếu cuốn đó từng có phiếu mượn (ở dữ liệu mẫu, "Little Lantern" giá 8.5 đang được mượn). Có ba lựa chọn: bỏ qua sách có lịch sử (như trên), xoá lịch sử mượn trước (mất dữ liệu kiểm toán, không nên), hoặc soft delete (`is_active = 0`). Với thư viện, mình chọn soft delete. Câu hỏi đúng cần hỏi lại người ra yêu cầu là "xoá" nghĩa là gì.
:::

**12. Tên sách và ngày mượn của sách thể loại `science fiction`.**

```sql
SELECT b.title, l.date_out
FROM loan l
JOIN book b ON b.book_id = l.book_id
WHERE b.type = 'science fiction';
```

**13. Giá trung bình của tất cả sách.**

```sql
SELECT ROUND(AVG(price), 3) AS avg_price FROM book;
```

**14. Tên sách và tên NXB của sách có tiêu đề bắt đầu bằng "The".**

```sql
SELECT b.title, p.name AS publisher
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
WHERE b.title LIKE 'The%';
```

:::pitfall[`LIKE` không phân biệt hoa thường trên MySQL 8 nhưng có trên PostgreSQL]{level=junior}
Collation mặc định của MySQL 8 (`utf8mb4_0900_ai_ci`) không phân biệt hoa thường, nên `'the%'` cũng khớp. PostgreSQL phân biệt, phải dùng `ILIKE` hoặc `lower()`.
:::

**15. Tên sách và ngày mượn mà thành viên M0002 đã mượn, với sách giá trên 20.**

```sql
SELECT b.title, l.date_out
FROM loan l
JOIN book b ON b.book_id = l.book_id
WHERE l.card_no = 'M0002'
  AND b.price > 20;
```

**16. Sách và tên NXB, chỉ những sách có ít nhất một phiếu mượn.**

```sql
SELECT b.book_id, b.title, p.name AS publisher
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
WHERE EXISTS (SELECT 1 FROM loan l WHERE l.book_id = b.book_id);
```

:::tradeoff[`EXISTS` hay `JOIN` để lọc "có ít nhất một"]{level=mid}
`EXISTS` là **semi-join**: dừng ở phiếu đầu tiên tìm thấy và không nhân dòng. `JOIN loan` thì sách mượn 2 lần xuất hiện 2 lần, phải thêm `DISTINCT`.
:::

**17. Số sách mỗi NXB đã xuất bản.**

```sql
SELECT p.pub_id, p.name, COUNT(b.book_id) AS book_count
FROM publisher p
LEFT JOIN book b ON b.pub_id = p.pub_id
GROUP BY p.pub_id, p.name;
```

`LEFT JOIN` để NXB chưa có sách nào vẫn hiện với số 0.

**18. Tên sách và NXB của sách có giá cao hơn giá trung bình.**

```sql
SELECT b.title, p.name AS publisher, b.price
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
WHERE b.price > (SELECT AVG(price) FROM book);
```

Subquery không tương quan (non-correlated) chỉ chạy một lần.

**19. Mọi thành viên và số lần mượn sách của họ.**

```sql
SELECT m.card_no, m.surname, m.given_name, COUNT(l.invoice_no) AS loan_count
FROM member m
LEFT JOIN loan l ON l.card_no = m.card_no
GROUP BY m.card_no, m.surname, m.given_name;
```

M0004 chưa mượn lần nào, hiện với số 0.

**20. Tên sách và NXB của sách đắt nhất và rẻ nhất.**

```sql
SELECT b.title, p.name AS publisher, b.price
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
WHERE b.price = (SELECT MAX(price) FROM book)
   OR b.price = (SELECT MIN(price) FROM book);
```

:::pitfall[`ORDER BY ... LIMIT 1` bỏ sót các dòng đồng hạng]{level=junior}
Lọc `WHERE price = (SELECT MAX(price) FROM book) OR price = (SELECT MIN(price) FROM book)` trả về **mọi** cuốn đồng hạng. `ORDER BY price DESC LIMIT 1` chỉ lấy một cuốn, có thể bỏ sót.
:::

**21. Tổng số sách các NXB đã xuất bản.**

Đề hơi mơ hồ. Nếu chỉ cần một con số thì `SELECT COUNT(*) FROM book;`. Mình hiểu là "số sách mỗi NXB kèm dòng tổng":

```sql
SELECT COALESCE(p.name, 'TOTAL') AS publisher, COUNT(*) AS book_count
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
GROUP BY p.name WITH ROLLUP;
```

:::til[`WITH ROLLUP` thêm dòng tổng, `GROUPING()` phân biệt nó với NULL thật]{level=mid}
`WITH ROLLUP` thêm dòng tổng cộng (cột nhóm bằng NULL). PostgreSQL viết `GROUP BY ROLLUP (p.name)`. Lưu ý `COALESCE` sẽ nhầm nếu cột nhóm vốn có NULL thật; khi đó dùng hàm `GROUPING(p.name)` để phân biệt.
:::

**22. Sách và NXB của sách có ít nhất một phiếu mượn được trả đúng hạn.**

```sql
SELECT b.title, p.name AS publisher
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
WHERE EXISTS (
  SELECT 1 FROM loan l
  WHERE l.book_id = b.book_id
    AND l.returned_at IS NOT NULL
    AND l.returned_at <= l.due_date
);
```

"Không trễ hạn" cần định nghĩa rõ: mình hiểu là *đã trả* và *trả trước hạn*. Phiếu đang mở mà chưa tới hạn thì chưa thể kết luận.

**23. Thành viên đã từng mượn sách và số lần mượn, sắp giảm dần.**

```sql
SELECT m.card_no, m.surname, m.given_name, COUNT(*) AS loan_count
FROM member m
JOIN loan l ON l.card_no = m.card_no
GROUP BY m.card_no, m.surname, m.given_name
ORDER BY loan_count DESC;
```

Khác câu 19: dùng `INNER JOIN` vì chỉ lấy người *đã* mượn.

**24. Số sách mỗi NXB, chỉ giữ NXB có từ 2 sách trở lên.**

```sql
SELECT p.pub_id, p.name, COUNT(*) AS book_count
FROM publisher p
JOIN book b ON b.pub_id = p.pub_id
GROUP BY p.pub_id, p.name
HAVING COUNT(*) >= 2;
```

**25. Thành viên đã mượn sách `crime story` ít nhất hai lần.**

```sql
SELECT m.card_no, m.surname, m.given_name, COUNT(*) AS crime_loans
FROM member m
JOIN loan l ON l.card_no = m.card_no
JOIN book b ON b.book_id = l.book_id
WHERE b.type = 'crime story'
GROUP BY m.card_no, m.surname, m.given_name
HAVING COUNT(*) >= 2;
```

Lọc thể loại ở `WHERE` (trước khi gom), ngưỡng số lượng ở `HAVING` (sau khi gom). Nếu cần "hai cuốn *khác nhau*" thì dùng `COUNT(DISTINCT l.book_id)`.

**26. Sách đang mượn chưa trả, ngày mượn và số ngày quá hạn.**

```sql
SELECT b.title, l.date_out,
       GREATEST(DATEDIFF(CURRENT_DATE, l.due_date), 0) AS days_overdue
FROM loan l
JOIN book b ON b.book_id = l.book_id
WHERE l.returned_at IS NULL;
```

`DATEDIFF(a, b)` trong MySQL trả về `a - b` tính theo ngày. `GREATEST(..., 0)` để sách chưa tới hạn hiện 0 thay vì số âm. PostgreSQL: `GREATEST(CURRENT_DATE - l.due_date::date, 0)`.

**27. Tên sách và NXB của sách chưa trả, quá hạn hơn 7 ngày.**

```sql
SELECT b.title, p.name AS publisher,
       DATEDIFF(CURRENT_DATE, l.due_date) AS days_overdue
FROM loan l
JOIN book b      ON b.book_id = l.book_id
JOIN publisher p ON p.pub_id = b.pub_id
WHERE l.returned_at IS NULL
  AND l.due_date < CURRENT_DATE - INTERVAL 7 DAY;
```

:::pitfall[Bọc cột trong hàm làm điều kiện không dùng được index]{level=mid}
Viết điều kiện dạng `due_date < <hằng số>` thay vì `DATEDIFF(...) > 7`. Bọc cột trong hàm sẽ không dùng được index trên `due_date` (điều kiện không còn **sargable**), còn so cột trơn với một hằng số tính sẵn thì dùng được.
:::

**28. Hôm nay mỗi nhân viên lập bao nhiêu phiếu.**

```sql
SELECT e.emp_id, e.surname, e.given_name, COUNT(l.invoice_no) AS invoices_today
FROM employee e
LEFT JOIN loan l
       ON l.emp_id = e.emp_id
      AND l.date_out >= CURRENT_DATE
      AND l.date_out <  CURRENT_DATE + INTERVAL 1 DAY
GROUP BY e.emp_id, e.surname, e.given_name;
```

:::pitfall[Đếm theo "hôm nay": điều kiện trong `ON`, khoảng nửa mở và timezone]{level=mid}
Khi đếm số phiếu mỗi nhân viên lập "hôm nay" bằng `employee LEFT JOIN loan`, có ba điểm dễ sai:

- Điều kiện ngày nằm trong `ON` (không phải `WHERE`) để nhân viên không lập phiếu nào vẫn hiện số 0.
- Dùng khoảng nửa mở `[hôm nay, ngày mai)` thay vì `DATE(date_out) = CURRENT_DATE`, để index `(emp_id, date_out)` dùng được.
- "Hôm nay" theo timezone nào? `CURRENT_DATE` lấy timezone của session MySQL. Nếu server chạy UTC mà thư viện ở Việt Nam (UTC+7) thì 0h–7h sáng bị tính nhầm sang ngày hôm trước. Nên tính mốc ngày ở ứng dụng theo timezone nghiệp vụ rồi truyền vào làm tham số.
:::

**29. Sách có ít nhất một phiếu mượn và thuộc NXB ở Hà Nội, kèm số lần được mượn.**

```sql
SELECT b.title, COUNT(*) AS loan_count
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
JOIN loan l      ON l.book_id = b.book_id
WHERE p.city = 'Hanoi'
GROUP BY b.book_id, b.title;
```

**30. Sách có giá thấp hơn giá trung bình toàn bộ và thuộc NXB ở Hà Nội.**

```sql
SELECT b.title, b.price
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
WHERE p.city = 'Hanoi'
  AND b.price < (SELECT AVG(price) FROM book);
```

"Giá trung bình của tất cả sách" là trung bình toàn bảng, không phải trung bình của sách Hà Nội, nên subquery không lọc theo thành phố. Nếu đề muốn trung bình của riêng sách Hà Nội thì subquery cũng phải join và lọc theo `city`. Lại là một chỗ cần hỏi lại yêu cầu.

## 7. Senior sẽ làm thêm gì trước khi lên production

Lời giải ở trên đúng với đề, nhưng một hệ thống thư viện thật còn phải sống qua vài năm dữ liệu và nhiều người dùng đồng thời. Dưới đây là những điểm mình sẽ nêu khi review schema này.

### 7.1. Trả sách và tính tiền phạt trong một câu lệnh

Cách viết ngây thơ: đọc phiếu lên Java, tính số ngày trễ, set `returnedAt`, `penalty`, rồi lưu. Hai thủ thư cùng bấm "trả sách" (hoặc một người bấm hai lần) sẽ chạy hai lần read-modify-write. Gộp lại thành một `UPDATE` có điều kiện:

```sql
UPDATE loan
SET returned_at = NOW(),
    penalty     = GREATEST(DATEDIFF(NOW(), due_date), 0) * 0.500   -- 0.5 mỗi ngày trễ
WHERE invoice_no = 1003
  AND returned_at IS NULL;
```

:::pitfall[Trả sách hai lần: thiếu điều kiện `returned_at IS NULL` sẽ ghi đè ngày trả và tiền phạt]{level=mid}
Câu `UPDATE loan SET returned_at = NOW(), penalty = ... WHERE invoice_no = ?` mà không có `AND returned_at IS NULL` sẽ chạy thành công cả ở lần bấm thứ hai, ghi đè ngày trả thật bằng thời điểm muộn hơn và cộng thêm tiền phạt. Thêm điều kiện đó biến lệnh thành **compare-and-set**: lần đầu cập nhật 1 dòng, lần sau 0 dòng. Ứng dụng kiểm tra số dòng bị ảnh hưởng (`executeUpdate()` trả về 0) để báo "phiếu đã được trả" thay vì báo lỗi chung chung. Đây cũng là cách làm thao tác "trả sách" trở nên idempotent.
:::

### 7.2. Index cho các truy vấn nóng

Những câu chạy nhiều nhất trong thư viện thật là "phiếu đang quá hạn" (câu 7, 27), "sách thành viên X đang giữ" và "phiếu hôm nay" (câu 28). Index `idx_loan_emp_date (emp_id, date_out)` đã phục vụ câu 28. Cho truy vấn quá hạn, mình thêm:

```sql
CREATE INDEX idx_loan_open_due ON loan (returned_at, due_date);
```

`returned_at IS NULL` được MySQL xử lý như một phép so bằng trên cột đầu, nên phần `due_date < ?` vẫn dùng được range scan trên cột thứ hai. PostgreSQL làm gọn hơn bằng partial index `ON loan (due_date) WHERE returned_at IS NULL`, chỉ chứa phiếu đang mở nên nhỏ hơn rất nhiều. Cách đọc `EXPLAIN` để kiểm tra nằm ở [bài index và hiệu năng truy vấn](/posts/database-phan-3).

### 7.3. Khoá tự nhiên hay khoá thay thế

:::tradeoff[`card_no` làm khoá chính hay thêm khoá thay thế `BIGINT`]{level=senior}
Đề cho mã thẻ `VARCHAR(5)` làm khoá chính của `member` (khoá tự nhiên). Lợi: không cần cột thừa, đọc dữ liệu dễ hiểu. Hại: mã thẻ là dữ liệu nghiệp vụ, có ngày sẽ đổi (mất thẻ, cấp lại, đổi định dạng sang 8 ký tự). Đổi PK nghĩa là cập nhật mọi FK ở `loan` và mọi hệ thống bên ngoài đang lưu mã đó. Trong InnoDB, mọi secondary index còn mang theo PK, nên PK dài làm mọi index to ra. Lựa chọn an toàn hơn: `id BIGINT AUTO_INCREMENT PRIMARY KEY` (khoá thay thế, không bao giờ đổi) cộng `UNIQUE (card_no)` để giữ ràng buộc nghiệp vụ. Giữ khoá tự nhiên chỉ khi nó thật sự bất biến (mã ISO quốc gia, mã tiền tệ).
:::

### 7.4. Dữ liệu tăng theo thời gian

Bảng `loan` chỉ thêm không bớt. Sau vài năm, phiếu đã đóng chiếm gần hết bảng nhưng hiếm khi được đọc. Hai hướng phổ biến: chuyển phiếu đã đóng quá N năm sang `loan_archive` bằng job chạy theo lô, hoặc partition theo `date_out` để xoá cả partition cũ trong một lệnh. Lưu ý MySQL không cho dùng foreign key trên bảng partition, nên partition là một quyết định có giá, cần cân nhắc trước khi thiết kế.

## Câu hỏi phỏng vấn

### Junior

:::interview[Vì sao câu 19 dùng `LEFT JOIN` và `COUNT(l.invoice_no)` thay vì `COUNT(*)`?]{level=junior}
`LEFT JOIN` giữ lại thành viên chưa mượn lần nào, với các cột của `loan` là NULL. `COUNT(*)` đếm dòng, nên thành viên đó vẫn được tính là 1. `COUNT(l.invoice_no)` chỉ đếm giá trị khác NULL, nên ra đúng 0.
:::

:::interview[Ở câu 25, điều kiện thể loại đặt ở `WHERE` còn ngưỡng số lần đặt ở `HAVING`. Vì sao?]{level=junior}
`WHERE` lọc từng dòng **trước** khi gom nhóm, nên lọc thể loại ở đó vừa đúng nghĩa vừa giảm số dòng phải gom. `HAVING` lọc **sau** khi gom, là chỗ duy nhất dùng được giá trị tổng hợp như `COUNT(*) >= 2`. Đặt điều kiện thể loại vào `HAVING` thì sai cú pháp (cột không nằm trong nhóm) hoặc chậm hơn.
:::

### Mid

:::interview[Làm sao đảm bảo "một cuốn sách chỉ có một phiếu mượn đang mở" ở tầng database?]{level=mid}
PostgreSQL: partial unique index `UNIQUE (book_id) WHERE returned_at IS NULL`. MySQL: generated column bằng `book_id` khi chưa trả, NULL khi đã trả, rồi đặt unique trên cột đó (unique cho phép nhiều NULL). Kiểm tra trong code thôi thì không đủ vì race condition giữa hai request đồng thời.
:::

:::interview[Đã validate dữ liệu ở tầng Java rồi, có cần `NOT NULL`, `CHECK`, FK trong database nữa không?]{level=mid}
Có. Database là cửa cuối cùng mà **mọi** đường ghi đều phải đi qua: script migration, job batch, một service khác, người chạy SQL tay. Validation ở Java chỉ bảo vệ đường đi qua code đó, và check-then-act không an toàn khi đồng thời. Ràng buộc trong DB rẻ, luôn đúng, và còn là tài liệu sống của nghiệp vụ. Validation ở ứng dụng vẫn cần để trả lỗi thân thiện cho người dùng; hai lớp bổ sung cho nhau.
:::

### Senior

:::interview[Bảng `loan` lên 50 triệu dòng, màn hình "phiếu quá hạn" chậm dần. Bạn xử lý thế nào?]{level=senior}
Đầu tiên chạy `EXPLAIN` để xem có full scan không. Truy vấn lọc `returned_at IS NULL AND due_date < ?`, nên thêm index `(returned_at, due_date)` trên MySQL hoặc partial index `(due_date) WHERE returned_at IS NULL` trên PostgreSQL; phiếu đang mở chỉ là phần nhỏ nên index rất gọn. Kế đến là phân trang keyset thay vì `OFFSET` nếu danh sách dài. Về dài hạn: archive phiếu đã đóng lâu năm sang bảng riêng để bảng nóng nhỏ lại. Nếu báo cáo tổng hợp vẫn nặng thì đẩy sang replica đọc hoặc kho dữ liệu, không chạy trên primary.
:::

:::interview[Đề có chỗ mơ hồ (ví dụ "xoá sách", "không trễ hạn"). Bạn làm gì?]{level=senior}
Không tự đoán rồi code. Ghi lại các cách hiểu có thể và hệ quả của từng cách (xoá cứng làm mất lịch sử mượn và vướng FK; "không trễ" có tính phiếu đang mở chưa tới hạn không), đề xuất một cách mặc định có lý do, rồi xác nhận với người ra yêu cầu. Câu trả lời được chốt nên thành test case hoặc ghi vào spec, để lần sau không phải hỏi lại. Với dữ liệu, mặc định an toàn là không mất thông tin: soft delete thay vì xoá cứng.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| generated column | /ˈdʒenəreɪtɪd ˈkɒləm/ | cột sinh tự động | "I used a generated column to emulate a partial unique index in MySQL." |
| sargable | /ˈsɑːɡəbl/ | điều kiện dùng được index | "Wrapping the column in DATE() makes the predicate non-sargable." |
| semi-join | /ˈsemi dʒɔɪn/ | phép nửa kết nối (EXISTS) | "EXISTS acts as a semi-join, so it doesn't duplicate rows." |
| ambiguous requirement | /æmˈbɪɡjuəs rɪˈkwaɪəmənt/ | yêu cầu mơ hồ | "The requirement was ambiguous, so I confirmed whether 'delete' meant hard or soft delete." |
| partial index | /ˈpɑːʃl ˈɪndeks/ | index chỉ chứa các dòng thoả một điều kiện | "A partial unique index on open loans enforces one active loan per book." |
| surrogate key | /ˈsʌrəɡət kiː/ | khoá thay thế, không mang nghĩa nghiệp vụ | "I'd use a surrogate key and keep the card number as a unique business key." |
| natural key | /ˈnætʃrəl kiː/ | khoá tự nhiên lấy từ dữ liệu nghiệp vụ | "Natural keys are risky when the business can change them." |
| half-open interval | /hɑːf ˈəʊpən ˈɪntəvl/ | khoảng nửa mở [a, b) | "I filter by a half-open interval so the index on date_out can be used." |
| overdue | /ˌəʊvəˈdjuː/ | quá hạn | "An overdue loan is one that's still open after its due date." |
| idempotent | /ˌaɪdemˈpəʊtənt/ | gọi nhiều lần cho cùng kết quả | "Guarding the update with returned_at IS NULL makes the return idempotent." |
| race condition | /reɪs kənˈdɪʃn/ | lỗi do hai thao tác đồng thời chen nhau | "A check-then-insert in the service layer has a race condition." |
| soft delete | /sɒft dɪˈliːt/ | đánh dấu đã xoá thay vì xoá thật | "For a library I'd soft delete books to keep the loan history." |

---

*Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
