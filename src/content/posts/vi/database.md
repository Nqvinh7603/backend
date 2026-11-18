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

Gần như mọi backend đều xoay quanh một việc: lưu dữ liệu sao cho đúng, đọc lại cho nhanh, và không để nó hỏng khi nhiều request cùng chạm vào. Database giải quyết đúng bài toán đó.

Đây là bài mở đầu của cụm Database, không cần đọc gì trước. Bài này nói về **một bảng đơn lẻ**: vì sao cần database thay vì file, DBMS là gì, bảng, kiểu dữ liệu, khoá chính, các nhóm lệnh SQL, cách lọc/sắp xếp/tổng hợp và cái bẫy NULL. Cuối bài là phần khoá học không nhắc nhưng senior phải biết: **thay đổi schema thế nào khi bảng đã có trăm triệu dòng và đang nhận traffic**. Bài tiếp theo ([ERD, JOIN, GROUP BY](/posts/database-erd-join-group-by)) nối nhiều bảng lại với nhau.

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

Thêm một điểm slide không nói: file system **không có transaction**. Nếu chương trình chết giữa lúc ghi hai file, bạn có một nửa dữ liệu mới và một nửa dữ liệu cũ. Database đảm bảo ACID ([bài transaction](/posts/transaction-isolation-locking)) để chuyện này không xảy ra.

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

**Kiểu Java tương ứng với kiểu cột nào?** Khi dùng JPA/Hibernate ([ORM và JPA](/posts/orm-va-jpa)), mỗi field Java được ánh xạ sang một kiểu cột. Bảng dưới là ánh xạ mặc định của Hibernate 6, kèm kiểu MySQL thực tế khi để Hibernate sinh bảng:

| Kiểu Java | Kiểu SQL chuẩn | MySQL | Ghi chú |
| --- | --- | --- | --- |
| `int` / `Integer` | `INTEGER` | `INT` | |
| `long` / `Long` | `BIGINT` | `BIGINT` | Kiểu hợp lý cho id |
| `short` / `Short`, `byte` / `Byte` | `SMALLINT`, `TINYINT` | `SMALLINT`, `TINYINT` | |
| `float` / `Float`, `double` / `Double` | `FLOAT`, `DOUBLE PRECISION` | `FLOAT`, `DOUBLE` | Không dùng cho tiền |
| `BigDecimal` | `NUMERIC` / `DECIMAL` | `DECIMAL(38,2)` | Nên khai báo `@Column(precision = 12, scale = 2)` |
| `String` | `VARCHAR` | `VARCHAR(255)` | Độ dài mặc định 255, đổi bằng `@Column(length = ...)` |
| `char` / `Character` | `CHAR(1)` | `CHAR(1)` | |
| `boolean` / `Boolean` | `BOOLEAN` | `BIT(1)` | Viết migration tay thì `BOOLEAN` (= `TINYINT(1)`) cũng đọc được; PostgreSQL có `boolean` thật |
| `LocalDate`, `LocalTime` | `DATE`, `TIME` | `DATE`, `TIME` | |
| `LocalDateTime` | `TIMESTAMP` | `DATETIME(6)` | Không có timezone |
| `Instant`, `OffsetDateTime` | `TIMESTAMP WITH TIME ZONE` | `DATETIME(6)` hoặc `TIMESTAMP(6)` | MySQL không lưu được offset, quy ước lưu UTC; PostgreSQL dùng `timestamptz` |
| `UUID` | (không có trong chuẩn) | `BINARY(16)` | PostgreSQL có kiểu `uuid` |
| `enum` | | `TINYINT` (ORDINAL) hoặc `VARCHAR`/`ENUM` (STRING) | Luôn dùng `@Enumerated(EnumType.STRING)`, xem [Enum trong database và API](/posts/enum-trong-database-va-api) |
| `byte[]` | `VARBINARY` / `BLOB` | `VARBINARY(255)` | File lớn nên để ở object storage, DB chỉ lưu đường dẫn |

