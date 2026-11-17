---
title: "Database (phần 1): Bảng, SQL, ERD, JOIN và GROUP BY"
description: "Từ lý do cần database đến cách thiết kế ERD, tạo quan hệ 1-1, 1-n, n-n, viết JOIN, GROUP BY, HAVING và hiểu thứ tự thực thi của một câu SQL."
date: 2026-11-17
area: database
level: junior
kind: concept
series: backend-fundamentals
tags: [primary-key, foreign-key, erd, join, group-by, null-handling]
---

Gần như mọi backend đều xoay quanh một việc: lưu dữ liệu sao cho đúng, đọc lại cho nhanh, và không để nó hỏng khi nhiều request cùng chạm vào. Database giải quyết đúng bài toán đó. Bài này là phần 1 của loạt ghi chép về database:

- **Phần 1 (bài này):** database là gì, bảng, kiểu dữ liệu, khoá chính, các lệnh SQL, ERD, quan hệ 1-1/1-n/n-n, JOIN, GROUP BY/HAVING, thứ tự thực thi SQL.
- **[Phần 2](/posts/database-phan-2):** chuẩn hoá dữ liệu 1NF → 5NF, khi nào nên phi chuẩn hoá, và bài tập lớn "hệ thống quản lý thư viện" với 30 câu truy vấn.
- **[Phần 3](/posts/database-phan-3):** index (B+tree, composite, covering, EXPLAIN), transaction, isolation level, locking/MVCC, N+1, phân trang, soft delete.

Mọi ví dụ dùng **MySQL 8** (InnoDB) vì khoá học dùng MySQL. Chỗ nào PostgreSQL khác đáng kể mình sẽ ghi chú.

## 1. Vì sao không lưu bằng file?

Trước khi có database, dữ liệu nằm rải rác trong file (CSV, file text, file nhị phân tự định nghĩa). Cách này nhanh lúc đầu nhưng sớm gặp các vấn đề sau:

| Vấn đề | Ví dụ cụ thể |
| --- | --- |
| **Dư thừa dữ liệu** (data redundancy) | Địa chỉ khách hàng được chép vào file đơn hàng, file hoá đơn, file giao hàng. |
| **Không nhất quán** (data inconsistency) | Khách đổi địa chỉ, sửa ở file này nhưng quên file kia, hai nơi cho hai kết quả khác nhau. |
| **Truy xuất khó** (difficult data access) | Muốn "tìm mọi đơn > 1 triệu trong tháng 3" phải tự viết code đọc và lọc từng dòng. |
| **Bảo mật kém** (security) | Quyền chỉ ở mức file: đọc được là đọc hết, không thể "cho xem cột tên nhưng ẩn cột lương". |
| **Truy cập đồng thời khó** (concurrent access) | Hai tiến trình cùng ghi một file, dòng của người này đè lên dòng của người kia. |

Thêm một điểm slide không nói: file system **không có transaction**. Nếu chương trình chết giữa lúc ghi hai file, bạn có một nửa dữ liệu mới và một nửa dữ liệu cũ. Database đảm bảo ACID (phần 3) để chuyện này không xảy ra.

## 2. Data, Database, DBMS

- **Data:** thông tin thô cần lưu: số, chữ, ảnh, âm thanh...
- **Database:** tập hợp dữ liệu được tổ chức theo một cấu trúc nhất định (bảng, document JSON, key-value, graph...) để lưu, tổ chức và truy cập hiệu quả.
- **DBMS** (Database Management System): phần mềm quản lý database. Nó:
  - định nghĩa cách dữ liệu được tổ chức (MySQL dùng bảng, MongoDB dùng document dạng JSON/BSON);
  - cung cấp ngôn ngữ truy vấn (SQL với RDBMS) để thêm, sửa, xoá, đọc;
  - lo phân quyền, đồng thời (concurrency), sao lưu và phục hồi (backup/recovery), ghi log để chịu được crash.

Một số DBMS phổ biến: MySQL, PostgreSQL, Microsoft SQL Server, Oracle (quan hệ); MongoDB (document); Redis (key-value).

> Người ta hay nói "database" khi ý là DBMS. Trong phỏng vấn nên phân biệt: *MySQL là một DBMS, còn `shop_db` là một database chạy trên nó.*

### Lịch sử ngắn

| Năm | Sự kiện |
| --- | --- |
| ~3000 TCN | Người xưa ghi chép (ví dụ đơn thuốc) lên bảng đất sét/đá: "database" đầu tiên theo nghĩa rộng. |
| 1938 | Máy tính lập trình được đầu tiên ra đời. |
| 1961–1964 | Khái niệm *file system* xuất hiện. |
| 1970 | Edgar F. (Ted) Codd ở IBM công bố **mô hình quan hệ**; IBM phát triển SEQUEL, tiền thân của SQL. |
| 1979 | Oracle: RDBMS thương mại đầu tiên. |
| 1995 | MySQL ra mắt (tên đặt theo "My", con gái của đồng sáng lập Monty Widenius). |
| 1998 | Carlo Strozzi dùng từ "NoSQL" (lúc đầu cho một RDBMS không dùng SQL; nghĩa "non-relational" phổ biến từ khoảng 2009). |

Slide ghi "Tone tables" ở mốc 3000 TCN, ý đúng là *stone/clay tablets* (bảng đá, bảng đất sét).

## 3. Dữ liệu được lưu như thế nào?

### 3.1. Bảng, hàng, cột

- **Bảng** (table) là tập dữ liệu cùng loại, có cấu trúc, giống một sheet Excel.
- **Cột** (column) là thuộc tính, có tên và kiểu dữ liệu cố định.
- **Hàng** (row/record) là một bản ghi thực tế.
- Một database quan hệ về cơ bản là nhiều bảng liên kết với nhau.

Khác Excel ở chỗ: kiểu dữ liệu của cột được DBMS **ép buộc**, có ràng buộc (NOT NULL, UNIQUE, CHECK, FOREIGN KEY), có index và transaction.

### 3.2. Kiểu dữ liệu hay dùng (MySQL)

| Nhóm | Kiểu | Ghi chú thực tế |
| --- | --- | --- |
| Số nguyên | `TINYINT`, `INT`, `BIGINT` | Id của bảng lớn nên dùng `BIGINT` ngay từ đầu; đổi từ `INT` sang `BIGINT` trên bảng trăm triệu dòng là một migration đau đớn. |
| Số thập phân chính xác | `DECIMAL(p, s)` | **Bắt buộc cho tiền.** `DECIMAL(12,2)`: tổng 12 chữ số, 2 sau dấu phẩy. |
| Số thực | `FLOAT`, `DOUBLE` | Sai số nhị phân (0.1 + 0.2 ≠ 0.3). Không dùng cho tiền. |
| Chuỗi | `CHAR(n)`, `VARCHAR(n)`, `TEXT` | `CHAR` độ dài cố định (mã quốc gia `CHAR(2)`), `VARCHAR` độ dài thay đổi. |
| Ngày giờ | `DATE`, `DATETIME`, `TIMESTAMP` | `TIMESTAMP` của MySQL lưu UTC và quy đổi theo timezone session, nhưng chỉ tới năm 2038. `DATETIME` không có timezone. |
| Logic | `BOOLEAN` | Trong MySQL là bí danh của `TINYINT(1)`. PostgreSQL có kiểu `boolean` thật. |
| Bán cấu trúc | `JSON` | Tiện nhưng khó ràng buộc và khó index hơn cột thường. |

