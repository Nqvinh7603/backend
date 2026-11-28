---
title: "Schema thay đổi theo thời gian: cột JSON, DDL online, kiểu dữ liệu và view"
description: "Vì sao cột dự phòng c1..c6 đã lỗi thời, thêm cột và index không downtime trên MySQL 8.4/9.7 và PostgreSQL 18, index trường JSON (và vì sao cột sinh VIRTUAL của PostgreSQL 18 không index được), chọn kiểu chuỗi, số, tiền, thời gian, view MERGE, TEMPTABLE, materialized cùng các bẫy hiệu năng và bảo mật, kèm số đo thật và cách duyệt migration do AI viết."
date: 2026-11-18
area: database
level: senior
kind: concept
series: backend-advanced
tags: [json-column, online-ddl, data-types, database-view, materialized-view]
---

> Cụm bài **Data modeling**: [1. Quy trình data modeling](/posts/quy-trinh-data-modeling-va-table-template) · **2. Cột JSON, DDL online, kiểu dữ liệu và view** · [3. Case study đa ngôn ngữ, sắp xếp, lịch và báo cáo](/posts/data-modeling-case-study-da-ngon-ngu-sap-xep-lich)

:::summary
```mermaid
flowchart TD
  Q{"Thuộc tính dùng để?"} -->|"lọc, JOIN, sắp xếp, ràng buộc"| COL["Cột thật"]
  Q -->|"thưa, chỉ hiển thị"| J["JSON"]
  J --> IX["Index: expression index / GIN"]
  COL --> ADD["Thêm cột: INSTANT / metadata"]
  ADD -.->|"metadata lock"| ML["lock_timeout ngắn + thử lại"]
```

- Cột dự phòng `c1..c6` là anti-pattern: thêm cột thật giờ chỉ tốn vài ms trên MySQL 8+ và PostgreSQL 11+.
- Lọc, JOIN, sắp xếp, ràng buộc → cột thật; thuộc tính thưa, chỉ hiển thị → JSON, index được khi cần.
- ALTER "online" vẫn cần **metadata lock**; một transaction dài làm cả bảng đứng. Đặt `lock_timeout` ngắn rồi thử lại.
- Tiền: `DECIMAL` hoặc số nguyên, không `FLOAT`; MySQL `TIMESTAMP` đổi theo `time_zone` và dừng ở 2038.
- JOIN vào view có `GROUP BY` thì view bị tính toàn bộ trước.

**Đọc tiếp nếu:** bạn sắp viết migration cho bảng lớn, đang cân nhắc cột JSON, hoặc duyệt migration do AI sinh.
:::

::::sheet
### Bỏ cột dự phòng c1..c6
Cột JSON và cột dự phòng là lời giải cho giới hạn của **MySQL cũ**. Giờ thêm cột thật gần như miễn phí, nên cứ thêm qua migration.

| Thao tác (1 triệu dòng) | Thời gian |
| --- | --- |
| MySQL 8 `ADD COLUMN`, `INSTANT` | ~3 ms |
| MySQL `ADD COLUMN`, `COPY` (cách cũ) | 3,56 s |
| PostgreSQL 11+ thêm cột default hằng | 1–3 ms |

### Cột thật hay JSON
Thuộc tính để **lọc, JOIN, sắp xếp, ràng buộc** thành cột thật; thuộc tính **thưa, chỉ hiển thị** để trong JSON. Trường JSON vẫn index được khi cần.

```sql
-- MySQL 8: generated column + index thường
ALTER TABLE app_user
  ADD COLUMN referral_code VARCHAR(20)
  GENERATED ALWAYS AS
    (data->>'$.referral_code') VIRTUAL,
  ADD INDEX idx_referral (referral_code);
-- PostgreSQL: expression index hoặc GIN
CREATE INDEX ON app_user ((data->>'referral_code'));
```

### ALTER online vẫn có thể tắc
ALTER "online" vẫn cần **metadata lock** độc quyền một chốc ở đầu và cuối. Một **transaction dài** đang chạm bảng làm ALTER chờ, và mọi truy vấn mới xếp hàng sau nó.

```mermaid
flowchart TD
  T["Báo cáo 10 phút đang đọc bảng"] --> A["ALTER chờ metadata lock"]
  A --> Q["Truy vấn mới xếp hàng sau ALTER"]
  Q --> X["Cả bảng đứng im"]
  A -.->|phòng| L["lock_timeout 3 s, thử lại"]
```