:::pitfall[Bảng "Data Types" trên slide là kiểu của Hibernate, không phải kiểu cột MySQL]{level=junior}
Slide phần kiểu dữ liệu chiếu một bảng gồm các tên như `integer`, `long`, `big_decimal`, `yes_no`, `true_false` kèm kiểu Java và kiểu SQL ANSI. Đó là bảng **kiểu ánh xạ của Hibernate** (Hibernate 5), không phải danh sách kiểu cột của MySQL: trong MySQL không có cột `yes_no` hay `long`. `yes_no` và `true_false` là cách Hibernate 5 lưu `boolean` thành `CHAR(1)` `'Y'/'N'` hoặc `'T'/'F'`. Từ Hibernate 6 các tên kiểu này bị bỏ, thay bằng converter: `@Convert(converter = YesNoConverter.class)` hoặc `TrueFalseConverter`, `NumericBooleanConverter` (gói `org.hibernate.type`). Khi thiết kế bảng, hãy nghĩ theo kiểu cột của DBMS (bảng phía trên), còn ánh xạ sang Java là việc của ORM.
:::

Hai cái bẫy về chuỗi trong MySQL mà gần như dự án nào cũng gặp một lần:

:::pitfall[`utf8` của MySQL chỉ lưu tối đa 3 byte mỗi ký tự, emoji sẽ lỗi]{level=mid}
Trong MySQL, `utf8` là bí danh của `utf8mb3`: mỗi ký tự tối đa 3 byte, nên không lưu được emoji hay một số chữ Hán hiếm (cần 4 byte). Với strict mode, insert báo lỗi `Incorrect string value`; không có strict mode thì chuỗi bị cắt. Luôn dùng `utf8mb4` (mặc định từ MySQL 8.0) cho database, bảng, cột và cả kết nối JDBC. Đổi charset của một bảng lớn về sau là thao tác chép lại toàn bộ bảng.
:::

:::pitfall[Collation mặc định `utf8mb4_0900_ai_ci` coi `e`, `E` và `ê` là bằng nhau]{level=mid}
`ai_ci` nghĩa là accent-insensitive, case-insensitive. Vì vậy `WHERE name = 'le'` khớp cả `'Lê'`, và `UNIQUE(email)` chặn `An@x.com` khi đã có `an@x.com`. Với email thì thường đó là điều mong muốn; với mã giảm giá, token, mã băm phân biệt hoa thường thì không. Đặt collation `utf8mb4_bin` (hoặc `utf8mb4_0900_as_cs`) cho các cột cần so sánh chính xác. PostgreSQL ngược lại: mặc định phân biệt hoa thường, muốn không phân biệt thì dùng `citext` hoặc unique index trên `lower(email)`.
:::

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
**Trong InnoDB, PK chính là clustered index**: dữ liệu của cả dòng nằm ngay trong lá của cây B+tree sắp theo PK. Vì vậy PK nên ngắn và tăng dần. UUID v4 ngẫu nhiên làm PK khiến insert rơi vào chỗ bất kỳ trong cây, gây page split và phân mảnh. Nếu cần UUID, dùng UUID v7 hoặc ULID (có thứ tự theo thời gian), lưu dạng `BINARY(16)`. Chi tiết ở [bài index](/posts/database-phan-3).
:::

- Slide dùng `id VARCHAR(50)` làm PK. Chạy được, nhưng PK chuỗi dài làm mọi secondary index phình to, vì mỗi secondary index trong InnoDB đều chứa bản sao của PK.

## 4. Tương tác với dữ liệu: SQL

**SQL** (Structured Query Language) là ngôn ngữ chuẩn để nói chuyện với hầu hết RDBMS. Nó giống người phiên dịch giữa ta và dữ liệu. Hai điểm mạnh: **chuẩn hoá** (ANSI/ISO SQL, học một lần dùng nhiều DBMS) và **dễ đọc**. Quan trọng hơn: SQL là ngôn ngữ **khai báo** (declarative). Ta nói *muốn gì*, còn *lấy như thế nào* (dùng index nào, join theo thứ tự nào) là việc của query optimizer.

### 4.1. Các nhóm lệnh

| Nhóm | Lệnh | Mục đích |
| --- | --- | --- |
| DDL (Data Definition) | `CREATE`, `ALTER`, `DROP`, `TRUNCATE`, `RENAME` | Định nghĩa cấu trúc |
| DML (Data Manipulation) | `INSERT`, `UPDATE`, `DELETE` | Thay đổi dữ liệu |
| DQL (Data Query) | `SELECT` | Đọc dữ liệu |
| DCL (Data Control) | `GRANT`, `REVOKE` | Phân quyền |
| TCL (Transaction Control) | `BEGIN`, `COMMIT`, `ROLLBACK`, `SAVEPOINT` | Quản lý transaction |

Hai ghi chú về cách chia nhóm. Thứ nhất, **`RENAME`** cũng là DDL: đổi tên bảng hoặc cột mà không đụng tới dữ liệu.

