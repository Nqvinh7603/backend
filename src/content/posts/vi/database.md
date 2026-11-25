---
title: "Database: bảng, kiểu dữ liệu, khoá chính và SQL cơ bản"
description: "Vì sao cần database thay vì file, DBMS là gì, bảng, kiểu dữ liệu, khoá chính, các nhóm lệnh SQL, NULL, và cách thay đổi schema an toàn khi bảng đã lớn."
date: 2026-11-17
area: database
level: junior
kind: concept
series: backend-fundamentals
tags: [primary-key, data-types, null-handling, ddl, schema-migration, utf8mb4]
---

> Cụm bài **Database**: **1. Bảng và SQL cơ bản** · [2. ERD, JOIN, GROUP BY](/posts/database-erd-join-group-by) · [3. Chuẩn hoá](/posts/database-phan-2) · [4. Bài tập thư viện](/posts/database-bai-tap-thu-vien) · [5. Index và hiệu năng truy vấn](/posts/database-phan-3) · [6. Transaction và locking](/posts/transaction-isolation-locking)

Bài mở đầu cụm Database: một bảng đơn lẻ, từ kiểu dữ liệu, khoá chính tới SQL cơ bản và bẫy NULL, cuối cùng là đổi schema khi bảng đã trăm triệu dòng. Ví dụ dùng **MySQL 8** (InnoDB), có ghi chú chỗ PostgreSQL khác; bài sau ([ERD, JOIN, GROUP BY](/posts/database-erd-join-group-by)) nối nhiều bảng.

:::summary
- File không có transaction, ràng buộc hay kiểm soát đồng thời; DBMS lo những việc đó.
- Tiền dùng `DECIMAL`, id bảng lớn dùng `BIGINT` ngay từ đầu, chuỗi dùng `utf8mb4`.
- InnoDB: khoá chính là clustered index, nên ngắn và tăng dần (tránh UUID v4).
- NULL là "không biết": `= NULL` không bao giờ đúng, `NOT IN` gặp NULL ra rỗng.
- `AVG`/`COUNT(col)` bỏ qua NULL; `LIMIT` không `ORDER BY` thì lệch trang.
- `ALTER TABLE` chạy INSTANT, INPLACE hoặc COPY; luôn ghi rõ `ALGORITHM`.
- `ALTER` "online" vẫn treo bảng nếu transaction dài giữ metadata lock.

**Hình dung:** database như kho có thủ kho: mọi người nhập xuất qua một sổ, có quy tắc, có khoá cửa, thay vì ai cũng tự ghi vào tờ giấy của mình.
:::

**Sơ đồ tóm tắt:**

```mermaid
flowchart TD
  F[File] -->|"thiếu transaction, ràng buộc, đồng thời"| DB[DBMS]
  DB --> TY[Chọn kiểu]
  TY --> T1["Tiền: DECIMAL"]
  TY --> T2["Id: BIGINT"]
  TY --> T3["Chuỗi: utf8mb4"]
  DB --> PK["PK clustered: ngắn, tăng dần"]
  DB --> N["NULL = không biết"]
  DB --> AL["ALTER: INSTANT / INPLACE / COPY"]
  AL -.->|bẫy| ML["Transaction dài giữ metadata lock"]
```

::::sheet
### Vì sao không lưu bằng file
File nhanh lúc đầu nhưng sinh dư thừa, không nhất quán, hỏng khi ghi đồng thời. Quan trọng nhất: file **không có transaction**; DBMS (như MySQL) lo việc đó.

- Dư thừa: địa chỉ khách chép vào nhiều file
- Không nhất quán: sửa file này, quên file kia
- Ghi đồng thời: dòng người này đè người kia
- Chết giữa lúc ghi: nửa dữ liệu mới, nửa cũ

### Chọn kiểu dữ liệu
Chọn sai kiểu lúc đầu thì về sau sửa rất đắt. Ba quy tắc: tiền **`DECIMAL`**, id bảng lớn **`BIGINT`**, chuỗi **`utf8mb4`**.

| Dữ liệu | Kiểu | Vì sao |
| --- | --- | --- |
| Tiền | `DECIMAL(12,2)` | `FLOAT`: 0.1 + 0.2 ≠ 0.3 |
| Id | `BIGINT` | `INT` hết ở 2,1 tỉ |
| Chuỗi | `VARCHAR` + `utf8mb4` | `utf8` của MySQL không lưu emoji |
| Thời điểm | Lưu theo UTC | `TIMESTAMP` chỉ tới năm 2038 |