### Chọn kiểu dữ liệu
**Nhỏ hơn** thường tốt hơn, **đơn giản** là tốt, tránh NULL nếu được nhưng không bịa giá trị giả.

- Tiền: `DECIMAL` hoặc số nguyên đơn vị nhỏ nhất, không `FLOAT`
- MySQL: `TIMESTAMP` đổi theo `time_zone`, dừng ở 2038
- `INT(1)` = `INT(11)`: chỉ là độ rộng hiển thị
- Id có thể lớn: `BIGINT` ngay từ đầu

### View: công thức, không phải món ăn
**View** chỉ lưu câu truy vấn. Nhanh khi database gộp được vào truy vấn của bạn, chậm bất ngờ khi phải **tính toàn bộ view** trước.

- View có `GROUP BY` bị JOIN: 65 ms, viết thẳng 0,05 ms
- PostgreSQL: view mặc định chạy với quyền chủ view
- Kiểm quyền người gọi: `security_invoker`
- Materialized view: nhanh nhưng có thể cũ

### Ghi nhớ
- Cột dự phòng `c1..c6` là anti-pattern.
- Lọc, JOIN, ràng buộc: cột thật; thưa: JSON.
- Migration đặt `lock_timeout` ngắn và thử lại.
- Tiền không bao giờ dùng `FLOAT`/`DOUBLE`.
### Điểm phỏng vấn
- Vì sao không lưu tiền bằng FLOAT? → Nhị phân không biểu diễn chính xác 0,1.
- ALTER online vẫn tắc vì sao? → Chờ metadata lock sau transaction dài.
- View có lưu dữ liệu không? → Không, chỉ lưu câu truy vấn.
### Lỗi thường gặp
- JOIN vào view có `GROUP BY` rồi thắc mắc truy vấn chậm.
- Tưởng `DATETIME` của MySQL đổi theo múi giờ; đó là `TIMESTAMP`.
- Cấp quyền trên view để phân quyền, quên view chạy với quyền chủ.
::::

## 1. Vấn đề

Migration thêm một cột nullable vào bảng `orders` chỉ mất **3 ms** khi chạy thử. Trên production, nó đứng chờ sau một báo cáo 10 phút; mọi `SELECT` mới xếp hàng sau nó, API trả 503 suốt **10 phút**. Câu `ALTER` không sai, chỉ thiếu một dòng `lock_timeout`.

## 2. Ý chính

Dữ liệu sống lâu hơn code. Mỗi quyết định về cột, kiểu và view là lời hứa với hàng triệu dòng đã ghi và mọi phiên bản ứng dụng đang chạy cùng lúc. Vì vậy đổi schema trên bảng lớn đi theo **expand/contract**: thêm cột mới, ghi kép, backfill theo batch, chuyển đọc, cuối cùng mới bỏ cột cũ.

| Lựa chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Cột thật | lọc, JOIN, sắp xếp, cần `NOT NULL`, `CHECK`, FK | thuộc tính khác nhau theo từng loại bản ghi |
| JSON | thưa, khác theo loại bản ghi, chỉ hiển thị | trường có trong mọi `WHERE` |
| Expression index / GIN trên JSON | thỉnh thoảng lọc theo một trường JSON | trường đã là điều kiện chính: nâng thành cột |
| View | đơn giản hoá truy vấn, tương thích ngược khi đổi tên | che một `GROUP BY` rồi JOIN vào nó |
| Materialized view | báo cáo chấp nhận trễ | số dư, tồn kho |

### 2.1 ALTER "online" khoá gì?

Thêm cột nullable giờ chỉ sửa metadata (MySQL `INSTANT`, PostgreSQL 11+). Nhưng đầu và cuối mỗi `ALTER` vẫn cần khoá độc quyền ngắn. Nếu một transaction dài đang đọc bảng, `ALTER` xếp hàng chờ nó, và **mọi truy vấn mới xếp hàng sau `ALTER`**.

Hai thứ còn ghi lại cả bảng: `ADD COLUMN` với default volatile (`now()` trên MySQL cũ, `gen_random_uuid()`), và đổi kiểu cột. Tiền dùng `DECIMAL` hoặc số nguyên vì `FLOAT` lưu cơ số 2, lệch 0,01.