```sql
RENAME TABLE student TO students;                      -- MySQL
ALTER TABLE students RENAME TO learners;               -- cú pháp chung MySQL/PostgreSQL
ALTER TABLE learners RENAME COLUMN full_name TO name;  -- MySQL 8+, PostgreSQL
```

Đổi tên trên production nhanh (chỉ sửa metadata) nhưng làm hỏng ngay mọi code đang dùng tên cũ, nên phải đi theo kiểu expand/contract ở mục 5.2.

Thứ hai, có hai quy ước: nhiều tài liệu (kể cả slide của khoá) xếp `SELECT` vào **DML** vì nó "thao tác" dữ liệu, số khác tách riêng thành **DQL** như bảng trên. Cả hai đều gặp trong phỏng vấn; quan trọng là hiểu `SELECT` chỉ đọc, không thay đổi dữ liệu.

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


## 5. Thay đổi schema khi bảng đã có dữ liệu

`ALTER TABLE` trên bảng vài trăm dòng chạy trong mili giây. Cùng câu lệnh đó trên bảng `orders` 100 triệu dòng đang nhận traffic có thể chặn mọi lệnh ghi trong hàng giờ. Khoá học chỉ dạy cú pháp `ALTER`; phần này là những gì cần biết trước khi chạy nó trên production.

### 5.1. MySQL thực hiện ALTER theo ba cách

| Thuật toán | Làm gì | Ví dụ thao tác | Ghi đồng thời? |
| --- | --- | --- | --- |
| `INSTANT` | Chỉ sửa metadata, không đụng dữ liệu | Thêm cột (cuối bảng từ 8.0.12, mọi vị trí từ 8.0.29), đổi giá trị `DEFAULT`, đổi tên cột | Có |
| `INPLACE` | Xây lại cấu trúc ngay trong bảng | Thêm secondary index, bỏ cột trên bản chưa hỗ trợ INSTANT | Thường có |
| `COPY` | Tạo bảng mới, chép từng dòng sang, rồi đổi tên | Đổi kiểu cột (`INT` → `BIGINT`), đổi charset | **Không** |

Mẹo an toàn: ghi rõ thuật toán mong muốn. Nếu MySQL không làm được theo cách đó, câu lệnh báo lỗi ngay thay vì âm thầm chép cả bảng và khoá ghi.

```sql
-- Báo lỗi nếu không làm được INSTANT, thay vì lặng lẽ rơi về COPY
ALTER TABLE orders ADD COLUMN note VARCHAR(255) NULL, ALGORITHM=INSTANT;

-- Thêm index mà vẫn cho phép INSERT/UPDATE trong lúc xây
ALTER TABLE orders ADD INDEX idx_orders_created (created_at), ALGORITHM=INPLACE, LOCK=NONE;

-- Đổi kiểu khoá chính: chỉ chạy được bằng COPY, chặn ghi suốt thời gian chép.
-- Các cột FK trỏ vào orders.id cũng phải đổi theo.
ALTER TABLE orders MODIFY id BIGINT NOT NULL AUTO_INCREMENT;
```

Đây là lý do bảng 3.2 khuyên dùng `BIGINT` cho id ngay từ đầu: `INT` có dấu hết ở khoảng 2,1 tỉ, và đến lúc gần hết thì đổi kiểu là thao tác `COPY` trên đúng bảng lớn nhất hệ thống.

:::pitfall[ALTER TABLE "online" vẫn có thể làm treo cả bảng vì metadata lock]{level=senior}
Mọi `ALTER TABLE`, kể cả `ALGORITHM=INSTANT`, đều cần **metadata lock (MDL) độc quyền** trong một khoảnh khắc. Nếu đang có một transaction chạy lâu đã đọc bảng đó (giữ MDL dạng shared tới khi commit), `ALTER` phải chờ. Tệ hơn: trong lúc `ALTER` chờ, **mọi câu SELECT/UPDATE mới** trên bảng xếp hàng sau nó, và ứng dụng trông như sập. Cách phòng: trước khi migrate thì kiểm tra transaction dài (`information_schema.innodb_trx`), đặt `SET SESSION lock_wait_timeout = 5;` để `ALTER` bỏ cuộc sớm rồi thử lại, thay vì giữ hàng đợi cả phút.
:::

PostgreSQL có các quy tắc riêng nhưng tinh thần giống nhau: từ PG 11, thêm cột có `DEFAULT` hằng số chỉ sửa metadata; tạo index không chặn ghi thì dùng `CREATE INDEX CONCURRENTLY`; đổi `int` sang `bigint` vẫn phải viết lại cả bảng.

