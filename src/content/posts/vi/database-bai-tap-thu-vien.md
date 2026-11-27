---
title: "Database: bài tập thư viện, sửa đề và duyệt schema trước khi truy vấn"
description: "Bài tập thư viện theo thứ tự làm thật: sửa đề, biến quy tắc nghiệp vụ thành ràng buộc, giả lập partial unique index trên MySQL, trả sách idempotent, duyệt schema và SQL do AI viết; 30 câu truy vấn kèm lời giải để luyện thêm."
date: 2026-11-17
area: database
level: mid
kind: concept
series: backend-fundamentals
tags: [schema-design, partial-unique-index, check-constraint, sargable, semi-join]
---

> Cụm bài **Database**: [1. Bảng và SQL cơ bản](/posts/database) · [2. ERD, JOIN, GROUP BY](/posts/database-erd-join-group-by) · [3. Chuẩn hoá](/posts/database-phan-2) · **4. Bài tập thư viện** · [5. Index và hiệu năng truy vấn](/posts/database-phan-3) · [6. Transaction và locking](/posts/transaction-isolation-locking)

> Cụm bài **Database**: [1. Bảng và SQL cơ bản](/posts/database) · [2. ERD, JOIN, GROUP BY](/posts/database-erd-join-group-by) · [3. Chuẩn hoá](/posts/database-phan-2) · **4. Bài tập thư viện** · [5. Index và hiệu năng truy vấn](/posts/database-phan-3) · [6. Transaction và locking](/posts/transaction-isolation-locking)

:::summary
```mermaid
flowchart LR
  R["Đề: một cuốn<br/>một người mượn"] --> W["UNIQUE(book_id)<br/>không mượn lại được"]
  R --> J["kiểm tra ở Java<br/>lọt race 40 ms"]
  R --> P["tối đa một phiếu mở<br/>ràng buộc trong DB"]
```

- Trước khi truy vấn, kiểm tra schema trả lời được câu hỏi nghiệp vụ: đề thiếu `returned_at`.
- "Một cuốn một người mượn" là tối đa **một phiếu đang mở**, không phải `UNIQUE(book_id)`.
- MySQL không có partial index: generated column (NULL khi đã trả) + `UNIQUE`.
- Ràng buộc trong DB chặn race mà check-then-insert ở Java để lọt; trả sách là một compare-and-set.
- AI viết 30 câu truy vấn trong một phút; bạn sửa đề, duyệt schema, bắt bẫy NULL, `COUNT(cột)` cho số 0, ngày giờ.

**Đọc tiếp nếu:** bạn sắp biến đề nghiệp vụ thành schema, hoặc duyệt schema và SQL do AI sinh.
:::

::::sheet
### Sửa đề trước khi code
Thư viện có thành viên, nhân viên, NXB, sách và **phiếu mượn**. Trước khi code, kiểm tra mô hình có trả lời được câu hỏi nghiệp vụ không.

- Đề thiếu ngày trả: thêm `returned_at` (NULL là chưa trả)
- Ngày mượn, hạn trả phải `NOT NULL`
- Thiếu `CHECK (penalty >= 0)` dù đề yêu cầu
- Đề mơ hồ ("xoá", "không trễ hạn") thì hỏi lại

### Một cuốn, một phiếu đang mở
"Một cuốn chỉ một người mượn" nghĩa là tối đa **một phiếu đang mở**, không phải mượn cả đời một lần. Cần **partial unique index**: unique chỉ áp lên dòng thoả điều kiện.

| Cách | Kết quả |
| --- | --- |
| `UNIQUE(book_id)` | Sai: mỗi cuốn chỉ mượn được một lần |
| MySQL | Generated column NULL khi đã trả + `UNIQUE` |
| PostgreSQL | `UNIQUE ... WHERE returned_at IS NULL` |

### Ràng buộc chặn race condition
Hai thủ thư cùng bấm "cho mượn": **check-then-insert** trong Java để lọt, còn unique index trong DB thì không, dù dữ liệu ghi từ đâu.

```mermaid
flowchart TD
  A["Thủ thư 1: cho mượn B0001"] --> C["INSERT loan"]
  B["Thủ thư 2: cho mượn B0001"] --> C
  C --> D{"uq_loan_one_open_per_book"}
  D -->|"lượt đầu"| E["Ghi thành công"]
  D -->|"lượt sau"| F["ERROR 1062 Duplicate entry"]
```

