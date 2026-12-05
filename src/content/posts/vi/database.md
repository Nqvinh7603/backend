---
title: "Database: chọn kiểu dữ liệu, primary key, NULL và đổi schema trước khi bảng lớn"
description: "Vì sao id INT, tiền FLOAT, chuỗi utf8 hay primary key UUID v4 chọn trong 5 phút lại tốn cả đêm để sửa khi bảng đã tỉ dòng. Kiểu dữ liệu, primary key, NULL, các nhóm lệnh SQL và cách đổi schema an toàn trên MySQL 8.4 và PostgreSQL, kèm cách duyệt migration AI viết."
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
```mermaid
flowchart LR
  A["CREATE TABLE: chọn kiểu, khoá, NULL"] --> B["5 năm: 2 tỉ dòng"]
  B --> C["Đổi kiểu = chép lại cả bảng"]
  A --> D["Chọn đúng từ đầu: ALTER chỉ sửa metadata"]
```

- Kiểu cột là lời hứa khó đổi: tiền `DECIMAL`, id `BIGINT`, chuỗi `utf8mb4`, thời điểm lưu UTC.
- InnoDB: primary key là clustered index, nên ngắn và tăng dần; cần UUID thì dùng v7, tránh v4.
- NULL là "không biết": `= NULL` không bao giờ đúng, `<>` và `NOT IN` âm thầm bỏ dòng NULL.
- `ALTER TABLE` chạy INSTANT, INPLACE hoặc COPY; transaction dài giữ metadata lock vẫn treo bảng.
- Đổi tên hay tách cột khi rolling deploy: expand/contract qua Flyway hoặc Liquibase, không dùng `ddl-auto=update`.

**Đọc tiếp nếu:** bạn sắp duyệt migration AI viết, hoặc chọn kiểu id cho một bảng sẽ lớn.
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

## 1. Vấn đề

Shop chạy 5 năm, bảng `orders` khai `id INT`. Đêm khuyến mãi, id chạm 2.147.483.647, mọi INSERT mới lỗi trùng khoá. Đổi sang `BIGINT` là chép lại bảng 300 GB, chặn ghi nhiều giờ.

## 2. Ý chính

Kiểu và khoá quyết định cách dữ liệu nằm trên đĩa; đổi chúng là viết lại mọi dòng và mọi index. Mỗi cột là một lời hứa về miền giá trị, mức tăng tối đa và cách so sánh. Hứa chặt từ đầu (`NOT NULL`, `CHECK`, kiểu đủ rộng): nới lỏng rẻ hơn siết lại.

| Chọn sai | Triệu chứng | Gốc rễ |
| --- | --- | --- |
| `id INT` | INSERT lỗi ở 2.147.483.647 | `INT` có dấu chỉ 4 byte |
| Tiền `FLOAT`/`DOUBLE` | đối soát lệch vài đồng | 0.1 + 0.2 ≠ 0.3 trong số nhị phân |
| Charset `utf8` | emoji lỗi `Incorrect string value` | `utf8` của MySQL là `utf8mb3`, 3 byte mỗi ký tự |
| PK UUID v4 | INSERT chậm dần, index phình | ghi rơi ngẫu nhiên vào cây B+tree |
| Cột cho phép NULL | `<>`, `NOT IN` mất dòng | so với NULL ra UNKNOWN |

| Lựa chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `BIGINT` cho id | bảng có thể lớn, hoặc không chắc | bảng tra cứu nhỏ |
| `DECIMAL(p, s)` | tiền, số lượng cần chính xác | số đo chấp nhận sai số |
| Surrogate PK + `UNIQUE` natural key | hầu hết bảng nghiệp vụ | bảng nối N–M (PK ghép) |
| UUID v7, lưu `BINARY(16)` | id sinh ở nhiều nơi, hoặc lộ ra URL | một database, id nội bộ |
| Cho phép NULL | "chưa biết" khác "không có" | có mặc định hợp lý: `NOT NULL DEFAULT` |