Khác biệt với PostgreSQL đáng nhớ: Postgres có `timestamptz`, `uuid`, `jsonb`, mảng, và `TEXT` không chậm hơn `VARCHAR`.

### 3.3. Khoá chính (primary key)

Vấn đề: bảng có hai dòng `("Trang", 25)` giống hệt nhau. Muốn sửa hay xoá đúng một người thì làm sao chỉ ra là dòng nào?

Giải pháp: thêm một cột (hoặc một tổ hợp cột) có giá trị **duy nhất và không NULL** cho mỗi dòng: **khoá chính**.

```sql
CREATE TABLE person (
  id   BIGINT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  age  INT
);
```

Đi sâu hơn slide:

:::tradeoff[Natural key hay surrogate key làm khoá chính]{level=junior}
**Natural key vs surrogate key.** Natural key là thứ có nghĩa nghiệp vụ (số CCCD, email). Surrogate key là id tự sinh, không mang nghĩa. Thực tế nên dùng surrogate key làm PK và đặt `UNIQUE` cho natural key, vì natural key hay "tưởng là bất biến nhưng không phải" (người dùng đổi email).
:::

:::pitfall[UUID v4 ngẫu nhiên làm khoá chính gây phân mảnh clustered index của InnoDB]{level=mid}
**Trong InnoDB, PK chính là clustered index**: dữ liệu của cả dòng nằm ngay trong lá của cây B+tree sắp theo PK. Vì vậy PK nên ngắn và tăng dần. UUID v4 ngẫu nhiên làm PK khiến insert rơi vào chỗ bất kỳ trong cây, gây page split và phân mảnh. Nếu cần UUID, dùng UUID v7 hoặc ULID (có thứ tự theo thời gian), lưu dạng `BINARY(16)`. Chi tiết ở [phần 3](/posts/database-phan-3).
:::

- Slide dùng `id VARCHAR(50)` làm PK. Chạy được, nhưng PK chuỗi dài làm mọi secondary index phình to, vì mỗi secondary index trong InnoDB đều chứa bản sao của PK.

## 4. Tương tác với dữ liệu: SQL

**SQL** (Structured Query Language) là ngôn ngữ chuẩn để nói chuyện với hầu hết RDBMS. Nó giống người phiên dịch giữa ta và dữ liệu. Hai điểm mạnh: **chuẩn hoá** (ANSI/ISO SQL, học một lần dùng nhiều DBMS) và **dễ đọc**. Quan trọng hơn: SQL là ngôn ngữ **khai báo** (declarative). Ta nói *muốn gì*, còn *lấy như thế nào* (dùng index nào, join theo thứ tự nào) là việc của query optimizer.

### 4.1. Các nhóm lệnh

| Nhóm | Lệnh | Mục đích |
| --- | --- | --- |
| DDL (Data Definition) | `CREATE`, `ALTER`, `DROP`, `TRUNCATE` | Định nghĩa cấu trúc |
| DML (Data Manipulation) | `INSERT`, `UPDATE`, `DELETE` | Thay đổi dữ liệu |
| DQL (Data Query) | `SELECT` | Đọc dữ liệu |
| DCL (Data Control) | `GRANT`, `REVOKE` | Phân quyền |
| TCL (Transaction Control) | `BEGIN`, `COMMIT`, `ROLLBACK`, `SAVEPOINT` | Quản lý transaction |

:::til[DDL trong MySQL tự commit, còn PostgreSQL có transactional DDL]{level=mid}
Trong MySQL, DDL (`CREATE`, `ALTER`, `DROP`...) tự động commit transaction đang mở (implicit commit), nên không thể rollback một `ALTER TABLE`. PostgreSQL thì có transactional DDL: `ALTER TABLE` nằm trong transaction và rollback được, rất tiện khi chạy migration.
:::

### 4.2. Tạo bảng và CRUD

```sql
CREATE TABLE product (
  id         BIGINT AUTO_INCREMENT PRIMARY KEY,
  sku        VARCHAR(32)   NOT NULL UNIQUE,
  name       VARCHAR(200)  NOT NULL,
  price      DECIMAL(12,2) NOT NULL CHECK (price >= 0),
  category   VARCHAR(50),
  created_at DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO product (sku, name, price, category)
VALUES ('KB-01', 'Mechanical keyboard', 1290000, 'accessory'),
       ('MS-02', 'Wireless mouse',       390000, 'accessory');

SELECT id, name, price FROM product WHERE category = 'accessory';

UPDATE product SET price = 1190000 WHERE sku = 'KB-01';

DELETE FROM product WHERE sku = 'MS-02';

ALTER TABLE product ADD COLUMN stock INT NOT NULL DEFAULT 0;
ALTER TABLE product DROP COLUMN category;

DROP TABLE product;   -- xoá cả cấu trúc lẫn dữ liệu
```

Hai bẫy kinh điển:

:::pitfall[`UPDATE`/`DELETE` quên `WHERE` sẽ đụng toàn bảng]{level=junior}
**`UPDATE`/`DELETE` quên `WHERE`** sẽ đụng toàn bảng. MySQL client có `--safe-updates` để chặn. Trong code production, luôn kiểm tra số dòng bị ảnh hưởng.
:::

:::tradeoff[`DELETE` vs `TRUNCATE` vs `DROP`]{level=junior}
**`DELETE` vs `TRUNCATE` vs `DROP`:** `DELETE` xoá từng dòng, có log, rollback được, kích hoạt trigger. `TRUNCATE` xoá nhanh toàn bộ bằng cách tạo lại bảng, reset `AUTO_INCREMENT`, không rollback được trong MySQL. `DROP` xoá luôn bảng. Cần xoá có điều kiện hoặc cần rollback thì dùng `DELETE`; dọn sạch bảng lớn (ví dụ bảng staging) thì `TRUNCATE`; bỏ hẳn bảng thì `DROP`.
:::

:::til[MySQL chỉ thực sự kiểm tra `CHECK` constraint từ bản 8.0.16]{level=mid}
Trong MySQL, `CHECK` constraint (ví dụ `CHECK (price >= 0)`) chỉ thực sự được kiểm tra từ **MySQL 8.0.16**. Bản cũ hơn parse rồi âm thầm bỏ qua, nên dữ liệu sai vẫn lọt vào.
:::

### 4.3. Lọc, sắp xếp, tổng hợp