### Bẫy khi viết truy vấn
Phần lớn 30 câu chỉ luyện SELECT, JOIN, GROUP BY. Cái đáng nhớ là vài bẫy về **NULL**, đếm số 0, index và ngày giờ.

| Bẫy | Cách đúng |
| --- | --- |
| Đếm mất dòng số 0 | `LEFT JOIN` + `COUNT(cột bảng phải)` |
| `JOIN` nhân dòng | Lọc "có ít nhất một" bằng `EXISTS` |
| `DATEDIFF(cột)` bỏ qua index | So cột trơn với hằng số |
| `DATE(date_out) = CURRENT_DATE` | Khoảng nửa mở, để ý timezone |

### Trả sách bấm hai lần vô hại
Đọc lên Java rồi lưu thì hai lần bấm ghi đè nhau. Một câu **compare-and-set** chỉ ghi khi phiếu còn mở: lần đầu 1 dòng, lần sau 0 dòng.

```sql
UPDATE loan
SET returned_at = NOW(),
    penalty = GREATEST(
      DATEDIFF(NOW(), due_date), 0) * 0.500
WHERE invoice_no = 1003
  AND returned_at IS NULL;
```

### Ghi nhớ
- Ràng buộc trong DB vẫn cần dù đã validate ở Java.
- Quá hạn luôn kèm `returned_at IS NULL`.
- Lọc trước khi gom ở `WHERE`, ngưỡng sau khi gom ở `HAVING`.
- Khoá tự nhiên hay đổi: dùng `BIGINT` + `UNIQUE (card_no)`.
### Điểm phỏng vấn
- Vì sao `UNIQUE(book_id)` sai? → Chặn mượn lại sau khi đã trả.
- Validate Java rồi, cần ràng buộc DB? → Có, check-then-insert lọt race condition.
- Làm trả sách idempotent? → `UPDATE ... WHERE returned_at IS NULL`, kiểm tra số dòng.
### Lỗi thường gặp
- `DELETE` sách có lịch sử mượn: lỗi FK, nên soft delete.
- `ORDER BY price LIMIT 1` bỏ sót sách đồng giá.
- Bọc cột trong hàm làm điều kiện không dùng được index.
::::

## 1. Vấn đề thật

Đề ghi "một cuốn chỉ một người mượn". Schema đầu đặt `UNIQUE(book_id)`: test xanh, nhưng tuần thứ hai không cuốn nào mượn lại được. Bản sửa chuyển sang kiểm tra ở Java; hai thủ thư bấm cách nhau 40 ms, B0001 nằm trong 2 phiếu đang mở.

## 2. Vì sao schema sai trước cả khi viết truy vấn

**Ý chính:** đề nói theo thời gian ("tại một thời điểm"), còn ràng buộc đơn giản áp lên mọi dòng mãi mãi; quy tắc chỉ đứng vững khi nằm trong database.

```mermaid
flowchart LR
  B["Cuốn B0001"] --> L1["phiếu 1: đã trả"]
  B --> L2["phiếu 2: đã trả"]
  B --> L3["phiếu 3: đang mở"]
  L3 --> C{"tối đa một<br/>phiếu đang mở"}
```

Một cuốn có nhiều phiếu theo thời gian (1-n), mỗi lúc chỉ một phiếu mở. Đọc kỹ đề thì ra năm chỗ phải sửa:

| # | Chỗ có vấn đề | Cách sửa |
| --- | --- | --- |
| 1 | Hỏi "sách chưa trả", "phiếu không trễ hạn" mà không có cột ngày trả | Thêm `returned_at DATETIME NULL` (NULL = chưa trả) |
| 2 | `UNIQUE(book_id)`: mỗi cuốn cả đời chỉ mượn được một lần | Tại một thời điểm chỉ một phiếu *đang mở* mỗi cuốn |
| 3 | Quan hệ "Book 1-1 Book_Invoice" | **Book 1-n Loan** (theo thời gian), tối đa một phiếu mở |
| 4 | Ngày mượn, hạn trả để NULL; thiếu `CHECK (penalty >= 0)` | `NOT NULL` + CHECK |
| 5 | Thể loại sách | `CHECK ... IN (...)` (MySQL ≥ 8.0.16), hoặc bảng `book_type` + FK |

Lỗi này không riêng Java: service Go hay Node.js kiểm tra "sách còn trên kệ" rồi insert cũng lọt race y hệt; chỉ ràng buộc trong database chặn mọi đường ghi.

## 3. Mô hình tư duy