## 3. Trong SQL

Mọi migration: chờ khoá tối đa vài giây rồi thất bại, để tool thử lại.

```sql
SET lock_timeout = '3s';                     -- PostgreSQL
-- SET SESSION lock_wait_timeout = 3;        -- MySQL

ALTER TABLE orders ADD COLUMN note text;     -- chỉ sửa metadata, vài ms

-- Index không chặn ghi; không chạy được trong transaction: migration riêng
CREATE INDEX CONCURRENTLY orders_note_idx ON orders (note);

-- Index một trường JSON mà không thêm cột
CREATE INDEX CONCURRENTLY app_user_referral_idx ON app_user ((data->>'referral_code'));

-- PostgreSQL 18: NOT NULL không khoá lâu, kiểm tra sau
ALTER TABLE orders ADD CONSTRAINT note_nn NOT NULL note NOT VALID;
ALTER TABLE orders VALIDATE CONSTRAINT note_nn;
```

Từ Java, Flyway hoặc Liquibase chạy các câu này. Go (golang-migrate) hay Node.js (Prisma, Knex) gặp đúng các khoá này, vì đây là việc của database.

::::deep[Kiểu dữ liệu và view: những bẫy đáng nhớ]
- **Số nguyên**: kiểu nhỏ nhất đủ chứa; id có thể lớn thì `BIGINT` từ đầu. `INT(11)` chỉ là độ rộng hiển thị.
- **Thời gian MySQL**: `TIMESTAMP` lưu UTC và đổi theo `time_zone` của session, giới hạn tới năm 2038; `DATETIME` không đổi. PostgreSQL dùng `timestamptz`.
- **NULL**: tránh nếu có giá trị mặc định có nghĩa, nhưng đừng bịa giá trị giả (`'1970-01-01'`, `-1`).
- **View MERGE và TEMPTABLE** (MySQL): view có `GROUP BY`, `DISTINCT`, `LIMIT`, `UNION` bị tính vào bảng tạm trước. JOIN 3 tác giả vào view đếm bài viết trên 2 triệu bài có thể tổng hợp gần như cả bảng; `CROSS JOIN LATERAL` đếm riêng từng tác giả qua index.
- **Quyền**: view PostgreSQL mặc định chạy với quyền **chủ view**; bật `security_invoker = true` (PostgreSQL 15+) để row-level security áp theo người gọi.
- **Generated column** trên PostgreSQL 18 mặc định là virtual và không index được; ghi `STORED` (ghi lại bảng) hoặc dùng expression index.
::::

## 4. Làm việc với AI

AI viết migration đúng cú pháp rất nhanh, nhưng không biết bảng của bạn có bao nhiêu dòng hay ai đang giữ transaction dài.

**Giao cho AI:** bản nháp migration theo expand/contract, script backfill theo batch, liệt kê view có `GROUP BY` bị JOIN.

**Tự kiểm trong code AI viết:**

- [ ] Mỗi migration đặt `lock_timeout` khoảng 3 giây.
- [ ] `ADD COLUMN` không có default volatile trên bảng lớn.
- [ ] Index PostgreSQL dùng `CONCURRENTLY`, ngoài transaction.
- [ ] Không có `FLOAT`/`DOUBLE` cho tiền.
- [ ] Đổi tên hay đổi kiểu cột đi qua expand/contract, không một câu `RENAME`.

## 5. Bài tập

### Bài 1: Duyệt migration "online"

AI sinh migration cho PostgreSQL 18, mô tả "online, không downtime, chạy vài ms", cho bảng `app_user` 50 triệu dòng. Tìm ba lỗi, nêu cách chứng minh, sửa.

```sql
ALTER TABLE app_user ADD COLUMN public_id uuid NOT NULL DEFAULT uuidv7();
ALTER TABLE app_user ADD COLUMN referral_code text GENERATED ALWAYS AS (data->>'referral_code');
CREATE INDEX app_user_referral_idx ON app_user (referral_code);
```