```sql
SELECT DISTINCT category FROM product;                       -- giá trị không trùng
SELECT COUNT(*), SUM(price), AVG(price), MIN(price), MAX(price) FROM product;
SELECT * FROM product WHERE name LIKE 'Wire%';               -- bắt đầu bằng "Wire"
SELECT * FROM product WHERE category IN ('accessory', 'laptop');
SELECT * FROM product WHERE price BETWEEN 100000 AND 500000;
SELECT * FROM product WHERE category IS NULL;                -- KHÔNG dùng = NULL
SELECT * FROM product WHERE price > 500000 AND NOT (category = 'laptop');
SELECT * FROM product ORDER BY price DESC, id ASC LIMIT 10;
```

Những thứ cần hiểu chứ không chỉ thuộc cú pháp:

- **NULL là "không biết", không phải 0 hay chuỗi rỗng.** `NULL = NULL` cho ra `NULL` (không phải TRUE), nên phải dùng `IS NULL`. SQL dùng logic ba giá trị: TRUE, FALSE, UNKNOWN. `WHERE` chỉ giữ dòng TRUE.

:::pitfall[`NOT IN` trả về rỗng nếu subquery chứa một NULL]{level=junior}
`WHERE id NOT IN (SELECT x FROM t)` trả về **rỗng** nếu subquery có dù chỉ một giá trị NULL, vì `id <> NULL` là UNKNOWN (SQL dùng logic ba giá trị) và `WHERE` chỉ giữ dòng TRUE. Dùng `NOT EXISTS` hoặc `LEFT JOIN ... WHERE right.id IS NULL` an toàn hơn.
:::

- **Hàm tổng hợp bỏ qua NULL:** `COUNT(col)` chỉ đếm dòng có `col` khác NULL, `COUNT(*)` đếm mọi dòng. `AVG(score)` chia cho số dòng có điểm, không phải tổng số dòng.
- **`LIKE '%abc'`** (wildcard ở đầu) không dùng được B+tree index. `LIKE 'abc%'` thì dùng được.

:::pitfall[`LIMIT` không có `ORDER BY` thì thứ tự không xác định]{level=junior}
**`LIMIT` không có `ORDER BY`** cho thứ tự không xác định. Hôm nay đúng, mai đổi execution plan là lệch trang. Luôn `ORDER BY` theo một khoá duy nhất (ví dụ thêm `id` vào cuối) khi phân trang.
:::

## 5. Mô hình hoá: ERD

**ERD** (Entity-Relationship Diagram) là sơ đồ thể hiện các thực thể trong hệ thống và quan hệ giữa chúng. Đây là bước thiết kế *trước khi* viết `CREATE TABLE`. Có ba thành phần:

- **Thực thể** (entity): đối tượng cần lưu: Student, Course, Teacher...
- **Thuộc tính** (attribute): đặc điểm của thực thể: id, tên, ngày sinh...
- **Quan hệ** (relationship): cách các thực thể gắn với nhau: 1-1, 1-n, n-n.

Ví dụ bài toán trên slide: hệ thống khoá học online, nơi học viên đăng ký khoá học. Các thực thể có thể có: **Teacher, Student, Course, Chapter, Lesson, Admin**. Phần thực hành bên dưới mình sẽ vẽ đầy đủ.

### 5.1. Ba loại quan hệ

| Quan hệ | Ví dụ | Cách cài đặt |
| --- | --- | --- |
| **1-1** | Một sinh viên có đúng một thẻ sinh viên | FK ở một bên **kèm `UNIQUE`** |
| **1-n** | Một khoá học có nhiều chương | FK đặt ở bảng phía **nhiều** (`chapter.course_id`) |
| **n-n** | Sinh viên học nhiều môn, môn có nhiều sinh viên | **Bảng trung gian** chứa hai FK |

```mermaid
erDiagram
  STUDENT ||--|| STUDENT_CARD : "has"
  COURSE  ||--o{ CHAPTER      : "contains"
  STUDENT ||--o{ STUDENT_SUBJECT : "enrolls"
  SUBJECT ||--o{ STUDENT_SUBJECT : "is taken in"
```

### 5.2. Relational database, khoá chính và khoá ngoại

- **Relational database:** dữ liệu được tổ chức thành nhiều bảng; mỗi bảng biểu diễn một thực thể; các bảng liên kết với nhau bằng khoá.
- **Khoá chính (PK):** định danh duy nhất mỗi dòng trong bảng.
- **Khoá ngoại (FK):** cột ở bảng này trỏ tới PK (hoặc cột UNIQUE) của bảng khác. Đó là "điểm chung" để nối hai bảng. DBMS sẽ chặn việc tạo FK trỏ tới dòng không tồn tại (**referential integrity**).

```sql
CREATE TABLE student (
  id   BIGINT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL
);

-- 1-1: UNIQUE trên student_id là thứ biến 1-n thành 1-1
CREATE TABLE student_card (
  id         BIGINT AUTO_INCREMENT PRIMARY KEY,
  student_id BIGINT NOT NULL UNIQUE,
  issued_on  DATE   NOT NULL,
  CONSTRAINT fk_card_student FOREIGN KEY (student_id) REFERENCES student(id)
);

-- 1-n: FK ở phía "nhiều"
CREATE TABLE book (
  id          BIGINT AUTO_INCREMENT PRIMARY KEY,
  title       VARCHAR(200) NOT NULL,
  borrower_id BIGINT NULL,
  CONSTRAINT fk_book_student FOREIGN KEY (borrower_id) REFERENCES student(id)
);

-- n-n: bảng trung gian, PK ghép để không đăng ký trùng
CREATE TABLE subject (
  id   BIGINT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL
);
CREATE TABLE student_subject (
  student_id  BIGINT   NOT NULL,
  subject_id  BIGINT   NOT NULL,
  enrolled_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (student_id, subject_id),
  KEY idx_ss_subject (subject_id),
  CONSTRAINT fk_ss_student FOREIGN KEY (student_id) REFERENCES student(id),
  CONSTRAINT fk_ss_subject FOREIGN KEY (subject_id) REFERENCES subject(id)
);
```

**Những chỗ slide chưa chuẩn, cần sửa khi tự làm:**

:::pitfall[Quan hệ 1-1 cần `UNIQUE` trên khoá ngoại, thiếu nó là thành 1-n]{level=junior}
Cài quan hệ 1-1 (sinh viên ↔ thẻ sinh viên) bằng cách chỉ thêm `student_id` làm FK vào bảng thẻ mà **không có `UNIQUE`** thì một sinh viên vẫn có nhiều thẻ, tức là thành 1-n. FK về mặt kỹ thuật đặt bên nào cũng được, nhưng nên đặt ở bảng *phụ thuộc* (thẻ không tồn tại nếu không có sinh viên) và luôn kèm `UNIQUE`.
:::

2. Bảng trung gian trên slide dùng `ID` tự tăng làm PK nhưng **không có `UNIQUE(student_id, subject_id)`**, nên một sinh viên có thể đăng ký cùng một môn hai lần. Dùng PK ghép như trên, hoặc giữ surrogate id nhưng thêm unique constraint.
3. Một số DDL trên slide có lỗi gõ (`create table chaper`, dấu phẩy thừa trước `)`, bảng Course đặt tên cột `SUBJECT_ID`, Chapter đặt `BOOK_ID`). Chạy y nguyên sẽ báo lỗi cú pháp.
4. Thứ tự cột trong PK ghép quan trọng: `(student_id, subject_id)` phục vụ tốt "môn của sinh viên X". Muốn tra ngược "sinh viên của môn Y" nhanh thì cần thêm index `(subject_id)`, như `idx_ss_subject` ở trên. MySQL tự tạo index cho FK nếu chưa có, **PostgreSQL thì không**, phải tự tạo.