**Ý chính:** dịch từng câu của đề thành một câu hỏi schema phải trả lời và một ràng buộc database giữ; câu nào không dịch được thì hỏi lại.

| Công cụ | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `NOT NULL`, `CHECK` | bắt buộc, miền giá trị cố định (`gender IN ('M', 'F')`) | danh sách hay đổi: bảng tra cứu + FK |
| `UNIQUE` thường | duy nhất mãi mãi (mã thẻ) | duy nhất "tại một thời điểm" |
| Partial unique | tối đa một phiếu mở mỗi cuốn | quy tắc trải nhiều bảng |
| Khoá ngoại mặc định `RESTRICT` | dòng có lịch sử (sách, thành viên) | |
| Soft delete | cần giữ lịch sử mượn | dữ liệu phải xoá thật theo luật |
| Kiểm tra ở ứng dụng | báo lỗi sớm, dễ hiểu | là lớp bảo vệ duy nhất |

Đề mơ hồ ("xoá", "không trễ hạn") thì ghi rõ cách hiểu đã chọn, hoặc hỏi lại.

## 4. Trong SQL và Java

**Ý chính:** quy tắc "một phiếu đang mở" là hai dòng DDL; Java chỉ cần dịch lỗi vi phạm thành thông báo nghiệp vụ.

```sql
-- MySQL: cột sinh ra chỉ có giá trị khi phiếu còn mở
CREATE TABLE loan (
  invoice_no   INT AUTO_INCREMENT PRIMARY KEY,
  book_id      VARCHAR(5) NOT NULL,
  date_out     DATETIME   NOT NULL,
  due_date     DATETIME   NOT NULL,
  returned_at  DATETIME   NULL,
  open_book_id VARCHAR(5) AS (CASE WHEN returned_at IS NULL THEN book_id END) STORED,
  CONSTRAINT uq_loan_one_open_per_book UNIQUE (open_book_id),
  CONSTRAINT chk_loan_dates CHECK (date_out < due_date)
);

-- PostgreSQL: partial unique index
CREATE UNIQUE INDEX uq_loan_open ON loan (book_id) WHERE returned_at IS NULL;

-- Trả sách: compare-and-set, lần bấm thứ hai sửa 0 dòng
UPDATE loan SET returned_at = NOW()
WHERE invoice_no = 1003 AND returned_at IS NULL;
```

Spring báo lỗi 1062 bằng `DuplicateKeyException` (lớp con của `DataIntegrityViolationException`); bắt nó để trả "sách đang được mượn" thay vì lỗi 500. Lệnh trả sách thì kiểm tra số dòng `executeUpdate()` trả về.

Ngôn ngữ khác: Go, Node.js, C# dùng cùng DDL và cùng kiểu bắt lỗi unique. Mọi câu SQL đã chạy thử trên MySQL 8.4; đề đầy đủ, DDL, dữ liệu mẫu và việc làm thêm trước production nằm trong các mục gập. Nền ở [bảng và SQL cơ bản](/posts/database), [ERD, JOIN, GROUP BY](/posts/database-erd-join-group-by), [chuẩn hoá](/posts/database-phan-2).

::::deep[Đề bài gốc: thực thể và quy tắc]
**Ý chính:** thư viện quản lý thành viên, nhân viên, nhà xuất bản (NXB), sách và phiếu mượn; mỗi lần mượn là một phiếu do một nhân viên lập.

| Quan hệ | Quy tắc |
| --- | --- |
| Thành viên – sách | Một thành viên mượn được nhiều sách; tại một thời điểm, một cuốn chỉ nằm trong tay một thành viên |
| Nhân viên – phiếu | Mỗi phiếu do đúng một nhân viên lập; một nhân viên lập nhiều phiếu |
| NXB – sách | Một NXB in nhiều sách; mỗi sách thuộc đúng một NXB |
::::

::::deep[Thuộc tính và ràng buộc chi tiết của đề]
- Thành viên: mã thẻ (chuỗi ≤ 5 ký tự, khoá), họ, tên (≤ 15), địa chỉ (≤ 50), ngày sinh, giới tính (chỉ `M`/`F`), số điện thoại (≤ 15); tất cả bắt buộc.
- Nhân viên: mã tự tăng, họ, tên, ngày sinh (bắt buộc), ngày vào làm.
- Sách: mã (≤ 5 ký tự), thể loại (một trong: novel, historical, for kids, poems, crime story, science fiction, science), giá (decimal 3 chữ số thập phân), tiêu đề (bắt buộc).
- Nhà xuất bản: mã tự tăng, tên, thành phố (≤ 50), điện thoại (≤ 15); bắt buộc.
- Phiếu mượn: số phiếu tự tăng, ngày mượn, hạn trả (ngày mượn phải trước hạn trả), tiền phạt (decimal 3 chữ số thập phân, không âm, mặc định 0).
::::

