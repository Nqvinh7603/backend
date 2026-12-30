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
### Vì sao dùng DBMS thay cho file
**DBMS** là phần mềm quản lý database, ví dụ MySQL. Nó có transaction và kiểm soát việc nhiều người ghi cùng lúc, còn file thường thì không.

- Dư thừa: địa chỉ khách bị chép vào nhiều file.
- Không nhất quán: sửa file này nhưng quên file kia.
- Ghi đồng thời: người ghi sau đè dữ liệu của người trước.
- Máy tắt giữa lúc ghi: file còn nửa mới, nửa cũ.

### Chọn kiểu dữ liệu cho cột
Đổi kiểu cột khi bảng đã lớn rất tốn công nên cần chọn đúng từ đầu. Tiền dùng `DECIMAL`, id dùng `BIGINT`, chuỗi trong MySQL dùng `utf8mb4`.

| Dữ liệu | Kiểu | Vì sao |
| --- | --- | --- |
| Tiền | `DECIMAL(12,2)` | `FLOAT`: 0.1 + 0.2 ≠ 0.3 |
| Id | `BIGINT` | `INT` chỉ tới khoảng 2,1 tỉ |
| Chuỗi | `VARCHAR` + `utf8mb4` | `utf8` của MySQL không lưu emoji |
| Thời điểm | Lưu theo UTC | `TIMESTAMP` của MySQL chỉ tới năm 2038 |

### Primary key trong InnoDB
Primary key (PK) là giá trị chỉ ra đúng một dòng. InnoDB lưu cả bảng theo thứ tự PK, gọi là **clustered index**, nên PK cần ngắn và tăng dần.

```sql
CREATE TABLE person (
  id   BIGINT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  cccd VARCHAR(12) UNIQUE   -- natural key
);
-- UUID v4 ngẫu nhiên: page split, phân mảnh
-- Cần UUID: v7 hoặc ULID, BINARY(16)
```

### So sánh với NULL trong SQL
NULL nghĩa là chưa biết, khác số 0 và chuỗi rỗng. So sánh với NULL cho kết quả UNKNOWN, mà `WHERE` chỉ giữ dòng TRUE.

| Biểu thức | Kết quả |
| --- | --- |
| `col = NULL` | Không bao giờ đúng, dùng `IS NULL` |
| `NOT IN` gặp một NULL | Không ra dòng nào, dùng `NOT EXISTS` |
| `COUNT(col)`, `AVG(col)` | Bỏ qua dòng NULL |

### ALTER TABLE trên bảng lớn
`ALTER TABLE` có thể chặn ghi hàng giờ nếu MySQL phải chép lại bảng lớn. Ghi rõ `ALGORITHM=INSTANT` hoặc `INPLACE` thì MySQL báo lỗi khi không làm được, thay vì tự chuyển sang COPY.

```mermaid
flowchart TD
  A["ALTER TABLE"] --> B{"Thao tác gì?"}
  B -->|"thêm cột, đổi DEFAULT"| C["INSTANT: chỉ sửa metadata"]
  B -->|"thêm index"| D["INPLACE: thường vẫn cho ghi"]
  B -->|"đổi kiểu, đổi charset"| E["COPY: chép bảng, chặn ghi"]
```

### Ghi nhớ
- MySQL là DBMS, còn `shop_db` là database chạy trên nó.
- MySQL tự commit DDL, PostgreSQL rollback được hầu hết DDL.
- Đổi tên cột khi rolling deploy thì làm nhiều bước (**expand/contract**).
- Quản lý migration bằng Flyway hoặc Liquibase.
### Điểm phỏng vấn
- Vì sao không dùng UUID v4 làm PK? → Dòng mới chen vào chỗ ngẫu nhiên, gây page split.
- `NOT IN` gặp NULL trả về gì? → Không dòng nào, vì `id <> NULL` là UNKNOWN.
- `DELETE`, `TRUNCATE`, `DROP` khác gì? → `DELETE` xoá từng dòng, `TRUNCATE` xoá hết dòng, `DROP` xoá cả bảng.
### Lỗi thường gặp
- `ALTER` nhanh vẫn treo bảng nếu transaction dài đang giữ metadata lock.
- Quên `WHERE` trong `UPDATE` hoặc `DELETE` làm thay đổi cả bảng.
- `LIMIT` thiếu `ORDER BY` thì thứ tự không xác định, trang bị trùng hoặc sót.
::::

Bạn tạo bảng đơn hàng đầu tiên trong năm phút: `id INT`, `total FLOAT`. Năm năm sau, giữa đêm khuyến mãi, lệnh thêm đơn nào cũng báo trùng khoá, vì id đã chạm 2.147.483.647, số lớn nhất kiểu `INT` chứa được. Đổi sang kiểu rộng hơn phải chép lại cả bảng 300 GB, mấy giờ liền không ai ghi được gì.

## Chọn kiểu dữ liệu: BIGINT, DECIMAL, utf8mb4, UTC

**Id dùng `BIGINT`, tiền dùng `DECIMAL`, chữ dùng `utf8mb4`, thời gian lưu theo UTC. Chọn sai thì sửa rất tốn.**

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