### 5.3. `ON DELETE` và `ON UPDATE`

Slide không nhắc, nhưng phỏng vấn hay hỏi: khi xoá dòng cha thì dòng con ra sao?

| Tuỳ chọn | Hành vi |
| --- | --- |
| `RESTRICT` / `NO ACTION` (mặc định) | Chặn xoá cha nếu còn con |
| `CASCADE` | Xoá luôn con |
| `SET NULL` | Đặt FK của con về NULL |

:::tradeoff[`ON DELETE CASCADE` hay `RESTRICT` cho khoá ngoại]{level=mid}
Khi xoá dòng cha: `RESTRICT`/`NO ACTION` (mặc định) chặn xoá nếu còn con, `CASCADE` xoá luôn con, `SET NULL` đặt FK của con về NULL.

`CASCADE` tiện nhưng nguy hiểm: một lệnh `DELETE` có thể âm thầm xoá hàng nghìn dòng ở ba bảng khác. Với dữ liệu nghiệp vụ quan trọng (đơn hàng, thanh toán), mình thường để `RESTRICT` và xử lý xoá có chủ đích trong code, hoặc dùng soft delete ([phần 3](/posts/database-phan-3)).
:::

## 6. JOIN: lấy dữ liệu từ nhiều bảng

Khi thông tin nằm ở nhiều bảng có quan hệ, ta dùng `JOIN`.

```mermaid
flowchart LR
  subgraph INNER["INNER JOIN"]
    i1["Chỉ dòng khớp ở cả hai bảng"]
  end
  subgraph LEFT["LEFT JOIN"]
    l1["Mọi dòng bảng trái + dòng khớp bên phải (không khớp thì NULL)"]
  end
  subgraph RIGHT["RIGHT JOIN"]
    r1["Mọi dòng bảng phải + dòng khớp bên trái (không khớp thì NULL)"]
  end
```

```sql
-- INNER JOIN: sinh viên và sách họ đang mượn (chỉ ai có mượn)
SELECT s.name, b.title
FROM student s
INNER JOIN book b ON b.borrower_id = s.id;

-- LEFT JOIN: mọi sinh viên, ai không mượn thì title = NULL
SELECT s.name, b.title
FROM student s
LEFT JOIN book b ON b.borrower_id = s.id;

-- Mọi cuốn sách, sách chưa ai mượn thì name = NULL.
-- Có thể viết RIGHT JOIN, nhưng đảo bảng rồi dùng LEFT JOIN thì dễ đọc hơn.
SELECT b.title, s.name
FROM book b
LEFT JOIN student s ON s.id = b.borrower_id;
```

Kết quả với dữ liệu mẫu (An mượn 2 cuốn, Binh và Chi không mượn, cuốn SICP chưa ai mượn):

| Câu | Kết quả |
| --- | --- |
| INNER | (An, Clean Code), (An, DDIA) |
| LEFT từ student | (An, Clean Code), (An, DDIA), (Binh, NULL), (Chi, NULL) |
| LEFT từ book | (Clean Code, An), (DDIA, An), (SICP, NULL) |

Một bản slide định nghĩa RIGHT JOIN là "trả về các hàng từ bảng bên trái và các hàng khớp từ bảng phải". Câu đó sai: RIGHT JOIN giữ **mọi dòng bảng phải**. Code ví dụ trên slide thì đúng.

Những điểm hay vấp:

:::pitfall[Điều kiện bảng phải đặt ở `WHERE` biến LEFT JOIN thành INNER JOIN]{level=mid}
**Điều kiện đặt ở `ON` khác đặt ở `WHERE` với LEFT JOIN.** `LEFT JOIN book b ON b.borrower_id = s.id AND b.year > 2020` giữ mọi sinh viên. Còn `... WHERE b.year > 2020` loại sinh viên không mượn (vì `NULL > 2020` là UNKNOWN), LEFT JOIN âm thầm biến thành INNER JOIN.
:::

- **`FULL OUTER JOIN`:** PostgreSQL có, MySQL không có. Trong MySQL, giả lập bằng `LEFT JOIN ... UNION ... RIGHT JOIN`.
- **`CROSS JOIN`** (tích Descartes): N × M dòng. Quên điều kiện join là ra cái này.
- **Self join:** bảng join với chính nó, ví dụ `employee e JOIN employee m ON e.manager_id = m.id`.

:::pitfall[JOIN hai quan hệ 1-n cùng lúc làm nhân kết quả tổng hợp (fan-out)]{level=mid}
**JOIN nhân dòng (fan-out):** join một khách hàng với 5 đơn hàng và 3 địa chỉ sẽ ra 15 dòng. Lúc đó `SUM(order.total)` bị nhân ba. Cách khắc phục: tổng hợp trong subquery trước rồi mới join.
:::

Về cách DBMS thực thi JOIN: MySQL chủ yếu dùng **nested loop join** (có index trên cột join thì mỗi vòng là một lần tra B+tree) và từ 8.0.18 có **hash join** cho join không có index. PostgreSQL có thêm **merge join**. Đây là lý do cột FK gần như luôn cần index.

## 7. GROUP BY và HAVING

**`GROUP BY`** gom các dòng có cùng giá trị ở một hoặc nhiều cột thành một nhóm, rồi tính hàm tổng hợp cho mỗi nhóm: `COUNT`, `SUM`, `AVG`, `MAX`, `MIN`.

**`HAVING`** lọc **nhóm** dựa trên kết quả tổng hợp. `WHERE` lọc **dòng** trước khi gom nhóm.

```sql
-- Đếm số sách theo nơi xuất bản
SELECT publisher_city, COUNT(*) AS book_count
FROM book
GROUP BY publisher_city;

-- Môn học mà mọi bài thi đều trên 7 điểm, kèm số lượt thi
SELECT subject_name, COUNT(*) AS attempts
FROM exam_result
GROUP BY subject_name
HAVING MIN(score) > 7;

-- WHERE và HAVING cùng lúc: chỉ tính đơn đã thanh toán,
-- rồi chỉ giữ khách có tổng chi tiêu trên 10 triệu
SELECT customer_id, SUM(total) AS spent
FROM orders
WHERE status = 'PAID'
GROUP BY customer_id
HAVING SUM(total) > 10000000;
```

Mẹo hay dùng: `HAVING MIN(score) > 7` diễn đạt "**mọi** dòng trong nhóm đều thoả", còn `HAVING MAX(score) > 7` là "**ít nhất một** dòng thoả".