::::deep[Lời giải Bài 1]
1. `DEFAULT uuidv7()` là hàm volatile: PostgreSQL ghi lại cả bảng dưới `ACCESS EXCLUSIVE` (1 triệu dòng đã mất khoảng 1 giây; 50 triệu là cả phút bảng đứng). Sửa: thêm cột nullable, đặt default cho dòng mới, backfill theo batch, rồi `NOT NULL ... NOT VALID` và `VALIDATE`.
2. Cột sinh không ghi `STORED` nên là virtual; `CREATE INDEX` sau đó báo `indexes on virtual generated columns are not supported`. Sửa: bỏ cột sinh, dùng expression index `((data->>'referral_code'))`.
3. `CREATE INDEX` thiếu `CONCURRENTLY` nên chặn ghi suốt lúc tạo; cả file thiếu `SET lock_timeout`.

Chứng minh: chạy từng câu trên bản sao 1 triệu dòng với `\timing`, và ở phiên khác xem `pg_locks` để thấy khoá đang giữ.
::::

### Bài 2: Đọc sự cố API 503 sau migration

Lúc 14:00 Flyway chạy `ALTER TABLE orders ADD COLUMN note text`. Từ 14:00 tới 14:10 API trả 503, `pg_stat_activity` đầy `wait_event = relation` trên `orders`. Có một job báo cáo bắt đầu 13:58, `state = active`, đang đọc `orders`. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- **Chẩn đoán:** `ALTER` cần khoá độc quyền ngắn nhưng phải chờ job báo cáo (giữ khoá chia sẻ). Mọi truy vấn mới xếp hàng sau `ALTER`: cả bảng đứng dù câu lệnh chỉ cần vài ms.
- **15 phút:** huỷ phiên `ALTER` (`pg_cancel_backend`); truy vấn chạy lại ngay. Chạy lại migration khi job xong.
- **Sửa gốc:** `SET lock_timeout = '3s'` ở đầu mọi migration để `ALTER` bỏ cuộc thay vì treo cả bảng, kèm retry; chạy báo cáo dài trên replica; đặt `statement_timeout` cho phiên báo cáo.
::::

## Tóm tắt

- Cột thật cho thứ lọc, JOIN, ràng buộc; JSON cho thuộc tính thưa, chỉ hiển thị.
- Thêm cột giờ gần như tức thì; khoá ngắn ở đầu và cuối vẫn có thể treo cả bảng.
- Mọi migration đặt `lock_timeout`; index dùng `CONCURRENTLY`.
- Tiền dùng `DECIMAL` hoặc số nguyên.
- JOIN vào view có `GROUP BY` thì view bị tính toàn bộ.

Đọc thêm: [Phần 3: Case study đa ngôn ngữ, sắp xếp, lịch và báo cáo](/posts/data-modeling-case-study-da-ngon-ngu-sap-xep-lich).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| generated column | /ˈdʒenəreɪtɪd ˈkɑːləm/ | cột tính từ biểu thức | "A virtual generated column lets us index a JSON path in MySQL." |
| metadata lock | /ˈmetədeɪtə lɑːk/ | khoá định nghĩa bảng | "The online ALTER still needs a brief metadata lock, so a long transaction can stall it." |
| display width | /dɪˈspleɪ wɪdθ/ | độ rộng hiển thị | "INT(11) is just a display width; it doesn't change the range." |
| materialized view | /məˈtɪriəlaɪzd vjuː/ | view lưu sẵn kết quả | "A materialized view is fine for reports that can be an hour stale." |
| derived table | /dɪˈraɪvd ˈteɪbl/ | bảng dẫn xuất (subquery trong FROM) | "The view was materialized as a derived table, so the join scanned everything." |
| security invoker | /sɪˈkjʊrəti ɪnˈvoʊkər/ | kiểm quyền theo người gọi | "With security_invoker the view checks the caller's privileges, not the owner's." |
| online DDL | /ˈɒnlaɪn diː diː el/ | đổi schema không khoá ghi | "Adding the index was online DDL, so writes kept flowing." |
| backfill | /ˈbækfɪl/ | điền dữ liệu cho cột mới | "We backfilled the new column in batches of five thousand rows." |
| floating point | /ˈfloʊtɪŋ pɔɪnt/ | số thực dấu phẩy động | "Floating point can't represent 0.1 exactly, so money goes into DECIMAL." |
| sparse attribute | /spɑːrs ˈætrɪbjuːt/ | thuộc tính thưa, ít dòng có | "Sparse attributes go into the JSON column; filters get real columns." |