### Khoá chính trong InnoDB
Khoá chính chỉ ra đúng một dòng. Trong InnoDB nó là **clustered index**: cả dòng nằm trong cây B+tree sắp theo PK, nên PK phải **ngắn và tăng dần**.

```sql
CREATE TABLE person (
  id   BIGINT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  cccd VARCHAR(12) UNIQUE   -- natural key
);
-- UUID v4 ngẫu nhiên: page split, phân mảnh
-- Cần UUID: v7 hoặc ULID, BINARY(16)
```

### NULL là "không biết"
SQL dùng logic **ba giá trị** (TRUE, FALSE, UNKNOWN), và `WHERE` chỉ giữ dòng TRUE. NULL không phải 0 hay chuỗi rỗng.

| Biểu thức | Kết quả |
| --- | --- |
| `col = NULL` | Không bao giờ đúng, dùng `IS NULL` |
| `NOT IN` gặp một NULL | Rỗng, dùng `NOT EXISTS` |
| `COUNT(col)`, `AVG(col)` | Bỏ qua dòng NULL |

### ALTER trên bảng lớn
`ALTER` vài mili giây trên bảng nhỏ có thể chặn ghi hàng giờ trên bảng 100 triệu dòng. Ghi rõ **`ALGORITHM`** để MySQL báo lỗi thay vì lặng lẽ rơi về COPY.

```mermaid
flowchart TD
  A["ALTER TABLE"] --> B{"Thao tác gì?"}
  B -->|"thêm cột, đổi DEFAULT"| C["INSTANT: chỉ sửa metadata"]
  B -->|"thêm index"| D["INPLACE: thường vẫn cho ghi"]
  B -->|"đổi kiểu, đổi charset"| E["COPY: chép bảng, chặn ghi"]
```

### Ghi nhớ
- MySQL là DBMS, `shop_db` là database chạy trên nó.
- DDL MySQL tự commit; PostgreSQL rollback được DDL.
- Đổi tên cột khi rolling deploy: expand/contract nhiều bước.
- Migration quản lý bằng Flyway hoặc Liquibase.
### Điểm phỏng vấn
- Vì sao không dùng UUID v4 làm PK? → Insert ngẫu nhiên gây page split, index phình.
- `NOT IN` với NULL ra gì? → Rỗng, vì `id <> NULL` là UNKNOWN.
- `DELETE`, `TRUNCATE`, `DROP` khác gì? → Xoá dòng, xoá sạch nhanh, xoá cả bảng.
### Lỗi thường gặp
- `ALTER` "online" vẫn treo bảng vì transaction dài giữ metadata lock.
- `UPDATE`/`DELETE` quên `WHERE`, đụng toàn bảng.
- `LIMIT` không `ORDER BY`: thứ tự không xác định, lệch trang.
::::

## 1. Vì sao lưu bằng file là không đủ

**Ý chính:** quan trọng nhất là file không có transaction: chết giữa lúc ghi hai file thì còn nửa mới, nửa cũ.

| Vấn đề | Ví dụ |
| --- | --- |
| **Dư thừa** (data redundancy) | Địa chỉ khách chép vào nhiều file |
| **Không nhất quán** (data inconsistency) | Sửa file này, quên file kia |
| **Truy xuất khó** (difficult data access) | Mỗi câu hỏi phải tự viết code lọc |
| **Bảo mật kém** (security) | Quyền chỉ ở mức file |
| **Đồng thời khó** (concurrent access) | Hai tiến trình ghi đè nhau |

Database đảm bảo ACID ([bài transaction](/posts/transaction-isolation-locking)) để chuyện đó không xảy ra.

::::deep[Ví dụ cụ thể cho từng vấn đề của file]
- Dư thừa: địa chỉ khách chép vào file đơn hàng, hoá đơn, giao hàng; sửa một nơi thì hai nơi hai kết quả.
- Truy xuất: "Mọi đơn > 1 triệu trong tháng 3" phải tự viết code đọc và lọc.
- Bảo mật: không thể "cho xem tên nhưng ẩn lương".
- Đồng thời: hai tiến trình cùng ghi, dòng người này đè dòng người kia.
::::

## 2. Data, Database, DBMS

**Ý chính:** *MySQL là một DBMS, còn `shop_db` là một database chạy trên nó*; phỏng vấn nên phân biệt.

Data là thông tin thô; database là data tổ chức theo một mô hình; DBMS là phần mềm quản lý nó.