::::deep[Partial index, generated column và bảng tra cứu]
:::til[MySQL không có partial index: giả lập bằng generated column + UNIQUE]{level=mid}
`open_book_id` bằng `book_id` khi chưa trả, `NULL` khi đã trả. Unique index của MySQL cho phép nhiều NULL, nên chỉ phiếu đang mở bị kiểm tra. PostgreSQL: `CREATE UNIQUE INDEX ... ON loan(book_id) WHERE returned_at IS NULL`.
:::

- **Partial index** là index chỉ chứa các dòng thoả một điều kiện. MySQL không có, PostgreSQL có.
- **Generated column** là cột database tự tính từ cột khác; ở đây `open_book_id` thay cho điều kiện `WHERE` của partial index.
- Thể loại hay thay đổi thì bảng tra cứu `book_type` + FK tốt hơn `CHECK ... IN (...)`, vì thêm thể loại không cần `ALTER TABLE`.
::::

::::deep[ERD]
**Ý chính:** bốn quan hệ 1-n: thành viên, nhân viên và sách nối tới phiếu mượn; NXB nối tới sách.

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
::::

::::deep[Tạo bảng]
**Ý chính:** đưa mọi quy tắc của đề vào ràng buộc (`NOT NULL`, `CHECK`, FK, `UNIQUE`) để database tự giữ dữ liệu đúng, dù ghi từ đâu.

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
Hai thủ thư cùng bấm "cho mượn": check-then-insert (kiểm tra rồi mới ghi) ở ứng dụng để lọt, còn `uq_loan_one_open_per_book` chặn ngay ở database:

```text
ERROR 1062 (23000): Duplicate entry 'B0001' for key 'loan.uq_loan_one_open_per_book'
```

Race condition: xem [bài transaction và locking](/posts/transaction-isolation-locking).
:::
::::

::::deep[Dữ liệu mẫu]
**Ý chính:** ngày mượn tính tương đối theo `NOW()`, nên "quá hạn", "hôm nay" luôn có nghĩa bất kể chạy lúc nào.

Có đủ trường hợp: trả đúng hạn, trả trễ, đang quá hạn, chưa tới hạn, mượn hôm nay. M0004 chưa mượn lần nào; "Little Lantern" giá 8.5 đang được mượn.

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
::::

::::deep[Trả sách và tính tiền phạt trong một câu lệnh]
**Ý chính:** hệ thống thật phải chịu người dùng đồng thời và vài năm dữ liệu.

**7.1. Trả sách và tính tiền phạt trong một câu lệnh**

Đọc phiếu lên Java, set `returnedAt`, `penalty` rồi lưu thì hai lần bấm "trả sách" chạy hai lần read-modify-write. Gộp thành một `UPDATE` có điều kiện:

```sql
UPDATE loan
SET returned_at = NOW(),
    penalty     = GREATEST(DATEDIFF(NOW(), due_date), 0) * 0.500   -- 0.5 mỗi ngày trễ
WHERE invoice_no = 1003
  AND returned_at IS NULL;
```

:::pitfall[Trả sách hai lần: thiếu điều kiện `returned_at IS NULL` sẽ ghi đè ngày trả và tiền phạt]{level=mid}
Thiếu `AND returned_at IS NULL`, lần bấm thứ hai ghi đè ngày trả thật và cộng thêm tiền phạt. Có nó, lệnh là **compare-and-set**: lần đầu 1 dòng, lần sau 0 dòng.
:::
::::

::::deep[Compare-and-set và idempotent]
- Read-modify-write: đọc, sửa trong app, ghi lại; hai thủ thư cùng bấm (hoặc một người bấm hai lần) là ghi đè nhau.
- **Compare-and-set**: chỉ ghi nếu dữ liệu vẫn đúng như mong đợi (ở đây: phiếu còn mở).
- Ứng dụng kiểm tra `executeUpdate()` trả về 0 để báo "phiếu đã được trả" thay vì lỗi chung chung.
- Nhờ vậy "trả sách" là idempotent: gọi nhiều lần cho cùng kết quả.
::::