| Cột | Chọn | Nếu chọn sai |
| --- | --- | --- |
| `id`, khoá chính (primary key): chỉ đúng một dòng, không trùng, không trống | `BIGINT`, thêm 4 byte mỗi dòng, chứa hơn 9 tỉ tỉ | `INT` có ngày hết số |
| `total` | `DECIMAL(12,2)`: tối đa 12 chữ số, 2 số sau dấu phẩy, giữ đúng từng số | `FLOAT`, `DOUBLE`: 0.1 + 0.2 ra 0.30000000000000004, tổng lệch với kế toán |
| Bảng mã (MySQL) | `utf8mb4` | `utf8` chỉ có 3 byte mỗi ký tự, gặp emoji thì báo `Incorrect string value` |
| `created_at` | UTC, lúc hiện ra mới [đổi sang giờ Việt Nam](https://steelreed.com/posts/luu-ngay-gio-trong-database-va-json/) | |

## Primary key tăng dần và UUID cho public_id

**Dùng id tăng dần làm khoá chính để ghi nhanh, và một UUID làm mã đưa ra ngoài để khó đoán.**

| Khoá | Ưu điểm | Nhược điểm khi làm khoá chính hoặc đưa ra ngoài |
| --- | --- | --- |
| Id tăng dần | Dòng mới luôn nằm ở cuối bảng | `/orders/1042` để lộ đơn kế tiếp và số đơn của shop |
| UUID v4 (128 bit, ngẫu nhiên) | Máy nào tự sinh cũng gần như không trùng | Dòng mới chen vào giữa, bảng càng lớn ghi càng chậm |
| UUID v7 | Mở đầu bằng thời gian nên gần như tăng dần | |

InnoDB, phần lưu trữ mặc định của MySQL, xếp các dòng trên đĩa theo khoá chính, nên thứ tự khoá ảnh hưởng tới tốc độ ghi. Thật sự cần UUID làm khoá chính thì chọn v7.

## NULL trong SQL và ràng buộc NOT NULL

**NULL nghĩa là "chưa biết". So sánh với NULL cũng ra chưa biết, và `WHERE` lặng lẽ bỏ những dòng đó.**

| Câu viết | Kết quả | Nên viết |
| --- | --- | --- |
| `phone = NULL` | Không tìm ra ai | `phone IS NULL` |
| `phone <> '0900000000'` | Bỏ qua luôn người chưa có số | |
| `NOT IN` với danh sách có một NULL | Không trả về dòng nào | `NOT EXISTS` |

NULL khác số 0 và chuỗi rỗng. Cột không ghi `NOT NULL` thì được để trống, và chỉ nên cho khi "chưa biết" có nghĩa thật, như ngày giao của đơn chưa giao.

## ALTER TABLE trên bảng lớn và metadata lock

**`ALTER TABLE` có thể chép lại cả bảng, hoặc chờ khoá và chặn mọi lệnh tới sau. Hãy đặt giới hạn trước.**

| Tình huống | Chuyện xảy ra | Cách phòng |
| --- | --- | --- |
| Thêm một cột | MySQL chỉ sửa phần mô tả bảng, xong ngay | |
| Đổi kiểu cột | Chép lại cả bảng, chặn ghi suốt lúc chép | `ALGORITHM=INSTANT`: không làm nhanh được thì báo lỗi |
| Có transaction đang mở trên bảng | `ALTER` chờ khoá phần mô tả bảng (metadata lock), lệnh tới sau chờ `ALTER` | `SET SESSION lock_wait_timeout = 5;`: chờ quá 5 giây thì báo lỗi |

Lúc deploy, code cũ và code mới chạy cạnh nhau vài phút, nên đổi tên cột phải làm nhiều bước (expand/contract):

1. Thêm cột mới, code ghi vào cả hai cột.
2. Chép dữ liệu cũ sang.
3. Chuyển code sang đọc cột mới.
4. Xoá cột cũ.

Để các lệnh này trong file SQL có đánh số, gọi là migration, cho Flyway hay Liquibase chạy theo thứ tự trên mọi máy.

Có nhiều bảng rồi thì [nối chúng lại](https://steelreed.com/posts/database-erd-join-group-by/) ở bài 2.

## Bài tập

### Bài 1: Lọc khách chưa xác minh email khi cột có NULL

Cột `email_verified TINYINT NULL` được thêm hai năm trước, 18.000 tài khoản cũ vẫn để NULL. AI viết câu dưới đây để gửi mail nhắc. Mail chỉ tới 2.400 người, đáng lẽ là 20.400. Lỗi ở đâu, dữ liệu nào làm nó lộ ra, và sửa thế nào?

```sql
SELECT id, email FROM account WHERE email_verified <> 1;
```

::::deep[Lời giải Bài 1]
`NULL <> 1` cho kết quả "chưa biết", `WHERE` không giữ, nên 18.000 dòng bị loại. Muốn thấy lỗi thì tạo ba dòng có `email_verified` là 1, 0 và NULL. Bạn chờ 2 dòng, câu trên trả về 1.

Sửa câu lệnh thành `WHERE email_verified = 0 OR email_verified IS NULL`. PostgreSQL có cách viết gọn là `IS DISTINCT FROM 1`, MySQL là `NOT (email_verified <=> 1)`.

Sửa tận gốc thì để ý NULL ở đây chỉ có nghĩa "chưa xác minh", tức là 0. Đổi các dòng cũ thành 0 theo từng lô, rồi đặt cột thành `NOT NULL DEFAULT 0`.
::::

### Bài 2: ALTER TABLE thêm cột làm treo API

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