::::deep[DBMS làm những gì]
- Mô hình: bảng, document JSON, key-value, graph... MySQL dùng bảng, MongoDB dùng document JSON/BSON.
- DBMS (Database Management System) định nghĩa mô hình, cho ngôn ngữ truy vấn (SQL với RDBMS), lo phân quyền, đồng thời (concurrency), backup/recovery, ghi log để chịu được crash.
- Ví dụ: MySQL, PostgreSQL, SQL Server, Oracle (quan hệ); MongoDB (document); Redis (key-value).
- Người ta hay nói "database" khi ý là DBMS.
::::

### Lịch sử ngắn

Mốc cần nhớ: 1970, Ted Codd ở IBM công bố mô hình quan hệ, nền móng của SQL.

::::deep[Mốc lịch sử từ bảng đất sét tới NoSQL]
| Năm | Sự kiện |
| --- | --- |
| ~3000 TCN | Người xưa ghi chép (ví dụ đơn thuốc) lên bảng đất sét/đá: "database" đầu tiên theo nghĩa rộng. |
| 1938 | Máy tính lập trình được đầu tiên ra đời. |
| 1961–1964 | Khái niệm *file system* xuất hiện. |
| 1970 | Edgar F. (Ted) Codd ở IBM công bố **mô hình quan hệ**; IBM phát triển SEQUEL, tiền thân của SQL. |
| 1979 | Oracle: RDBMS thương mại đầu tiên. |
| 1995 | MySQL ra mắt (tên đặt theo "My", con gái của đồng sáng lập Monty Widenius). |
| 1998 | Carlo Strozzi dùng từ "NoSQL" (lúc đầu cho một RDBMS không dùng SQL; nghĩa "non-relational" phổ biến từ khoảng 2009). |
::::

## 3. Cách dữ liệu được lưu

**Ý chính:** mỗi cột một kiểu cố định, mỗi dòng có khoá chính; chọn sai kiểu hay sai khoá lúc đầu thì về sau sửa rất đắt.

### 3.1. Bảng, hàng, cột

Bảng giống sheet Excel, nhưng DBMS ép kiểu cột, có ràng buộc (NOT NULL, UNIQUE, CHECK, FOREIGN KEY), index và transaction.

::::deep[Thuật ngữ bảng, cột, hàng]
- **Bảng** (table): tập dữ liệu cùng loại. **Cột** (column): thuộc tính có tên và kiểu. **Hàng** (row/record): một bản ghi.
- Ràng buộc (constraint) là quy tắc DBMS tự kiểm. Database quan hệ về cơ bản là nhiều bảng liên kết với nhau.
::::

### 3.2. Kiểu dữ liệu hay dùng (MySQL)

| Nhóm | Kiểu | Ghi chú |
| --- | --- | --- |
| Số nguyên | `TINYINT`, `INT`, `BIGINT` | Id bảng lớn: `BIGINT` từ đầu |
| Thập phân chính xác | `DECIMAL(p, s)` | **Bắt buộc cho tiền**; `DECIMAL(12,2)`: 12 chữ số, 2 sau dấu phẩy |
| Số thực | `FLOAT`, `DOUBLE` | 0.1 + 0.2 ≠ 0.3, không dùng cho tiền |
| Chuỗi | `CHAR(n)`, `VARCHAR(n)`, `TEXT` | `CHAR` cố định (`CHAR(2)` mã quốc gia) |
| Ngày giờ | `DATE`, `DATETIME`, `TIMESTAMP` | `TIMESTAMP` lưu UTC, tới năm 2038; `DATETIME` không timezone |
| Logic | `BOOLEAN` | MySQL: bí danh `TINYINT(1)` |
| Bán cấu trúc | `JSON` | Khó ràng buộc, khó index hơn cột thường |

JPA ([ORM và JPA](/posts/orm-va-jpa)): `BigDecimal` mặc định `DECIMAL(38,2)`, luôn khai báo `precision`/`scale`; `String` mặc định `VARCHAR(255)`; enum lưu dạng chuỗi ([Enum trong database và API](/posts/enum-trong-database-va-api)).

:::pitfall[Hai bẫy chuỗi của MySQL]{level=mid}
`utf8` chỉ 3 byte mỗi ký tự, emoji lỗi: luôn dùng `utf8mb4`. Collation `utf8mb4_0900_ai_ci` coi `e`, `E`, `ê` là bằng nhau: cột token, mã băm đặt `utf8mb4_bin`.
:::