**Quy tắc vàng của GROUP BY:** mỗi cột trong `SELECT` phải nằm trong `GROUP BY`, hoặc nằm trong hàm tổng hợp, hoặc **phụ thuộc hàm** vào cột đã group (ví dụ group theo `teacher.id` là PK thì được phép select `teacher.name`). MySQL 8 bật `ONLY_FULL_GROUP_BY` mặc định để ép quy tắc này. MySQL 5.6 trở về trước thì cho select cột bất kỳ và trả về giá trị "ngẫu nhiên" trong nhóm, một nguồn bug kinh điển. PostgreSQL cũng chấp nhận trường hợp phụ thuộc vào PK.

## 8. Thứ tự thực thi logic của một câu SELECT

Ta *viết* `SELECT ... FROM ... WHERE ...`, nhưng DBMS *xử lý logic* theo thứ tự khác:

```mermaid
flowchart LR
  A["1. FROM + JOIN"] --> B["2. WHERE"] --> C["3. GROUP BY"] --> D["4. HAVING"] --> E["5. SELECT<br/>(tính biểu thức, alias, window function)"] --> F["6. DISTINCT"] --> G["7. ORDER BY"] --> H["8. LIMIT / OFFSET"]
```

Hệ quả thực tế:

- `WHERE` **không** dùng được alias đặt trong `SELECT` và không dùng được hàm tổng hợp, vì lúc đó SELECT chưa chạy và chưa có nhóm. Muốn lọc theo tổng hợp thì dùng `HAVING`.
- `ORDER BY` dùng được alias vì chạy sau `SELECT`.
- `LIMIT` chạy cuối cùng: `LIMIT 10` không làm phần group/sort bớt nặng nếu thiếu index phù hợp.
- Khác biệt dialect: MySQL nới lỏng, cho dùng alias trong `GROUP BY` và `HAVING`. PostgreSQL cho dùng alias trong `GROUP BY`/`ORDER BY` nhưng **không** cho trong `HAVING`/`WHERE`. Viết đúng chuẩn (lặp lại biểu thức trong `HAVING`) để code chạy được trên cả hai.

Đây là thứ tự **logic**. Optimizer được phép đổi thứ tự **vật lý** (đẩy điều kiện xuống sớm, dùng index để khỏi sort) miễn kết quả không đổi.

## Bài tập

Các bài dưới đây diễn giải lại đề bài từ khoá học, lời giải do mình tự viết và đã chạy thử trên MySQL 8.4.

### Bài 1: Bảng điểm sinh viên

**Đề:** tạo bảng sinh viên gồm mã (số nguyên, khoá chính), tên, ngày sinh, điểm toán, điểm tiếng Anh (số thập phân). Sau đó: (a) lấy tên và điểm toán của người có điểm toán trên 8; (b) tính điểm toán trung bình; (c) đổi điểm tiếng Anh của sinh viên mã 1 thành 9.5; (d) xoá sinh viên có điểm toán dưới 5; (e) sắp xếp theo điểm tiếng Anh giảm dần.

```sql
CREATE TABLE students (
  student_id    INT PRIMARY KEY,
  student_name  VARCHAR(100) NOT NULL,
  date_of_birth DATE,
  math_score    DECIMAL(4,2) CHECK (math_score BETWEEN 0 AND 10),
  english_score DECIMAL(4,2) CHECK (english_score BETWEEN 0 AND 10)
);

INSERT INTO students VALUES
  (1, 'An',   '2003-04-12', 8.50, 7.00),
  (2, 'Binh', '2002-11-03', 4.50, 6.50),
  (3, 'Chi',  '2003-01-25', 9.25, 8.75),
  (4, 'Dung', '2004-07-30', NULL, 9.00);

-- (a)
SELECT student_name, math_score FROM students WHERE math_score > 8.0;
-- (b)
SELECT ROUND(AVG(math_score), 2) AS avg_math FROM students;
-- (c)
UPDATE students SET english_score = 9.5 WHERE student_id = 1;
-- (d)
DELETE FROM students WHERE math_score < 5.0;
-- (e)
SELECT * FROM students ORDER BY english_score DESC, student_id;
```

Giải thích:

- `DECIMAL(4,2)` đủ cho thang điểm 0.00–10.00 và không có sai số như `FLOAT`. `CHECK` chặn điểm vô lý.
- (b) cho ra `7.42`, tức là (8.5 + 4.5 + 9.25) / **3**. `AVG` bỏ qua Dung vì Dung có điểm NULL. Nếu nghiệp vụ muốn coi "chưa có điểm" là 0 thì phải viết `AVG(COALESCE(math_score, 0))`. Đây là câu phỏng vấn hay gặp.
- (d) **không** xoá Dung, vì `NULL < 5` là UNKNOWN. Đúng ý nghiệp vụ hay không thì phải hỏi lại người ra yêu cầu.
- (e) thêm `student_id` làm tiêu chí phụ để thứ tự luôn xác định khi hai người bằng điểm.

### Bài 2: ERD hệ thống khoá học online

**Đề:** thiết kế database cho hệ thống khoá học online: học viên đăng ký khoá học, đánh giá và chấm sao; quản lý giáo viên và khoá học. Làm theo bốn bước: xác định thực thể, thêm thuộc tính, xác định quan hệ, tạo bảng.

**Bước 1, thực thể:** Teacher, Learner (học viên), Course, Chapter, Lesson, Admin. Thêm hai thực thể "sinh ra từ quan hệ": Enrollment (học viên đăng ký khoá, kèm rating/review) và LessonProgress (tiến độ từng bài).

**Bước 2 và 3, thuộc tính và quan hệ:**

```mermaid
erDiagram
  TEACHER ||--o{ COURSE : teaches
  COURSE  ||--o{ CHAPTER : has
  CHAPTER ||--o{ LESSON : has
  LEARNER ||--o{ ENROLLMENT : makes
  COURSE  ||--o{ ENROLLMENT : receives
  LEARNER ||--o{ LESSON_PROGRESS : tracks
  LESSON  ||--o{ LESSON_PROGRESS : "is tracked in"
  TEACHER {
    int id PK
    string name
  }
  COURSE {
    int id PK
    string title
    int teacher_id FK
  }
  CHAPTER {
    int id PK
    int course_id FK
    string title
    int position
  }
  LESSON {
    int id PK
    int chapter_id FK
    string title
    int position
  }
  LEARNER {
    int id PK
    string name
    string status
  }
  ENROLLMENT {
    int learner_id PK
    int course_id PK
    int rating
    datetime enrolled_at
  }
  LESSON_PROGRESS {
    int learner_id PK
    int lesson_id PK
    string status
    datetime updated_at
  }
```

Admin là một vai trò quản trị, không có quan hệ dữ liệu với khoá học, nên mình để ngoài sơ đồ. Thực tế thường gộp Admin/Teacher/Learner vào một bảng `user` + bảng `role`.

**Bước 4, tạo bảng:**