::::deep[Index cho các truy vấn nóng]
Truy vấn nóng: "phiếu quá hạn" (câu 7, 27), "sách thành viên X đang giữ", "phiếu hôm nay" (câu 28, đã có `idx_loan_emp_date (emp_id, date_out)`). Cho phiếu quá hạn:

```sql
CREATE INDEX idx_loan_open_due ON loan (returned_at, due_date);
```

Kiểm tra bằng `EXPLAIN`: [bài index và hiệu năng truy vấn](/posts/database-phan-3).
::::

::::deep[Index cho phiếu đang mở trên MySQL và PostgreSQL]
| DB | Cách làm |
| --- | --- |
| MySQL | `returned_at IS NULL` là phép so bằng trên cột đầu, nên `due_date < ?` vẫn range scan trên cột thứ hai |
| PostgreSQL | Partial index `ON loan (due_date) WHERE returned_at IS NULL`, chỉ chứa phiếu đang mở nên nhỏ hơn nhiều |
::::

::::deep[Khoá tự nhiên hay khoá thay thế]
Mã thẻ `VARCHAR(5)` là **khoá tự nhiên**, có ngày sẽ đổi. An toàn hơn: `id BIGINT AUTO_INCREMENT PRIMARY KEY` (**khoá thay thế**) + `UNIQUE (card_no)`.
::::

::::deep[Vì sao khoá tự nhiên rủi ro]
:::tradeoff[`card_no` làm khoá chính hay thêm khoá thay thế `BIGINT`]{level=senior}
Đề cho mã thẻ `VARCHAR(5)` làm khoá chính của `member`: đó là **khoá tự nhiên** (lấy từ dữ liệu nghiệp vụ). Lợi: không cần cột thừa, dữ liệu dễ đọc.

Hại:

- Mã thẻ có ngày sẽ đổi (mất thẻ, cấp lại, đổi sang 8 ký tự). Đổi PK nghĩa là cập nhật mọi FK ở `loan` và mọi hệ thống bên ngoài đang lưu mã đó.
- Trong InnoDB, mọi secondary index mang theo PK, nên PK dài làm mọi index to ra.

An toàn hơn: `id BIGINT AUTO_INCREMENT PRIMARY KEY` (**khoá thay thế**, không bao giờ đổi) cộng `UNIQUE (card_no)` để giữ ràng buộc nghiệp vụ. Chỉ giữ khoá tự nhiên khi nó thật sự bất biến (mã ISO quốc gia, mã tiền tệ).
:::
::::

::::deep[Dữ liệu tăng theo thời gian]
Bảng `loan` chỉ thêm không bớt; phiếu đã đóng dần chiếm gần hết bảng mà hiếm khi được đọc.

| Hướng | Giá phải trả |
| --- | --- |
| Job theo lô chuyển phiếu đóng quá N năm sang `loan_archive` | Thêm một job phải vận hành |
| Partition theo `date_out`, xoá partition cũ một lệnh | MySQL không cho foreign key trên bảng partition; quyết từ lúc thiết kế |
::::

## 5. Làm việc với AI

**Ý chính:** AI viết DDL và truy vấn nhanh hơn bạn, nhưng không biết đề thiếu gì và hay sinh dữ liệu mẫu quá "đẹp", nên lỗi nằm im tới production.

**Giao cho AI:** DDL từ ERD đã chốt, bản nháp truy vấn (kiểu 30 câu ở mục 6). Dữ liệu mẫu theo `NOW()` đủ ca: trả đúng hạn, trả trễ, quá hạn, mượn hôm nay, chưa từng mượn.

**Tự kiểm trong code AI viết:**

- [ ] Mỗi câu hỏi nghiệp vụ trong đề có cột để trả lời (ví dụ `returned_at`).
- [ ] Quy tắc "tại một thời điểm" là partial unique, không phải `UNIQUE` thường.
- [ ] Ngày mượn, hạn trả `NOT NULL`; có `CHECK (penalty >= 0)` và `CHECK (date_out < due_date)`.
- [ ] Mọi điều kiện quá hạn kèm `returned_at IS NULL`.
- [ ] "Mỗi X kèm số lượng" dùng `LEFT JOIN` + `COUNT(cột bảng phải)`.
- [ ] Điều kiện ngày so cột trơn, khoảng nửa mở, mốc ngày theo timezone nghiệp vụ.
- [ ] Lệnh trả sách có `AND returned_at IS NULL` và kiểm tra số dòng.

**Prompt mẫu:**

