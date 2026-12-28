---
title: "Database: chọn kiểu dữ liệu, primary key, NULL và đổi schema trước khi bảng lớn"
description: "Câu CREATE TABLE viết trong năm phút, năm năm sau làm cả shop không đặt được đơn. Tạo lại bảng orders từng cột một để biết chọn kiểu nào cho id, tiền, chữ và giờ, NULL giấu dữ liệu ra sao, và đổi một bảng đã lớn thế nào cho khỏi treo."
date: 2026-11-17
area: database
level: junior
access: free
kind: concept
series: backend-fundamentals
tags: [primary-key, data-types, null-handling, ddl, schema-migration, utf8mb4]
---

> Cụm bài **Database**: **1. Bảng và SQL cơ bản** · [2. ERD, JOIN, GROUP BY](/posts/database-erd-join-group-by) · [3. Chuẩn hoá](/posts/database-phan-2) · [4. Bài tập thư viện](/posts/database-bai-tap-thu-vien) · [5. Index và hiệu năng truy vấn](/posts/database-phan-3) · [6. Transaction và locking](/posts/transaction-isolation-locking)

:::summary
Kiểu cột, khoá chính và việc cho để trống hay không được chọn trong vài phút lúc tạo bảng, nhưng đổi lại rất tốn khi bảng đã lớn. Mặc định an toàn là id `BIGINT`, tiền `DECIMAL`, chữ `utf8mb4`, giờ lưu theo UTC, cột nào bắt buộc thì ghi `NOT NULL`. Sau này phải đổi thì chia thành nhiều bước nhỏ, mỗi bước một file migration.
:::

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

### Primary key trong InnoDB
Primary key chỉ ra đúng một dòng. Trong InnoDB nó là **clustered index**: cả dòng nằm trong cây B+tree sắp theo PK, nên PK phải **ngắn và tăng dần**.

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

Bạn làm trang bán hàng đầu tiên và cần một bảng để lưu đơn. Câu `CREATE TABLE` mất năm phút: `id INT`, `total FLOAT`, chạy được là xong. Năm năm sau, giữa đêm khuyến mãi, không ai đặt được đơn nữa. Lệnh thêm đơn nào cũng báo trùng khoá, vì id đã chạm 2.147.483.647, số lớn nhất mà kiểu `INT` chứa được. Đổi sang kiểu rộng hơn thì phải chép lại cả bảng 300 GB, mấy giờ liền không ai ghi được gì.

Database ở đây là phần mềm giữ dữ liệu trong các bảng, như MySQL hay PostgreSQL. Bảng trông giống một trang tính, chỉ khác là cột nào cũng có kiểu. Mình tạo lại bảng đơn hàng, lần này nghĩ kỹ từng cột. Bạn dùng loại nào thì đọc đoạn SQL của loại đó.

## Tạo lại bảng orders

```sql
-- MySQL 8.4 LTS, InnoDB (session time_zone = '+00:00' để lưu UTC)
CREATE TABLE orders (
  id         BIGINT AUTO_INCREMENT PRIMARY KEY,
  public_id  BINARY(16)    NOT NULL UNIQUE,      -- UUID v7 sinh ở ứng dụng
  total      DECIMAL(12,2) NOT NULL CHECK (total >= 0),
  status     VARCHAR(20)   NOT NULL DEFAULT 'NEW',
  created_at DATETIME(6)   NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
) DEFAULT CHARSET = utf8mb4;

-- PostgreSQL 18 trở lên
CREATE TABLE orders (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,  -- thay cho SERIAL
  public_id  uuid          NOT NULL UNIQUE DEFAULT uuidv7(),
  total      numeric(12,2) NOT NULL CHECK (total >= 0),
  status     varchar(20)   NOT NULL DEFAULT 'NEW',
  created_at timestamptz   NOT NULL DEFAULT now()
);
```

`id` là khoá chính (primary key), giá trị dùng để chỉ đúng một dòng, không trùng và không được trống. `BIGINT` tốn thêm 4 byte mỗi dòng so với `INT`, đổi lại chứa được hơn 9 tỉ tỉ, dùng không hết.

`total` là tiền. `FLOAT` và `DOUBLE` lưu số theo hệ nhị phân nên 0.1 + 0.2 ra 0.30000000000000004, cộng nhiều đơn lại là lệch với kế toán vài đồng. `DECIMAL(12,2)` giữ đúng từng chữ số, tối đa 12 số, trong đó 2 số sau dấu phẩy.