```sql
CREATE TABLE teacher (
  id   INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL
);

CREATE TABLE learner (
  id     INT AUTO_INCREMENT PRIMARY KEY,
  name   VARCHAR(100) NOT NULL,
  status VARCHAR(10)  NOT NULL DEFAULT 'ACTIVE'
);

CREATE TABLE course (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  title      VARCHAR(200) NOT NULL,
  teacher_id INT NULL,                         -- khoá học có thể chưa được phân công
  FOREIGN KEY (teacher_id) REFERENCES teacher(id)
);

CREATE TABLE enrollment (
  learner_id  INT      NOT NULL,
  course_id   INT      NOT NULL,
  rating      TINYINT  NULL CHECK (rating BETWEEN 1 AND 5),
  enrolled_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (learner_id, course_id),
  KEY idx_enroll_course (course_id),
  FOREIGN KEY (learner_id) REFERENCES learner(id),
  FOREIGN KEY (course_id)  REFERENCES course(id)
);

CREATE TABLE chapter (
  id        INT AUTO_INCREMENT PRIMARY KEY,
  course_id INT NOT NULL,
  title     VARCHAR(200) NOT NULL,
  position  INT NOT NULL,
  FOREIGN KEY (course_id) REFERENCES course(id)
);

CREATE TABLE lesson (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  chapter_id INT NOT NULL,
  title      VARCHAR(200) NOT NULL,
  position   INT NOT NULL,
  FOREIGN KEY (chapter_id) REFERENCES chapter(id)
);

CREATE TABLE lesson_progress (
  learner_id INT NOT NULL,
  lesson_id  INT NOT NULL,
  status     ENUM('IN_PROGRESS', 'COMPLETED') NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (learner_id, lesson_id),
  KEY idx_progress_lesson (lesson_id),
  FOREIGN KEY (learner_id) REFERENCES learner(id),
  FOREIGN KEY (lesson_id)  REFERENCES lesson(id)
);
```

Quyết định thiết kế đáng nói:

- "Chưa bắt đầu" **không lưu thành dòng**. Không có dòng trong `lesson_progress` nghĩa là chưa học. Nhờ vậy không phải insert hàng nghìn dòng mỗi khi học viên đăng ký một khoá.
- Cột `position` để sắp thứ tự chương/bài. Đừng dựa vào `id` vì giáo viên sẽ muốn đổi thứ tự.
- Slide có hai câu truy vấn mẫu cho bước này. "Danh sách tên học viên đang hoạt động": `SELECT name FROM learner WHERE status = 'ACTIVE';`. "Khoá học của học viên id = 1": `SELECT c.* FROM enrollment e JOIN course c ON c.id = e.course_id WHERE e.learner_id = 1;`.

### Bài 3: Ba câu truy vấn trên mô hình sinh viên, thẻ, môn học

Dùng các bảng `student`, `student_card`, `subject`, `student_subject` ở mục 5.2.

**(a) Thông tin sinh viên và số môn mỗi người đã học.**

```sql
SELECT s.id, s.name, COUNT(ss.subject_id) AS subject_count
FROM student s
LEFT JOIN student_subject ss ON ss.student_id = s.id
GROUP BY s.id, s.name;
```

Phải dùng `LEFT JOIN` và `COUNT(ss.subject_id)` (không phải `COUNT(*)`). Sinh viên chưa học môn nào vẫn xuất hiện với số 0. `COUNT(*)` sẽ đếm cả dòng NULL do LEFT JOIN tạo ra và trả về 1, sai.

**(b) Sinh viên và thông tin thẻ tương ứng.**

```sql
SELECT s.id, s.name, c.id AS card_id, c.issued_on
FROM student s
LEFT JOIN student_card c ON c.student_id = s.id;
```

Nhờ `UNIQUE(student_id)`, mỗi sinh viên ra tối đa một dòng. Dùng `INNER JOIN` nếu chỉ muốn sinh viên đã có thẻ.

**(c) Môn học và số sinh viên đã học môn đó.**

```sql
SELECT sub.id, sub.name, COUNT(ss.student_id) AS student_count
FROM subject sub
LEFT JOIN student_subject ss ON ss.subject_id = sub.id
GROUP BY sub.id, sub.name
ORDER BY student_count DESC;
```

Index `idx_ss_subject (subject_id)` giúp câu này không phải quét toàn bảng trung gian.

### Bài 4: Chín bài luyện GROUP BY/HAVING trên hệ thống khoá học

Dùng schema ở Bài 2. Dữ liệu mẫu: 4 giáo viên (Quang chưa dạy khoá nào), 6 khoá (Kafka chưa có giáo viên), 3 học viên.

**4.1. Số khoá học mỗi giáo viên được phân công.**

```sql
SELECT teacher_id, COUNT(*) AS course_count
FROM course
WHERE teacher_id IS NOT NULL
GROUP BY teacher_id;
```

Thiếu `WHERE teacher_id IS NOT NULL` thì sẽ có một nhóm `NULL` chứa các khoá chưa phân công.

**4.2. Như trên nhưng có id, tên giáo viên; chỉ lấy giáo viên có từ 1 khoá trở lên.**

```sql
SELECT t.id, t.name, COUNT(c.id) AS course_count
FROM teacher t
JOIN course c ON c.teacher_id = t.id
GROUP BY t.id, t.name;
```

`INNER JOIN` đã loại giáo viên không có khoá nào, nên điều kiện "≥ 1" thoả sẵn. Nếu ngưỡng là 2 thì thêm `HAVING COUNT(c.id) >= 2`.

**4.3. Như 4.2 nhưng phân trang, mỗi trang tối đa 2 dòng, lấy trang 2.**

```sql
SELECT t.id, t.name, COUNT(c.id) AS course_count
FROM teacher t
JOIN course c ON c.teacher_id = t.id
GROUP BY t.id, t.name
ORDER BY t.id
LIMIT 2 OFFSET 2;            -- OFFSET = (page - 1) * size
```

Lời giải gốc trên slide thiếu `ORDER BY`. Không có nó, "trang 2" không được đảm bảo ổn định giữa các lần gọi. Với bảng lớn, OFFSET còn chậm dần theo số trang. Cách thay thế (keyset pagination) ở [phần 3](/posts/database-phan-3).

**4.4. Như 4.2 nhưng gồm cả giáo viên chưa dạy khoá nào.**

```sql
SELECT t.id, t.name, COUNT(c.id) AS course_count
FROM teacher t
LEFT JOIN course c ON c.teacher_id = t.id
GROUP BY t.id, t.name;
```

Quang xuất hiện với `course_count = 0`. Đảo bảng gốc thành `teacher` rồi `LEFT JOIN` là mấu chốt.

**4.5. Học viên và mọi khoá học họ đã đăng ký.**

```sql
SELECT l.id, l.name, c.title
FROM learner l
JOIN enrollment e ON e.learner_id = l.id
JOIN course c     ON c.id = e.course_id
ORDER BY l.id, c.id;
```

**4.6. Điểm đánh giá trung bình mỗi khoá, chỉ lấy khoá có trung bình ≥ 4.0.**

```sql
SELECT c.id, c.title,
       ROUND(AVG(e.rating), 2) AS avg_rating,
       COUNT(e.rating)         AS rating_count
FROM course c
JOIN enrollment e ON e.course_id = c.id
GROUP BY c.id, c.title
HAVING AVG(e.rating) >= 4.0;
```