::::deep[Kiểu dữ liệu: chi tiết MySQL, PostgreSQL và bẫy chuỗi]
- Đổi `INT` sang `BIGINT` trên bảng trăm triệu dòng là migration đau đớn. `FLOAT`/`DOUBLE` có sai số nhị phân. `VARCHAR` độ dài thay đổi. `TIMESTAMP` quy đổi theo timezone session. PostgreSQL có `boolean` thật.
- PostgreSQL khác đáng nhớ: có `timestamptz`, `uuid`, `jsonb`, mảng, và `TEXT` không chậm hơn `VARCHAR`.
- `utf8` là bí danh `utf8mb3`, không lưu được emoji hay một số chữ Hán hiếm (cần 4 byte). Strict mode báo lỗi `Incorrect string value`; không strict thì chuỗi bị cắt. Dùng `utf8mb4` (mặc định từ MySQL 8.0) cho database, bảng, cột và kết nối JDBC; đổi charset bảng lớn về sau là chép lại toàn bộ bảng.
- Collation là quy tắc so sánh và sắp xếp chuỗi; `ai_ci` nghĩa là không phân biệt dấu, không phân biệt hoa thường. `WHERE name = 'le'` khớp cả `'Lê'`; `UNIQUE(email)` chặn `An@x.com` khi đã có `an@x.com`: với email thường là điều mong muốn. Mã giảm giá cũng cần so sánh chính xác; ngoài `utf8mb4_bin` còn có `utf8mb4_0900_as_cs`. PostgreSQL ngược lại: mặc định phân biệt hoa thường; muốn không phân biệt thì dùng `citext` hoặc unique index trên `lower(email)`.
::::

::::deep[Bảng ánh xạ kiểu Java sang SQL của Hibernate 6 và bảng "Data Types" hay gặp]
Ánh xạ mặc định của Hibernate 6, kèm kiểu MySQL thực tế khi để Hibernate sinh bảng:

| Kiểu Java | Kiểu SQL chuẩn | MySQL | Ghi chú |
| --- | --- | --- | --- |
| `int` / `Integer` | `INTEGER` | `INT` | |
| `long` / `Long` | `BIGINT` | `BIGINT` | Kiểu hợp lý cho id |
| `short` / `Short`, `byte` / `Byte` | `SMALLINT`, `TINYINT` | `SMALLINT`, `TINYINT` | |
| `float` / `Float`, `double` / `Double` | `FLOAT`, `DOUBLE PRECISION` | `FLOAT`, `DOUBLE` | Không dùng cho tiền |
| `BigDecimal` | `NUMERIC` / `DECIMAL` | `DECIMAL(38,2)` | Nên khai báo `@Column(precision = 12, scale = 2)` |
| `String` | `VARCHAR` | `VARCHAR(255)` | Đổi độ dài bằng `@Column(length = ...)` |
| `char` / `Character` | `CHAR(1)` | `CHAR(1)` | |
| `boolean` / `Boolean` | `BOOLEAN` | `BIT(1)` | Migration viết tay dùng `BOOLEAN` (= `TINYINT(1)`) cũng đọc được; PostgreSQL có `boolean` thật |
| `LocalDate`, `LocalTime` | `DATE`, `TIME` | `DATE`, `TIME` | |
| `LocalDateTime` | `TIMESTAMP` | `DATETIME(6)` | Không có timezone |
| `Instant`, `OffsetDateTime` | `TIMESTAMP WITH TIME ZONE` | `DATETIME(6)` hoặc `TIMESTAMP(6)` | MySQL không lưu được offset, quy ước lưu UTC; PostgreSQL dùng `timestamptz` |
| `UUID` | (không có trong chuẩn) | `BINARY(16)` | PostgreSQL có kiểu `uuid` |
| `enum` | | `TINYINT` (ORDINAL) hoặc `VARCHAR`/`ENUM` (STRING) | Luôn dùng `@Enumerated(EnumType.STRING)` |
| `byte[]` | `VARBINARY` / `BLOB` | `VARBINARY(255)` | File lớn để ở object storage, DB chỉ lưu đường dẫn |

:::pitfall[Bảng "Data Types" hay gặp là kiểu của Hibernate, không phải kiểu cột MySQL]{level=junior}
Hay gặp một bảng gồm `integer`, `long`, `big_decimal`, `yes_no`, `true_false` kèm kiểu Java và kiểu SQL ANSI. Đó là **kiểu ánh xạ của Hibernate 5**, không phải kiểu cột MySQL: MySQL không có cột `yes_no` hay `long`.