`utf8mb4` ở dòng cuối là bảng mã cho chữ. MySQL còn một tên nghe giống hơn là `utf8`, nhưng nó chỉ dành 3 byte cho mỗi ký tự, khách gõ một cái emoji là gặp lỗi `Incorrect string value`. Còn `created_at` thì lưu theo UTC, giờ chuẩn chung của thế giới, lúc hiện ra màn hình mới [đổi sang giờ Việt Nam](https://steelreed.com/posts/luu-ngay-gio-trong-database-va-json/).

## Một id dùng bên trong, một id đưa ra ngoài

Đưa id tăng dần lên địa chỉ web như `/orders/1042` thì ai cũng đoán được đơn kế tiếp và biết shop có chừng bao nhiêu đơn. `public_id` là mã đưa ra ngoài, một UUID dài 128 bit, máy nào tự sinh cũng gần như không thể trùng.

Lấy luôn UUID làm khoá chính cho gọn thì vướng cách lưu. InnoDB, phần lưu trữ mặc định của MySQL, xếp các dòng trên đĩa theo khoá chính, giống danh bạ xếp theo tên. Id tăng dần thì dòng mới luôn nằm ở cuối. UUID v4 ngẫu nhiên nên dòng mới cứ chen vào giữa, bảng càng lớn ghi càng chậm. Nếu thật sự cần UUID làm khoá chính thì chọn v7, nó mở đầu bằng thời gian nên gần như tăng dần.

## Ô trống không bằng thứ gì cả

Cột nào không ghi `NOT NULL` thì được để trống, và ô trống có tên là NULL. NULL nghĩa là "chưa biết", khác số 0 và khác chuỗi rỗng. So sánh bất cứ thứ gì với một điều chưa biết thì kết quả cũng là chưa biết, mà `WHERE` chỉ giữ những dòng chắc chắn đúng.

Viết `phone = NULL` thì không tìm ra ai cả, phải viết `phone IS NULL`. Câu `phone <> '0900000000'` thì lặng lẽ bỏ qua luôn người chưa có số. `NOT IN` gặp danh sách có một NULL là không trả về dòng nào, nên mình dùng `NOT EXISTS`.

Vì thế bảng ở trên không cho cột nào để trống. Chỉ nên cho khi "chưa biết" có nghĩa thật, như ngày giao của một đơn chưa giao.

## Bảng đã lớn mà vẫn phải đổi

Lệnh đổi bảng là `ALTER TABLE`. Thêm một cột thì MySQL chỉ sửa phần mô tả bảng, xong ngay. Đổi kiểu cột thì nó chép lại cả bảng và chặn ghi suốt lúc chép. Viết thêm `ALGORITHM=INSTANT` vào cuối lệnh thì khi không làm nhanh được, MySQL báo lỗi cho bạn biết, khỏi âm thầm chép 300 GB.

Lệnh nhanh vẫn có thể làm treo bảng. `ALTER` cần khoá phần mô tả bảng (metadata lock) trong chốc lát. Nếu có một transaction, tức nhóm lệnh cùng thành công hoặc cùng huỷ, đang mở dở trên bảng đó thì `ALTER` phải chờ, và mọi lệnh tới sau lại chờ `ALTER`. Chạy `SET SESSION lock_wait_timeout = 5;` trước, quá 5 giây thì nó tự bỏ cuộc.

Đổi tên cột còn vướng lúc deploy, vì code cũ và code mới chạy cạnh nhau vài phút. Hãy thêm cột mới và cho code ghi vào cả hai, chép dữ liệu cũ sang, chuyển code sang đọc cột mới, sau cùng mới xoá cột cũ. Cách đi vòng này gọi là expand/contract. Các lệnh đổi bảng thì để trong file SQL có đánh số, gọi là migration, cho Flyway hay Liquibase chạy theo thứ tự trên mọi máy.

Có nhiều bảng rồi thì phải [nối chúng lại](https://steelreed.com/posts/database-erd-join-group-by/), đó là bài 2.

## Bài tập

### Bài 1: Khách chưa xác minh email

Cột `email_verified TINYINT NULL` được thêm hai năm trước, 18.000 tài khoản cũ vẫn để NULL. AI viết câu dưới đây để gửi mail nhắc. Mail chỉ tới 2.400 người, đáng lẽ là 20.400. Lỗi ở đâu, dữ liệu nào làm nó lộ ra, và sửa thế nào?

```sql
SELECT id, email FROM account WHERE email_verified <> 1;
```

::::deep[Lời giải Bài 1]
`NULL <> 1` cho kết quả "chưa biết", `WHERE` không giữ, nên 18.000 dòng rơi mất. Muốn thấy lỗi thì tạo ba dòng có `email_verified` là 1, 0 và NULL. Bạn chờ 2 dòng, câu trên trả về 1.

Sửa câu lệnh thành `WHERE email_verified = 0 OR email_verified IS NULL`. PostgreSQL có cách viết gọn là `IS DISTINCT FROM 1`, MySQL là `NOT (email_verified <=> 1)`.

Sửa tận gốc thì để ý NULL ở đây chỉ có nghĩa "chưa xác minh", tức là 0. Đổi các dòng cũ thành 0 theo từng lô, rồi đặt cột thành `NOT NULL DEFAULT 0`.
::::

### Bài 2: Thêm một cột làm treo API

14:02 có người chạy `ALTER TABLE orders ADD COLUMN note VARCHAR(255) NULL, ALGORITHM=INSTANT;`. Bốn phút sau, API từ 80 ms lên 30 giây. `SHOW PROCESSLIST` cho thấy lệnh `ALTER` đang ở `Waiting for table metadata lock`, 212 lệnh khác chờ sau nó. Bảng `innodb_trx` có một transaction mở từ 13:24 và đang ngủ. Vì sao treo, và bạn làm gì trước?

::::deep[Lời giải Bài 2]
Transaction mở từ 13:24 vẫn giữ khoá đọc trên phần mô tả bảng `orders`. `ALTER` cần khoá đó cho riêng mình nên đứng chờ, dù là INSTANT. Mọi lệnh mới lại xếp sau `ALTER`.

Việc đầu tiên là `KILL` lệnh `ALTER`, hàng chờ sẽ chạy tiếp ngay. Sau đó tìm phiên làm việc của transaction 13:24 qua cột `trx_mysql_thread_id`, chắc là bị bỏ quên thì `KILL` nốt. Lúc chạy lại thì đặt `SET SESSION lock_wait_timeout = 5;` trước.

Về lâu dài, tìm xem ai mở transaction lâu như vậy. Hay gặp là một job báo cáo, hoặc một method `@Transactional` gọi sang dịch vụ khác ở giữa. Bước chạy migration nên tự xem `innodb_trx` trước và luôn đặt `lock_wait_timeout` ngắn.
::::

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