```text
Đây là đề nghiệp vụ hệ thống thư viện và DDL bạn vừa viết.
1. Liệt kê mọi câu hỏi nghiệp vụ trong đề và cột trả lời từng câu; câu nào thiếu cột thì nói rõ.
2. Với mỗi quy tắc ("một cuốn một người mượn"...), ràng buộc nào trong DDL giữ nó? Quy tắc nào chỉ được kiểm ở ứng dụng?
3. Liệt kê chỗ đề mơ hồ và hỏi tôi, đừng tự chọn.
4. Sinh dữ liệu mẫu theo NOW() phủ: trả đúng hạn, trả trễ, quá hạn, mượn hôm nay, thành viên chưa mượn.
Chưa viết truy vấn cho tới khi tôi trả lời bước 3.
```

## 6. Bài tập thời AI

**Ý chính:** luyện phán đoán trên schema và SQL người khác viết: tìm quy tắc dịch sai, chọn câu đúng, đọc sự cố trả sách.

### Bài 1: Duyệt bảng `loan` AI viết

AI trả DDL dưới đây, kèm lời "đã chặn hai người mượn cùng một cuốn bằng ràng buộc DB". Tìm lỗi, nêu test chứng minh, rồi sửa.

```sql
CREATE TABLE loan (
  invoice_no  INT AUTO_INCREMENT PRIMARY KEY,
  card_no     VARCHAR(5) NOT NULL,
  book_id     VARCHAR(5) NOT NULL UNIQUE,
  date_out    DATETIME,
  due_date    DATETIME,
  returned_at DATETIME NULL,
  penalty     DECIMAL(10,3) DEFAULT 0
);
```

::::deep[Lời giải Bài 1]
- **`book_id ... UNIQUE`** chặn đúng ca hai người cùng mượn, nhưng chặn luôn mọi lần mượn lại sau khi đã trả. Test: mượn B0001, trả, mượn lại; lần thứ hai báo lỗi 1062. Sửa: bỏ `UNIQUE`, thêm `open_book_id` + `uq_loan_one_open_per_book` (MySQL) hoặc partial unique index (PostgreSQL).
- `date_out`, `due_date` cho NULL: phiếu không có hạn trả thì không bao giờ quá hạn. Thêm `NOT NULL` và `CHECK (date_out < due_date)`.
- `penalty` thiếu `NOT NULL` và `CHECK (penalty >= 0)`.
- Thiếu khoá ngoại tới `member`, `book`, `employee` và cột `emp_id` (mỗi phiếu do một nhân viên lập).
::::

### Bài 2: Chọn trong ba câu SQL AI đề xuất

Yêu cầu: "sách chưa trả, quá hạn hơn 7 ngày" (câu 27), bảng `loan` có index `(returned_at, due_date)`. Chọn một câu, loại hai câu kia có lý do.

```sql
-- A
SELECT book_id FROM loan WHERE DATEDIFF(NOW(), due_date) > 7;
-- B
SELECT book_id FROM loan WHERE returned_at IS NULL AND DATEDIFF(NOW(), due_date) > 7;
-- C
SELECT book_id FROM loan WHERE returned_at IS NULL AND due_date < NOW() - INTERVAL 7 DAY;
```

::::deep[Lời giải Bài 2]
- **Chọn C.** Đúng nghĩa (chỉ phiếu đang mở) và **sargable**: so cột trơn `due_date` với một hằng số, nên index `(returned_at, due_date)` dùng được (so bằng trên cột đầu, range trên cột thứ hai).
- **A** sai nghĩa: sách đã trả từ lâu vẫn bị tính quá hạn, vì thiếu `returned_at IS NULL`.
- **B** đúng nghĩa nhưng bọc cột trong `DATEDIFF`, nên không dùng được phần `due_date` của index.
- Trên PostgreSQL có thể thay index bằng partial index `ON loan (due_date) WHERE returned_at IS NULL`.
::::

### Bài 3: Đọc sự cố trả sách

M0002 khiếu nại: phiếu 1003 trả đúng hạn tuần trước, giờ bị phạt 3.0 và ngày trả là hôm nay. Log có hai lệnh "trả sách" cho phiếu 1003, lệnh sau do job xử lý lại hàng đợi sau 6 ngày. Code: đọc phiếu lên Java, set `returnedAt`, `penalty`, rồi lưu. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 3]
- **Chẩn đoán:** lệnh trả sách không idempotent. Read-modify-write ở Java không kiểm tra phiếu đã đóng, nên lần xử lý lại ghi đè ngày trả thật và tính phạt 6 ngày × 0.5 = 3.0.
- **15 phút:** sửa tay phiếu 1003 về ngày trả và tiền phạt đúng (lấy từ log lần đầu), tạm dừng job xử lý lại, tìm các phiếu khác bị ghi đè cùng kiểu trong log.
- **Sửa gốc:** gộp thành một `UPDATE ... WHERE invoice_no = ? AND returned_at IS NULL` (compare-and-set); lần sau sửa 0 dòng, ứng dụng báo "phiếu đã được trả". Có thể ghi thêm id sự kiện đã xử lý để chống chạy lặp ở tầng hàng đợi.
::::