`yes_no`, `true_false` là cách Hibernate 5 lưu `boolean` thành `CHAR(1)` `'Y'/'N'` hoặc `'T'/'F'`. Hibernate 6 bỏ các tên này, thay bằng converter: `@Convert(converter = YesNoConverter.class)`, `TrueFalseConverter`, `NumericBooleanConverter` (gói `org.hibernate.type`). Thiết kế bảng thì nghĩ theo kiểu cột của DBMS; ánh xạ sang Java là việc của ORM.
:::
::::

### 3.3. Khoá chính (primary key)

Khoá chính duy nhất, không NULL, chỉ ra đúng một dòng: hai dòng `("Trang", 25)` giống hệt nhau vẫn phân biệt được.

```sql
CREATE TABLE person (
  id   BIGINT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  age  INT
);
```

| Lựa chọn | Nên làm |
| --- | --- |
| Natural hay surrogate key | Surrogate (id tự sinh) làm PK, `UNIQUE` cho natural key (CCCD, email) |
| UUID | UUID v7 hoặc ULID (có thứ tự theo thời gian), lưu `BINARY(16)`; tránh UUID v4 |
| PK chuỗi `id VARCHAR(50)` | Tránh: mọi secondary index InnoDB chứa bản sao PK nên phình to |

::::deep[Vì sao UUID v4 và natural key là PK tồi]
- Natural key có nghĩa nghiệp vụ nhưng hay "tưởng bất biến nhưng không phải" (người dùng đổi email). Surrogate key không mang nghĩa.
- **Trong InnoDB, PK chính là clustered index**: cả dòng nằm trong lá của cây B+tree sắp theo PK. UUID v4 ngẫu nhiên khiến insert rơi vào chỗ bất kỳ trong cây, gây page split và phân mảnh. Chi tiết ở [bài index](/posts/database-phan-3).
::::

## 4. Tương tác với dữ liệu: SQL

**Ý chính:** SQL là ngôn ngữ **khai báo**: nói *muốn gì*, query optimizer quyết định *lấy thế nào* (index nào, thứ tự join).

### 4.1. Các nhóm lệnh

| Nhóm | Lệnh | Mục đích |
| --- | --- | --- |
| DDL (Data Definition) | `CREATE`, `ALTER`, `DROP`, `TRUNCATE`, `RENAME` | Định nghĩa cấu trúc |
| DML (Data Manipulation) | `INSERT`, `UPDATE`, `DELETE` | Thay đổi dữ liệu |
| DQL (Data Query) | `SELECT` | Đọc dữ liệu |
| DCL (Data Control) | `GRANT`, `REVOKE` | Phân quyền |
| TCL (Transaction Control) | `BEGIN`, `COMMIT`, `ROLLBACK`, `SAVEPOINT` | Quản lý transaction |

**`RENAME`** chỉ sửa metadata nên nhanh, nhưng làm hỏng ngay code dùng tên cũ: đi theo expand/contract (mục 5.2).

DDL trong MySQL tự commit (không rollback được `ALTER TABLE`); PostgreSQL có transactional DDL.

::::deep[Nhóm lệnh: chuẩn SQL, DQL và cú pháp RENAME]
- SQL còn mạnh ở **chuẩn hoá** (ANSI/ISO SQL, học một lần dùng nhiều DBMS) và **dễ đọc**.
- Nhiều tài liệu xếp `SELECT` vào **DML**, số khác tách thành **DQL**; quan trọng là `SELECT` chỉ đọc.
- MySQL implicit commit transaction đang mở khi chạy DDL (`CREATE`, `ALTER`, `DROP`...). Transactional DDL của PostgreSQL rất tiện khi chạy migration.

```sql
RENAME TABLE student TO students;                      -- MySQL
ALTER TABLE students RENAME TO learners;               -- cú pháp chung MySQL/PostgreSQL
ALTER TABLE learners RENAME COLUMN full_name TO name;  -- MySQL 8+, PostgreSQL
```
::::

### 4.2. Tạo bảng và CRUD

CRUD là `INSERT`, `SELECT`, `UPDATE`, `DELETE`; ràng buộc để DB tự chặn dữ liệu sai.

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

| Lệnh | Làm gì | Rollback được? |
| --- | --- | --- |
| `DELETE` | Xoá từng dòng, có log, chạy trigger | Có |
| `TRUNCATE` | Tạo lại bảng, reset `AUTO_INCREMENT` | Không (MySQL) |
| `DROP` | Xoá luôn bảng | Không |