Mình thêm `rating_count`: trung bình 5.0 từ 1 lượt đánh giá không đáng tin bằng 4.6 từ 2.000 lượt. Hệ thống thật thường cần một ngưỡng tối thiểu (`HAVING COUNT(e.rating) >= 10`) hoặc dùng trung bình có trọng số (Bayesian average). Slide gõ thiếu chữ `S` ở `SELECT` trong lời giải.

**4.7. Học viên, khoá đã đăng ký và giáo viên của khoá đó.**

```sql
SELECT l.name AS learner, c.title AS course, t.name AS teacher
FROM learner l
JOIN enrollment e ON e.learner_id = l.id
JOIN course c     ON c.id = e.course_id
LEFT JOIN teacher t ON t.id = c.teacher_id
ORDER BY l.id, c.id;
```

`LEFT JOIN teacher` để khoá chưa có giáo viên không làm mất dòng đăng ký.

**4.8. Học viên, khoá đã đăng ký, các chương/bài của khoá và trạng thái học của từng bài.**

```sql
SELECT l.name  AS learner,
       c.title AS course,
       ch.title AS chapter,
       ls.title AS lesson,
       COALESCE(p.status, 'NOT_STARTED') AS status
FROM enrollment e
JOIN learner l  ON l.id = e.learner_id
JOIN course c   ON c.id = e.course_id
JOIN chapter ch ON ch.course_id = c.id
JOIN lesson ls  ON ls.chapter_id = ch.id
LEFT JOIN lesson_progress p
       ON p.lesson_id = ls.id
      AND p.learner_id = e.learner_id
ORDER BY l.id, c.id, ch.position, ls.position;
```

Lời giải trên slide có hai vấn đề đáng học. (1) Sau `LEFT JOIN` bảng tiến độ lại `INNER JOIN` bảng học viên theo cột của bảng tiến độ, nên mọi bài "chưa học" (cột NULL) bị loại, LEFT JOIN mất tác dụng. (2) Có `GROUP BY` mà không có hàm tổng hợp nào, thực chất chỉ là `DISTINCT` trá hình. Cách đúng: bắt đầu từ `enrollment` (ai học khoá nào) để sinh ra mọi cặp (học viên, bài), rồi LEFT JOIN tiến độ với **cả hai** điều kiện `lesson_id` và `learner_id` trong `ON`.

**4.9. Mỗi bài học: thông tin khoá/chương/bài, số người đã hoàn thành, đang học, chưa bắt đầu.** (Slide không có lời giải.)

```sql
SELECT c.title  AS course,
       ch.title AS chapter,
       ls.title AS lesson,
       COUNT(e.learner_id)                                AS enrolled,
       COUNT(CASE WHEN p.status = 'COMPLETED'   THEN 1 END) AS completed,
       COUNT(CASE WHEN p.status = 'IN_PROGRESS' THEN 1 END) AS in_progress,
       COUNT(e.learner_id) - COUNT(p.learner_id)          AS not_started
FROM course c
JOIN chapter ch ON ch.course_id = c.id
JOIN lesson ls  ON ls.chapter_id = ch.id
LEFT JOIN enrollment e      ON e.course_id = c.id
LEFT JOIN lesson_progress p ON p.lesson_id = ls.id AND p.learner_id = e.learner_id
GROUP BY c.id, c.title, ch.id, ch.title, ch.position, ls.id, ls.title, ls.position
ORDER BY c.id, ch.position, ls.position;
```

Kỹ thuật ở đây là **conditional aggregation**: `COUNT(CASE WHEN ... THEN 1 END)` đếm có điều kiện trong một lần quét, thay vì ba subquery. "Chưa bắt đầu" = số người đăng ký trừ số người có dòng tiến độ. Kết quả mẫu:

| course | chapter | lesson | enrolled | completed | in_progress | not_started |
| --- | --- | --- | --- | --- | --- | --- |
| Java Core | Basics | Variables | 2 | 2 | 0 | 0 |
| Java Core | Basics | Loops | 2 | 0 | 1 | 1 |
| Java Core | OOP | Classes | 2 | 0 | 0 | 2 |
| SQL | Select | WHERE | 2 | 1 | 0 | 1 |

MySQL cho viết gọn `SUM(p.status = 'COMPLETED')`, nhưng hàm này trả `NULL` (không phải 0) khi mọi dòng là NULL, và không chạy trên PostgreSQL (Postgres có cú pháp riêng `COUNT(*) FILTER (WHERE ...)`). Dạng `COUNT(CASE ...)` chạy được ở cả hai.

## Câu hỏi phỏng vấn

### Junior

:::interview[Primary key khác unique key thế nào?]{level=junior}
Cả hai đều đảm bảo không trùng giá trị. PK thì không được NULL và mỗi bảng chỉ có một. Unique key có thể có nhiều cái mỗi bảng và (trong MySQL/Postgres) cho phép nhiều NULL. Trong InnoDB, PK còn là clustered index quyết định cách dữ liệu được sắp xếp trên đĩa.
:::

:::interview[WHERE khác HAVING thế nào?]{level=junior}
`WHERE` lọc từng dòng trước khi gom nhóm và không dùng được hàm tổng hợp. `HAVING` lọc các nhóm sau `GROUP BY` và dùng được `COUNT`, `SUM`... Điều kiện nào lọc được bằng `WHERE` thì nên đặt ở `WHERE`, vì giảm số dòng phải gom.
:::

:::interview[INNER JOIN và LEFT JOIN khác nhau ra sao?]{level=junior}
INNER chỉ giữ dòng khớp ở cả hai bảng. LEFT giữ mọi dòng bảng trái, cột bảng phải là NULL nếu không khớp. Ví dụ "liệt kê mọi khách hàng kèm số đơn, kể cả khách chưa mua" phải dùng LEFT JOIN + `COUNT(o.id)`.
:::

:::interview[DELETE, TRUNCATE, DROP khác nhau thế nào?]{level=junior}
`DELETE` xoá dòng theo điều kiện, ghi log từng dòng, rollback được, chạy trigger. `TRUNCATE` xoá toàn bộ dòng rất nhanh, reset auto-increment, trong MySQL là DDL nên không rollback được. `DROP` xoá cả bảng lẫn cấu trúc.
:::

:::interview[Cài đặt quan hệ nhiều-nhiều như thế nào?]{level=junior}
Tạo bảng trung gian chứa hai FK trỏ về hai bảng, đặt PK ghép (hoặc UNIQUE) trên cặp FK để không trùng, thêm index cho FK thứ hai để tra ngược. Bảng trung gian thường có thêm thuộc tính của chính quan hệ như ngày đăng ký, rating.
:::

### Mid