::::deep[Luyện thêm: 30 câu truy vấn và bảng bẫy]
**Ý chính:** tự viết từng câu trước rồi mở lời giải để so; cái đáng nhớ là vài bẫy về NULL, đếm số 0, index và ngày giờ.

1. Toàn bộ thông tin sách.
2. Tên và địa chỉ của các thành viên nam.
3. Tổng giá của tất cả sách.
4. Tên và ngày sinh nhân viên, sắp theo ngày sinh tăng dần.
5. Tên và giá sách loại `novel`, giá từ cao xuống thấp.
6. Số nhà xuất bản trong hệ thống.
7. Tên sách và hạn trả của những phiếu đang quá hạn.
8. Số sách theo từng thể loại.
9. Mọi thông tin sách mà thành viên M0001 đã mượn.
10. Đặt giá mọi sách `historical` thành 25.99.
11. Xoá các sách có giá dưới 10.
12. Tên sách và ngày mượn của sách thể loại `science fiction`.
13. Giá trung bình của tất cả sách.
14. Tên sách và tên NXB của sách có tiêu đề bắt đầu bằng "The".
15. Tên sách và ngày mượn mà thành viên M0002 đã mượn, với sách giá trên 20.
16. Sách và tên NXB, chỉ những sách có ít nhất một phiếu mượn.
17. Số sách mỗi NXB đã xuất bản.
18. Tên sách và NXB của sách có giá cao hơn giá trung bình.
19. Mọi thành viên và số lần mượn sách của họ.
20. Tên sách và NXB của sách đắt nhất và rẻ nhất.
21. Tổng số sách các NXB đã xuất bản.
22. Sách và NXB của sách có ít nhất một phiếu mượn được trả đúng hạn.
23. Thành viên đã từng mượn sách và số lần mượn, sắp giảm dần.
24. Số sách mỗi NXB, chỉ giữ NXB có từ 2 sách trở lên.
25. Thành viên đã mượn sách `crime story` ít nhất hai lần.
26. Sách đang mượn chưa trả, ngày mượn và số ngày quá hạn.
27. Tên sách và NXB của sách chưa trả, quá hạn hơn 7 ngày.
28. Hôm nay mỗi nhân viên lập bao nhiêu phiếu.
29. Sách có ít nhất một phiếu mượn và thuộc NXB ở Hà Nội, kèm số lần được mượn.
30. Sách có giá thấp hơn giá trung bình toàn bộ và thuộc NXB ở Hà Nội.

| Câu | Bẫy | Cách đúng |
| --- | --- | --- |
| 7, 26, 27 | Sách đã trả từ lâu vẫn bị tính quá hạn | Luôn kèm `returned_at IS NULL` |
| 17, 19, 28 | Dòng không có phiếu biến mất | `LEFT JOIN` + `COUNT(cột của bảng phải)` để hiện số 0 |
| 11 | `DELETE FROM book WHERE price < 10` lỗi FK | Hỏi "xoá" nghĩa là gì; thư viện nên soft delete |
| 27 | `DATEDIFF(...) > 7` không **sargable** | `due_date < <hằng số>` |
| 28 | `DATE(date_out) = CURRENT_DATE` | Điều kiện trong `ON`, khoảng nửa mở `[hôm nay, ngày mai)`, để ý timezone |
| 21, 22, 30 | Đề mơ hồ | Chọn một cách hiểu và nói rõ, hoặc hỏi lại |
::::

::::deep[Xoá dòng có lịch sử, sargable và "hôm nay"]
:::tradeoff[Xoá dòng đã có lịch sử: bỏ qua, xoá lịch sử hay soft delete]{level=mid}
`DELETE FROM book WHERE price < 10` trơn sẽ **lỗi FK** nếu cuốn đó từng có phiếu mượn ("Little Lantern" giá 8.5 đang được mượn). Ba lựa chọn:

- Bỏ qua sách có lịch sử (lời giải câu 11).
- Xoá lịch sử mượn trước: mất dữ liệu kiểm toán, không nên.
- Soft delete (`is_active = 0`): đánh dấu đã xoá thay vì xoá thật. Với thư viện, mình chọn cách này.

Câu cần hỏi lại người ra yêu cầu là "xoá" nghĩa là gì.
:::

:::pitfall[Bọc cột trong hàm làm điều kiện không dùng được index]{level=mid}
Viết `due_date < <hằng số>` thay vì `DATEDIFF(...) > 7` (câu 27). Bọc cột trong hàm làm điều kiện không còn **sargable** (dùng được index), nên index trên `due_date` bị bỏ qua. So cột trơn với một hằng số tính sẵn thì dùng được.
:::

:::pitfall[Đếm theo "hôm nay": điều kiện trong `ON`, khoảng nửa mở và timezone]{level=mid}
Câu 28 đếm phiếu mỗi nhân viên lập "hôm nay" bằng `employee LEFT JOIN loan`. Ba điểm dễ sai:

- Điều kiện ngày nằm trong `ON`, không phải `WHERE`, để nhân viên không lập phiếu nào vẫn hiện số 0.
- Dùng khoảng nửa mở `[hôm nay, ngày mai)` thay vì `DATE(date_out) = CURRENT_DATE`, để index `(emp_id, date_out)` dùng được.
- `CURRENT_DATE` lấy timezone của session MySQL. Server chạy UTC mà thư viện ở Việt Nam (UTC+7) thì 0h–7h sáng bị tính sang ngày hôm trước. Nên tính mốc ngày ở ứng dụng theo timezone nghiệp vụ rồi truyền vào làm tham số.
:::
::::

::::deep[Lời giải câu 1–10]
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

Không có `returned_at IS NULL` thì sách đã trả từ lâu vẫn bị tính là quá hạn.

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
::::

::::deep[Lời giải câu 11–20]
**11. Xoá các sách có giá dưới 10.**

```sql
DELETE FROM book
WHERE price < 10
  AND NOT EXISTS (SELECT 1 FROM loan l WHERE l.book_id = book.book_id);
```

Vì sao phải có `NOT EXISTS`: xem khối "Xoá dòng đã có lịch sử" ở trên.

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

Subquery không tương quan (non-correlated, không phụ thuộc dòng bên ngoài) chỉ chạy một lần.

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
::::

::::deep[Lời giải câu 21–30]
**21. Tổng số sách các NXB đã xuất bản.**

Đề hơi mơ hồ. Nếu chỉ cần một con số thì `SELECT COUNT(*) FROM book;`. Mình hiểu là "số sách mỗi NXB kèm dòng tổng":

```sql
SELECT COALESCE(p.name, 'TOTAL') AS publisher, COUNT(*) AS book_count
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
GROUP BY p.name WITH ROLLUP;
```

:::til[`WITH ROLLUP` thêm dòng tổng, `GROUPING()` phân biệt nó với NULL thật]{level=mid}
`WITH ROLLUP` thêm dòng tổng cộng (cột nhóm bằng NULL). PostgreSQL viết `GROUP BY ROLLUP (p.name)`. `COALESCE` sẽ nhầm nếu cột nhóm vốn có NULL thật; khi đó dùng hàm `GROUPING(p.name)` để phân biệt.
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

Điều kiện so `due_date` trơn với hằng số để dùng được index (xem khối "Bọc cột trong hàm" ở trên).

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

"Giá trung bình của tất cả sách" là trung bình toàn bảng, nên subquery không lọc theo thành phố. Nếu đề muốn trung bình của riêng sách Hà Nội thì subquery cũng phải join và lọc theo `city`. Lại là một chỗ cần hỏi lại yêu cầu.
::::

## Ghi nhớ

- [ ] Vì sao `UNIQUE(book_id)` sai; giả lập partial unique index trên MySQL.
- [ ] Ràng buộc DB vẫn cần dù đã validate ở Java.
- [ ] "Mỗi X kèm số lượng" vẫn hiện số 0; `WHERE` khác `HAVING`.
- [ ] Điều kiện ngày sargable, khoảng nửa mở, để ý timezone.
- [ ] "Trả sách" idempotent bằng `UPDATE ... WHERE returned_at IS NULL`.
- [ ] Đề mơ hồ ("xoá", "không trễ hạn") thì hỏi lại.
- [ ] Giao AI viết truy vấn; tự sửa đề và duyệt schema theo checklist mục 5.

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