:::pitfall[`UPDATE`/`DELETE` quên `WHERE` sẽ đụng toàn bảng]{level=junior}
MySQL client có `--safe-updates` để chặn; trong code luôn kiểm tra số dòng bị ảnh hưởng.
:::

::::deep[CHECK constraint và khi nào dùng DELETE, TRUNCATE, DROP]
- Ràng buộc hay dùng: `NOT NULL`, `UNIQUE`, `CHECK`.
- `DELETE` khi xoá có điều kiện hoặc cần rollback. `TRUNCATE` để dọn sạch bảng lớn (ví dụ bảng staging). `DROP` khi bỏ hẳn bảng.
- `CHECK (price >= 0)` chỉ thực sự được kiểm tra từ **MySQL 8.0.16**. Bản cũ hơn parse rồi âm thầm bỏ qua, nên dữ liệu sai vẫn lọt vào.
::::

### 4.3. Lọc, sắp xếp, tổng hợp

Cái cần hiểu là NULL: logic ba giá trị, `WHERE` chỉ giữ dòng TRUE.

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

| Bẫy | Vì sao | Cách đúng |
| --- | --- | --- |
| `NULL = NULL` | Ra UNKNOWN | `IS NULL` |
| `WHERE id NOT IN (SELECT x FROM t)` có một NULL | `id <> NULL` là UNKNOWN: rỗng | `NOT EXISTS`, `LEFT JOIN ... WHERE right.id IS NULL` |
| `COUNT(col)`, `AVG(score)` | Bỏ dòng NULL; `COUNT(*)` đếm mọi dòng | Chọn đúng hàm |
| `LIKE '%abc'` | Wildcard ở đầu không dùng được B+tree index | `LIKE 'abc%'` |
| `LIMIT` không `ORDER BY` | Đổi execution plan là lệch trang | `ORDER BY` khoá duy nhất (thêm `id`) |

## 5. Thay đổi schema khi bảng đã có dữ liệu

**Ý chính:** trước khi chạy `ALTER` trên production, biết nó là INSTANT, INPLACE hay COPY; thay đổi không tương thích ngược thì làm expand/contract.

### 5.1. MySQL thực hiện ALTER theo ba cách

| Thuật toán | Làm gì | Ví dụ | Cho ghi? |
| --- | --- | --- | --- |
| `INSTANT` | Chỉ sửa metadata | Thêm cột, đổi `DEFAULT`, đổi tên cột | Có |
| `INPLACE` | Xây lại trong bảng | Thêm secondary index | Thường có |
| `COPY` | Chép sang bảng mới rồi đổi tên | Đổi kiểu (`INT` → `BIGINT`), đổi charset | **Không** |

```sql
-- Báo lỗi nếu không làm được INSTANT, thay vì lặng lẽ rơi về COPY
ALTER TABLE orders ADD COLUMN note VARCHAR(255) NULL, ALGORITHM=INSTANT;

-- Thêm index mà vẫn cho phép INSERT/UPDATE trong lúc xây
ALTER TABLE orders ADD INDEX idx_orders_created (created_at), ALGORITHM=INPLACE, LOCK=NONE;

-- Đổi kiểu khoá chính: chỉ chạy được bằng COPY, chặn ghi suốt thời gian chép.
-- Các cột FK trỏ vào orders.id cũng phải đổi theo.
ALTER TABLE orders MODIFY id BIGINT NOT NULL AUTO_INCREMENT;
```

:::pitfall[ALTER TABLE "online" vẫn có thể làm treo cả bảng vì metadata lock]{level=senior}
Kể cả `ALGORITHM=INSTANT` cũng cần **metadata lock (MDL) độc quyền**; transaction dài giữ MDL thì `ALTER` chờ, và **mọi câu mới** xếp hàng sau nó. Kiểm tra `information_schema.innodb_trx`, đặt `SET SESSION lock_wait_timeout = 5;`.
:::