:::interview[Vì sao `COUNT(*)` và `COUNT(column)` cho kết quả khác nhau sau LEFT JOIN?]{level=mid}
`COUNT(*)` đếm mọi dòng, kể cả dòng mà LEFT JOIN điền NULL. `COUNT(col)` bỏ qua NULL. Đếm "số đơn mỗi khách" bằng `COUNT(*)` sẽ ra 1 cho khách không có đơn nào. Phải đếm một cột của bảng bên phải, thường là PK của nó.
:::

:::interview[Thứ tự thực thi logic của SELECT? Vì sao không dùng alias trong WHERE được?]{level=mid}
FROM/JOIN → WHERE → GROUP BY → HAVING → SELECT → DISTINCT → ORDER BY → LIMIT. Alias được tạo ở bước SELECT, sau WHERE, nên WHERE chưa "thấy" nó. ORDER BY chạy sau nên dùng được. MySQL nới lỏng cho phép alias trong HAVING, còn PostgreSQL thì không.
:::

:::interview[`NOT IN` có bẫy gì?]{level=mid}
Nếu subquery trả về dù chỉ một NULL, `x NOT IN (...)` thành UNKNOWN với mọi x và kết quả rỗng. Dùng `NOT EXISTS` hoặc `LEFT JOIN ... WHERE right.id IS NULL` (anti-join) để an toàn.
:::

:::interview[LEFT JOIN rồi đặt điều kiện bảng phải trong WHERE thì sao?]{level=mid}
Các dòng không khớp có cột bên phải là NULL. Điều kiện như `WHERE r.status = 'X'` cho UNKNOWN nên loại chúng, kết quả giống hệt INNER JOIN. Muốn giữ dòng bảng trái thì đặt điều kiện trong `ON`.
:::

:::interview[Khi nào dùng `ON DELETE CASCADE`?]{level=mid}
Khi bảng con là một phần không tách rời của bảng cha và không có giá trị nghiệp vụ riêng, ví dụ dòng chi tiết của giỏ hàng tạm. Với dữ liệu tài chính, lịch sử, audit thì tránh: một lệnh xoá có thể lan rộng ngoài ý muốn. Nên dùng `RESTRICT` và xoá/lưu trữ có chủ đích.
:::

### Senior

:::interview[Chọn khoá chính: auto-increment, UUID v4 hay UUID v7/ULID?]{level=senior}
Auto-increment: nhỏ, tăng dần, tốt cho clustered index; nhưng lộ số lượng bản ghi, khó sinh id phía client, khó gộp dữ liệu nhiều shard. UUID v4: sinh ở đâu cũng được, nhưng ngẫu nhiên nên insert rải khắp B+tree, gây page split, buffer pool kém hiệu quả, và 16 byte bị lặp trong mọi secondary index. UUID v7/ULID có tiền tố thời gian, giữ được tính "gần tăng dần" mà vẫn phân tán được. Lưu dạng `BINARY(16)` (MySQL) hoặc `uuid` (Postgres), không lưu `VARCHAR(36)`.
:::

:::interview[JOIN gây fan-out làm SUM sai, xử lý thế nào?]{level=senior}
Khi join một bảng cha với hai bảng con 1-n cùng lúc, số dòng là tích hai bên nên tổng bị nhân. Cách sửa: tổng hợp từng bảng con trong subquery/CTE theo khoá cha trước, rồi join các kết quả đã gom (mỗi cái 1 dòng/cha). Hoặc dùng subquery tương quan trong SELECT. Kiểm tra bằng cách so `COUNT(*)` trước và sau join.
:::

:::interview[Database thực thi JOIN thế nào và tại sao cột FK cần index?]{level=senior}
Nested loop join: với mỗi dòng bảng ngoài, tra bảng trong. Có index thì mỗi lần tra là O(log n), không có thì là quét toàn bảng, thành O(n × m). MySQL 8.0.18+ có hash join cho trường hợp không có index; PostgreSQL có thêm merge join. Index cột FK còn giúp xoá/sửa dòng cha nhanh, vì DB phải kiểm tra bảng con. Postgres không tự tạo index cho FK nên đây là lỗi hiệu năng hay gặp.
:::

:::interview[Lưu tiền bằng kiểu gì? Thời gian bằng kiểu gì?]{level=senior}
Tiền: `DECIMAL` (hoặc số nguyên theo đơn vị nhỏ nhất như cent/đồng), không dùng FLOAT/DOUBLE vì sai số nhị phân. Thời gian: lưu theo UTC. Trong MySQL, `DATETIME` không có timezone (ứng dụng tự đảm bảo UTC), `TIMESTAMP` có quy đổi nhưng giới hạn năm 2038. Trong Postgres nên dùng `timestamptz`. Phía Java map sang `Instant`/`OffsetDateTime`, đừng dùng `LocalDateTime` cho thời điểm tuyệt đối.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| redundancy | /rɪˈdʌndənsi/ | sự dư thừa | "Storing the address in three files creates redundancy and, sooner or later, inconsistency." |
| consistency | /kənˈsɪstənsi/ | tính nhất quán | "Foreign keys help us keep the data consistent across tables." |
| entity | /ˈentɪti/ | thực thể | "I started by listing the core entities: user, course, and enrollment." |
| attribute | /ˈætrɪbjuːt/ | thuộc tính | "Each attribute becomes a column with a concrete data type." |
| relationship | /rɪˈleɪʃnʃɪp/ | quan hệ | "It's a many-to-many relationship, so I added a junction table." |
| primary key | /ˈpraɪmeri kiː/ | khoá chính | "I prefer a surrogate primary key and a unique constraint on the natural key." |
| foreign key | /ˈfɒrən kiː/ | khoá ngoại | "The foreign key lives on the 'many' side of a one-to-many relationship." |
| junction table | /ˈdʒʌŋkʃn ˈteɪbl/ | bảng trung gian | "The junction table has a composite primary key on both foreign keys." |
| constraint | /kənˈstreɪnt/ | ràng buộc | "A CHECK constraint rejects negative prices at the database level." |
| referential integrity | /ˌrefəˈrenʃl ɪnˈteɡrəti/ | toàn vẹn tham chiếu | "Referential integrity guarantees that every order points to a real customer." |
| aggregate function | /ˈæɡrɪɡət ˈfʌŋkʃn/ | hàm tổng hợp | "Aggregate functions like COUNT and AVG ignore NULL values." |
| clause | /klɔːz/ | mệnh đề | "The HAVING clause filters groups, while WHERE filters rows." |
| declarative | /dɪˈklærətɪv/ | khai báo (nói "muốn gì") | "SQL is declarative: you describe the result and the optimizer picks the plan." |
| cardinality | /ˌkɑːdɪˈnæləti/ | lực lượng quan hệ / số giá trị khác nhau | "The cardinality between student and card is one-to-one." |
| fan-out | /ˈfæn aʊt/ | nhân dòng khi join | "Joining two child tables caused a fan-out, so the totals were doubled." |
| deterministic | /dɪˌtɜːmɪˈnɪstɪk/ | xác định, lặp lại được | "Without ORDER BY, pagination isn't deterministic." |
| nullable | /ˈnʌləbl/ | cho phép NULL | "The teacher_id column is nullable because a course may not be assigned yet." |

---

*Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