## 3. Trong SQL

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
  created_at timestamptz   NOT NULL DEFAULT now()
);
```

Ngôn ngữ khác: JPA `@GeneratedValue(strategy = IDENTITY)` tắt batch insert, trên PostgreSQL nên dùng `SEQUENCE`; Node `pg` trả `numeric` dạng chuỗi.

::::deep[ALTER trên bảng lớn và expand/contract]
- MySQL 8.4 chạy `ALTER` theo ba thuật toán: **INSTANT** (sửa metadata, ví dụ thêm cột), **INPLACE** (dựng lại index, cho ghi đồng thời), **COPY** (chép lại bảng, chặn ghi; ví dụ đổi kiểu cột). Ghi rõ `ALGORITHM=INSTANT` để MySQL báo lỗi thay vì lặng lẽ COPY.
- Mọi `ALTER`, kể cả INSTANT, cần **metadata lock** độc quyền một khoảnh khắc. Transaction dài đang mở trên bảng làm `ALTER` chờ, và mọi câu sau xếp hàng sau `ALTER`.
- Bảng rất lớn: gh-ost hoặc pt-online-schema-change tạo bảng bóng rồi đổi tên.
- **Expand/contract** khi đổi tên cột: thêm cột mới, code ghi cả hai, backfill theo lô, code đọc cột mới, cuối cùng mới xoá cột cũ. Không làm trong cùng lần deploy.
- PostgreSQL: tạo index trên bảng lớn bằng `CREATE INDEX CONCURRENTLY`.
::::

## 4. Làm việc với AI

**Giao cho AI:** migration Flyway nháp, dữ liệu mẫu có ca biên (NULL, emoji, số tiền lẻ), tra thuật toán `ALTER` theo phiên bản (rồi đối chiếu tài liệu).

**Tự kiểm trong code AI viết:**

- [ ] Id của bảng có thể lớn là `BIGINT`, kể cả mọi cột foreign key trỏ vào nó.
- [ ] Tiền là `DECIMAL`/`numeric`; charset `utf8mb4`.
- [ ] Mỗi cột cho phép NULL có lý do; query trên nó không dùng `<>`/`NOT IN` bỏ quên NULL.
- [ ] `ALTER` trên bảng lớn ghi rõ `ALGORITHM` và đặt `lock_wait_timeout` ngắn.
- [ ] Đổi tên hay xoá cột theo expand/contract, không cùng lần deploy code mới.

## 5. Bài tập

### Bài 1: Duyệt câu "khách chưa xác minh email"

Cột `email_verified TINYINT NULL` thêm hai năm trước; 18.000 tài khoản cũ là NULL. AI viết câu dưới, mô tả "đơn giản, chạy đúng". Mail nhắc chỉ tới 2.400 người thay vì 20.400. Tìm lỗi, nêu dữ liệu chứng minh, sửa.

```sql
SELECT id, email FROM account WHERE email_verified <> 1;
```

::::deep[Lời giải Bài 1]
- `NULL <> 1` là UNKNOWN, và `WHERE` chỉ giữ dòng TRUE: 18.000 dòng rơi.
- Dữ liệu: ba dòng `email_verified` là 1, 0, NULL. Mong đợi 2 dòng; thực tế 1.
- Sửa query: `WHERE email_verified = 0 OR email_verified IS NULL`; MySQL viết gọn `WHERE NOT (email_verified <=> 1)`, PostgreSQL `IS DISTINCT FROM 1`.
- Sửa gốc: NULL ở đây nghĩa là "chưa xác minh". Backfill thành 0 theo lô, đổi cột thành `NOT NULL DEFAULT 0`.
::::

### Bài 2: Đọc một sự cố

14:02 chạy `ALTER TABLE orders ADD COLUMN note VARCHAR(255) NULL, ALGORITHM=INSTANT;`. Tới 14:06, p99 API từ 80 ms lên 30 giây, connection pool cạn. `SHOW PROCESSLIST`: `ALTER` ở `Waiting for table metadata lock`, 212 câu khác chờ sau nó. `innodb_trx` có một transaction mở từ 13:24, đang ngủ. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- **Chẩn đoán:** INSTANT vẫn cần metadata lock độc quyền. Transaction từ 13:24 giữ MDL shared trên `orders`, `ALTER` chờ, mọi câu mới xếp hàng sau `ALTER`.
- **15 phút:** `KILL` câu `ALTER` để hàng đợi chạy lại; tìm session của transaction 13:24 qua `trx_mysql_thread_id` rồi `KILL` nếu bị bỏ quên. Chạy lại với `SET SESSION lock_wait_timeout = 5;`.
- **Sửa gốc:** tìm nơi mở transaction dài (job báo cáo, `@Transactional` gọi HTTP ở giữa). Pipeline migration kiểm `innodb_trx` trước khi chạy và đặt `lock_wait_timeout` ngắn mặc định.
::::

## Tóm tắt

- Tiền `DECIMAL`, id `BIGINT`, chuỗi `utf8mb4`, thời điểm lưu UTC.
- PK InnoDB ngắn và tăng dần; cần UUID thì v7.
- NULL là "không biết": `<>` và `NOT IN` bỏ dòng NULL.
- `ALTER` nào cũng cần metadata lock; đặt `lock_wait_timeout` ngắn.
- Đổi schema khi rolling deploy: expand/contract qua migration.

Đọc thêm: [ERD, JOIN, GROUP BY](/posts/database-erd-join-group-by).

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