::::deep[INSTANT theo phiên bản, metadata lock và PostgreSQL]
- `INSTANT` thêm cột cuối bảng từ 8.0.12, mọi vị trí từ 8.0.29. `INPLACE` cũng dùng để bỏ cột trên bản chưa hỗ trợ INSTANT.
- `INT` có dấu hết ở khoảng 2,1 tỉ; lúc gần hết, đổi kiểu là `COPY` trên đúng bảng lớn nhất hệ thống. Vì vậy bảng 3.2 khuyên `BIGINT` từ đầu.
- Trong lúc `ALTER` chờ MDL, mọi câu SELECT/UPDATE mới trên bảng xếp hàng sau nó, ứng dụng trông như sập. `lock_wait_timeout` ngắn để `ALTER` bỏ cuộc sớm rồi thử lại.
- MDL mà transaction dài giữ là dạng shared; không có `lock_wait_timeout` ngắn, `ALTER` giữ hàng đợi cả phút.
- Transaction dài thường sinh ra ngoài ý muốn (method `@Transactional` gọi HTTP ở giữa, session bị bỏ quên không commit). Cách tìm bằng `innodb_trx`, `pg_stat_activity` và cách sửa: [Transaction gây hại](/posts/transaction-gay-hai-va-cach-tim).
- PostgreSQL cùng tinh thần: từ PG 11, thêm cột có `DEFAULT` hằng số chỉ sửa metadata; tạo index không chặn ghi dùng `CREATE INDEX CONCURRENTLY`; đổi `int` sang `bigint` vẫn viết lại cả bảng.
- Tránh đổi schema (cột JSON, cột dự phòng), DDL online với pt-online-schema-change/gh-ost: [Cột JSON, DDL online, kiểu dữ liệu và view](/posts/json-ddl-online-kieu-du-lieu-va-view).
::::

### 5.2. Expand/contract: đổi schema mà không cần dừng hệ thống

Rolling deploy chạy code cũ và mới song song, nên migration phải hợp cả hai. Đổi `fullname` thành `display_name` bằng `RENAME COLUMN` làm code cũ lỗi ngay; thay vào đó, mỗi bước một lần deploy:

| Bước | Làm gì |
| --- | --- |
| 1. **Expand** | Thêm cột `display_name` cho phép NULL (INSTANT) |
| 2. **Ghi cả hai** | Code mới ghi `fullname` và `display_name` |
| 3. **Backfill** | `UPDATE ... WHERE id BETWEEN ? AND ? AND display_name IS NULL`, mỗi lần 5.000 dòng, nghỉ giữa các lô cho replica đuổi kịp |
| 4. **Chuyển đọc** | Đọc từ `display_name`; thêm `NOT NULL` nếu cần |
| 5. **Contract** | Không còn code dùng `fullname` thì bỏ cột cũ |

Migration có phiên bản qua Flyway hoặc Liquibase (`V7__add_display_name.sql`, chạy đúng một lần mỗi môi trường). Không dùng `ddl-auto=update` trên production ([bài ORM](/posts/orm-va-jpa)), đặt `ddl-auto=validate`.

::::deep[So sánh ba cách đổi schema bảng lớn]
:::tradeoff[Đổi schema bảng lớn: ALTER trực tiếp, công cụ online hay expand/contract]{level=senior}
- **`ALTER` trực tiếp:** đơn giản nhất. Dùng khi thao tác là `INSTANT`/`INPLACE` không chặn ghi, hoặc bảng đủ nhỏ để thời gian khoá chấp nhận được.
- **Công cụ online (gh-ost, pt-online-schema-change):** tạo bảng "bóng" với schema mới, chép dữ liệu dần, đồng bộ thay đổi mới (gh-ost đọc binlog, pt-osc dùng trigger), cuối cùng đổi tên nguyên tử. Không khoá ghi lâu, nhưng tốn gấp đôi dung lượng, chạy hàng giờ và thêm tải cho DB. Dùng cho thao tác `COPY` như đổi kiểu cột.
- **Expand/contract ở tầng ứng dụng:** nhiều lần deploy, phải viết code ghi hai nơi và job backfill, nhưng mỗi bước rollback được và không phá code đang chạy. Bắt buộc khi thay đổi *không tương thích ngược* như đổi tên hoặc tách cột.
:::

Mỗi file migration được review như code. Trong Spring Boot, `ddl-auto=validate` cho Hibernate chỉ kiểm entity khớp bảng.
::::

## Bài tập

Lời giải đã chạy trên MySQL 8.4.

### Bài 1: Bảng điểm sinh viên

**Đề:** tạo bảng sinh viên gồm mã (số nguyên, khoá chính), tên, ngày sinh, điểm toán, điểm tiếng Anh (số thập phân). Sau đó:

- (a) lấy tên và điểm toán của người có điểm toán trên 8;
- (b) tính điểm toán trung bình;
- (c) đổi điểm tiếng Anh của sinh viên mã 1 thành 9.5;
- (d) xoá sinh viên có điểm toán dưới 5;
- (e) sắp xếp theo điểm tiếng Anh giảm dần.