Các cách tránh đổi schema (cột JSON, cột dự phòng), DDL online với pt-online-schema-change/gh-ost và bẫy metadata lock được bàn kỹ hơn ở [Cột JSON, DDL online, kiểu dữ liệu và view](/posts/json-ddl-online-kieu-du-lieu-va-view).

### 5.2. Expand/contract: đổi schema mà không cần dừng hệ thống

Khi deploy kiểu rolling, **code cũ và code mới chạy song song** trong vài phút. Vì vậy một migration phải tương thích với cả hai phiên bản code. Đổi tên cột `fullname` thành `display_name` bằng một lệnh `RENAME COLUMN` sẽ làm code cũ lỗi ngay lập tức. Cách làm an toàn chia thành nhiều bước, mỗi bước một lần deploy:

1. **Expand:** thêm cột `display_name` cho phép NULL (INSTANT).
2. **Ghi cả hai:** code mới ghi vào cả `fullname` và `display_name`.
3. **Backfill:** chép dữ liệu cũ sang theo lô nhỏ, ví dụ `UPDATE ... WHERE id BETWEEN ? AND ? AND display_name IS NULL` mỗi lần 5.000 dòng, nghỉ giữa các lô để replica kịp đuổi theo.
4. **Chuyển đọc:** code đọc từ `display_name`; thêm `NOT NULL` nếu cần.
5. **Contract:** khi không còn code nào dùng `fullname`, bỏ cột cũ.

:::tradeoff[Đổi schema bảng lớn: ALTER trực tiếp, công cụ online hay expand/contract]{level=senior}
- **`ALTER` trực tiếp:** đơn giản nhất. Dùng khi thao tác là `INSTANT`/`INPLACE` không chặn ghi, hoặc bảng đủ nhỏ để thời gian khoá chấp nhận được.
- **Công cụ online (gh-ost, pt-online-schema-change):** tạo bảng "bóng" với schema mới, chép dữ liệu dần dần, đồng bộ các thay đổi mới (gh-ost đọc binlog, pt-osc dùng trigger), cuối cùng đổi tên nguyên tử. Không khoá ghi lâu, nhưng tốn gấp đôi dung lượng, chạy hàng giờ và thêm tải cho DB. Dùng cho thao tác `COPY` như đổi kiểu cột.
- **Expand/contract ở tầng ứng dụng:** nhiều lần deploy, phải viết code ghi hai nơi và job backfill, nhưng mỗi bước đều rollback được và không bao giờ phá code đang chạy. Bắt buộc khi thay đổi *không tương thích ngược* như đổi tên hoặc tách cột.
:::

Cuối cùng, migration phải được **quản lý phiên bản** như code: dùng Flyway hoặc Liquibase để mỗi thay đổi là một file `V7__add_display_name.sql` được review và chạy đúng một lần trên mọi môi trường. Đừng để Hibernate `ddl-auto=update` tự sửa schema production (xem thêm ở [bài ORM](/posts/orm-va-jpa)).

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

### Luyện thêm: các trang thực hành SQL

Slide giới thiệu bốn chỗ để luyện SQL ngoài bài tập của khoá:

- [w3resource SQL tutorial](https://www.w3resource.com/sql/tutorials.php): lý thuyết kèm rất nhiều bài tập nhỏ theo từng chủ đề.
- [SQLBolt](https://sqlbolt.com/): bài học tương tác ngắn, chạy query ngay trên trình duyệt. Hợp để ôn nhanh SELECT, JOIN, GROUP BY.
- [sql-practice.com](https://www.sql-practice.com/): bộ bài tập trên một database bệnh viện, chia theo độ khó.
- [SQLPad](https://sqlpad.io/): bài tập theo kiểu câu hỏi phỏng vấn của các công ty.

Cách luyện hiệu quả: tự viết câu trả lời trước, chạy, rồi mới xem lời giải; với mỗi câu thử nghĩ thêm "nếu bảng có 10 triệu dòng thì cần index gì".


## Câu hỏi phỏng vấn

### Junior

:::interview[Primary key khác unique key thế nào?]{level=junior}
Cả hai đều đảm bảo không trùng giá trị. PK thì không được NULL và mỗi bảng chỉ có một. Unique key có thể có nhiều cái mỗi bảng và (trong MySQL/Postgres) cho phép nhiều NULL. Trong InnoDB, PK còn là clustered index quyết định cách dữ liệu được sắp xếp trên đĩa.
:::

:::interview[DELETE, TRUNCATE, DROP khác nhau thế nào?]{level=junior}
`DELETE` xoá dòng theo điều kiện, ghi log từng dòng, rollback được, chạy trigger. `TRUNCATE` xoá toàn bộ dòng rất nhanh, reset auto-increment, trong MySQL là DDL nên không rollback được. `DROP` xoá cả bảng lẫn cấu trúc.
:::

:::interview[Vì sao dùng database thay vì tự lưu dữ liệu vào file?]{level=junior}
File dẫn tới dư thừa và không nhất quán (cùng dữ liệu chép nhiều nơi), truy vấn phải tự viết code, phân quyền chỉ ở mức cả file, và nhiều tiến trình ghi cùng lúc thì đè lên nhau. Quan trọng nhất là file không có transaction: chết giữa chừng thì dữ liệu nửa cũ nửa mới. DBMS cho ta ngôn ngữ truy vấn, ràng buộc, phân quyền chi tiết, kiểm soát đồng thời, ACID và backup/recovery.
:::

:::interview[`CHAR`, `VARCHAR` và `TEXT` khác nhau thế nào?]{level=junior}
`CHAR(n)` độ dài cố định, chuỗi ngắn hơn được đệm khoảng trắng; hợp cho mã có độ dài cố định như mã quốc gia `CHAR(2)`. `VARCHAR(n)` độ dài thay đổi, lưu thêm 1–2 byte độ dài; là lựa chọn mặc định cho chuỗi có giới hạn. `TEXT` cho chuỗi dài; trong MySQL nó không index được toàn bộ (phải dùng prefix index), không có `DEFAULT` dạng literal và có thể được lưu ngoài trang dữ liệu chính. Trong PostgreSQL, `TEXT` và `VARCHAR` có hiệu năng như nhau.
:::

:::interview[Field `boolean`, `BigDecimal`, `Instant` trong entity Java thành cột kiểu gì trong MySQL?]{level=junior}
Hibernate 6 mặc định: `boolean` thành `BIT(1)` (migration viết tay thường dùng `BOOLEAN` = `TINYINT(1)`), `BigDecimal` thành `DECIMAL(38,2)` nên luôn khai báo `precision`/`scale` cho tiền, `Instant` thành `DATETIME(6)`/`TIMESTAMP(6)` và quy ước lưu UTC vì MySQL không lưu offset (PostgreSQL có `timestamptz`). `String` mặc định `VARCHAR(255)`, enum nên lưu dạng chuỗi với `EnumType.STRING`. Các tên `yes_no`, `true_false` là kiểu ánh xạ cũ của Hibernate 5, không phải kiểu cột.
:::

### Mid

:::interview[`NOT IN` có bẫy gì?]{level=mid}
Nếu subquery trả về dù chỉ một NULL, `x NOT IN (...)` thành UNKNOWN với mọi x và kết quả rỗng. Dùng `NOT EXISTS` hoặc `LEFT JOIN ... WHERE right.id IS NULL` (anti-join) để an toàn.
:::

:::interview[`AVG(score)` trên cột có NULL cho kết quả gì?]{level=mid}
Hàm tổng hợp bỏ qua NULL, nên `AVG` chia cho số dòng **có điểm**, không phải tổng số dòng. Bốn sinh viên mà một người chưa có điểm thì trung bình tính trên ba người. Nếu nghiệp vụ coi "chưa có điểm" là 0 thì viết `AVG(COALESCE(score, 0))`. Tương tự, `COUNT(score)` khác `COUNT(*)`. Đây là câu hỏi để kiểm tra bạn có hiểu NULL là "không biết" chứ không phải 0.
:::

:::interview[`utf8` và `utf8mb4` trong MySQL khác nhau ra sao?]{level=mid}
`utf8` của MySQL thực chất là `utf8mb3`, tối đa 3 byte mỗi ký tự, nên không lưu được emoji và một số ký tự hiếm cần 4 byte. `utf8mb4` mới là UTF-8 đầy đủ và là mặc định từ MySQL 8.0. Cần đặt `utf8mb4` ở mọi tầng: database, bảng, cột và kết nối. Kèm theo đó, chú ý collation mặc định `utf8mb4_0900_ai_ci` không phân biệt hoa thường và dấu, ảnh hưởng tới so sánh và unique constraint.
:::

### Senior

:::interview[Chọn khoá chính: auto-increment, UUID v4 hay UUID v7/ULID?]{level=senior}
Auto-increment: nhỏ, tăng dần, tốt cho clustered index; nhưng lộ số lượng bản ghi, khó sinh id phía client, khó gộp dữ liệu nhiều shard. UUID v4: sinh ở đâu cũng được, nhưng ngẫu nhiên nên insert rải khắp B+tree, gây page split, buffer pool kém hiệu quả, và 16 byte bị lặp trong mọi secondary index. UUID v7/ULID có tiền tố thời gian, giữ được tính "gần tăng dần" mà vẫn phân tán được. Lưu dạng `BINARY(16)` (MySQL) hoặc `uuid` (Postgres), không lưu `VARCHAR(36)`.
:::

:::interview[Lưu tiền bằng kiểu gì? Thời gian bằng kiểu gì?]{level=senior}
Tiền: `DECIMAL` (hoặc số nguyên theo đơn vị nhỏ nhất như cent/đồng), không dùng FLOAT/DOUBLE vì sai số nhị phân. Thời gian: lưu theo UTC. Trong MySQL, `DATETIME` không có timezone (ứng dụng tự đảm bảo UTC), `TIMESTAMP` có quy đổi nhưng giới hạn năm 2038. Trong Postgres nên dùng `timestamptz`. Phía Java map sang `Instant`/`OffsetDateTime`, đừng dùng `LocalDateTime` cho thời điểm tuyệt đối.
:::

:::interview[Làm sao thêm cột hoặc đổi kiểu cột trên bảng 100 triệu dòng mà không downtime?]{level=senior}
Trước hết xem thao tác thuộc loại nào: thêm cột, đổi default là `INSTANT`; thêm index là `INPLACE` không chặn ghi; đổi kiểu cột là `COPY`, chặn ghi. Ghi rõ `ALGORITHM=INSTANT`/`LOCK=NONE` để MySQL báo lỗi thay vì âm thầm chép bảng, và đặt `lock_wait_timeout` thấp vì `ALTER` vẫn cần metadata lock trong chốc lát. Thao tác `COPY` thì dùng gh-ost hoặc pt-online-schema-change. Thay đổi không tương thích ngược (đổi tên, tách cột) thì làm expand/contract: thêm cột mới, ghi cả hai, backfill theo lô, chuyển đọc, rồi mới bỏ cột cũ. Tất cả được quản lý bằng Flyway/Liquibase.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| redundancy | /rɪˈdʌndənsi/ | sự dư thừa | "Storing the address in three files creates redundancy and, sooner or later, inconsistency." |
| consistency | /kənˈsɪstənsi/ | tính nhất quán | "Foreign keys help us keep the data consistent across tables." |
| primary key | /ˈpraɪmeri kiː/ | khoá chính | "I prefer a surrogate primary key and a unique constraint on the natural key." |
| constraint | /kənˈstreɪnt/ | ràng buộc | "A CHECK constraint rejects negative prices at the database level." |
| declarative | /dɪˈklærətɪv/ | khai báo (nói "muốn gì") | "SQL is declarative: you describe the result and the optimizer picks the plan." |
| deterministic | /dɪˌtɜːmɪˈnɪstɪk/ | xác định, lặp lại được | "Without ORDER BY, pagination isn't deterministic." |
| nullable | /ˈnʌləbl/ | cho phép NULL | "The teacher_id column is nullable because a course may not be assigned yet." |
| surrogate key | /ˈsʌrəɡət kiː/ | khoá thay thế (id tự sinh, không mang nghĩa nghiệp vụ) | "I use a surrogate key as the primary key and keep the email unique." |
| three-valued logic | /θriː ˈvæljuːd ˈlɒdʒɪk/ | logic ba giá trị (TRUE, FALSE, UNKNOWN) | "Because of three-valued logic, `NULL = NULL` is unknown, not true." |
| collation | /kəˈleɪʃn/ | quy tắc so sánh và sắp xếp chuỗi | "The default collation is case-insensitive, so the unique index treats these emails as duplicates." |
| migration | /maɪˈɡreɪʃn/ | thay đổi schema có phiên bản | "Every schema change goes through a versioned Flyway migration." |
| backfill | /ˈbækfɪl/ | điền dữ liệu cũ vào cột mới | "We backfilled the new column in batches of five thousand rows." |
| backward compatible | /ˈbækwəd kəmˈpætəbl/ | tương thích ngược | "The migration has to be backward compatible, because old and new code run side by side during a rolling deploy." |

---

*Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