::::deep[Lời giải Bài 1: SQL và các bẫy NULL trong kết quả]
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

- `DECIMAL(4,2)` đủ cho thang 0.00–10.00, không có sai số như `FLOAT`. `CHECK` chặn điểm vô lý.
- (b) ra `7.42`, tức (8.5 + 4.5 + 9.25) / **3**: `AVG` bỏ qua Dung vì điểm NULL. Muốn coi "chưa có điểm" là 0 thì viết `AVG(COALESCE(math_score, 0))`. Câu phỏng vấn hay gặp.
- (d) **không** xoá Dung, vì `NULL < 5` là UNKNOWN. Đúng ý nghiệp vụ hay không thì phải hỏi lại người ra yêu cầu.
- (e) thêm `student_id` làm tiêu chí phụ để thứ tự luôn xác định khi bằng điểm.
::::

### Luyện thêm: các trang thực hành SQL

Tự viết, chạy, rồi mới xem lời giải; nghĩ thêm "bảng 10 triệu dòng cần index gì".

::::deep[Bốn trang luyện SQL và mỗi trang hợp với việc gì]
- [w3resource SQL tutorial](https://www.w3resource.com/sql/tutorials.php): lý thuyết kèm rất nhiều bài tập nhỏ theo từng chủ đề.
- [SQLBolt](https://sqlbolt.com/): bài học tương tác ngắn, chạy query ngay trên trình duyệt. Hợp để ôn nhanh SELECT, JOIN, GROUP BY.
- [sql-practice.com](https://www.sql-practice.com/): bộ bài tập trên một database bệnh viện, chia theo độ khó.
- [SQLPad](https://sqlpad.io/): bài tập theo kiểu câu hỏi phỏng vấn của các công ty.
::::

## Ghi nhớ

- [ ] File không đủ vì thiếu transaction, ràng buộc và kiểm soát đồng thời.
- [ ] Tiền `DECIMAL`, id `BIGINT`, chuỗi `utf8mb4`, thời điểm lưu UTC.
- [ ] PK InnoDB ngắn, tăng dần: surrogate key, UUID v7/ULID thay vì UUID v4.
- [ ] Đoán được `= NULL`, `NOT IN` có NULL, `AVG` và `COUNT(col)` trên cột có NULL.
- [ ] Ghi rõ `ALGORITHM`; kiểm tra transaction dài và đặt `lock_wait_timeout` trước khi `ALTER`.
- [ ] Đổi tên hay tách cột khi rolling deploy: expand/contract, migration qua Flyway/Liquibase.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| redundancy | /rɪˈdʌndənsi/ | sự dư thừa | "Storing the address in three files creates redundancy and, sooner or later, inconsistency." |
| primary key | /ˈpraɪmeri kiː/ | khoá chính | "I prefer a surrogate primary key and a unique constraint on the natural key." |
| constraint | /kənˈstreɪnt/ | ràng buộc | "A CHECK constraint rejects negative prices at the database level." |
| declarative | /dɪˈklærətɪv/ | khai báo (nói "muốn gì") | "SQL is declarative: you describe the result and the optimizer picks the plan." |
| deterministic | /dɪˌtɜːmɪˈnɪstɪk/ | xác định, lặp lại được | "Without ORDER BY, pagination isn't deterministic." |
| surrogate key | /ˈsʌrəɡət kiː/ | khoá thay thế (id tự sinh, không mang nghĩa nghiệp vụ) | "I use a surrogate key as the primary key and keep the email unique." |
| three-valued logic | /θriː ˈvæljuːd ˈlɒdʒɪk/ | logic ba giá trị (TRUE, FALSE, UNKNOWN) | "Because of three-valued logic, `NULL = NULL` is unknown, not true." |
| collation | /kəˈleɪʃn/ | quy tắc so sánh và sắp xếp chuỗi | "The default collation is case-insensitive, so the unique index treats these emails as duplicates." |
| migration | /maɪˈɡreɪʃn/ | thay đổi schema có phiên bản | "Every schema change goes through a versioned Flyway migration." |
| backfill | /ˈbækfɪl/ | điền dữ liệu cũ vào cột mới | "We backfilled the new column in batches of five thousand rows." |
| backward compatible | /ˈbækwəd kəmˈpætəbl/ | tương thích ngược | "The migration has to be backward compatible, because old and new code run side by side during a rolling deploy." |
