---
title: "Schema thay đổi theo thời gian: cột JSON, DDL online, kiểu dữ liệu và view"
description: "Thêm một cột chỉ mất 3 ms khi chạy thử, lên production thì API đứng 10 phút. Vì sao, cách chặn bằng một dòng cấu hình, và mấy quyết định đi kèm khi sửa schema đang chạy: cột thật hay JSON, kiểu cho tiền và giờ, view nào làm chậm."
date: 2026-11-18
area: database
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [json-column, online-ddl, data-types, database-view, materialized-view]
---

> Cụm bài **Data modeling**: [1. Quy trình data modeling](/posts/quy-trinh-data-modeling-va-table-template) · **2. Cột JSON, DDL online, kiểu dữ liệu và view** · [3. Case study đa ngôn ngữ, sắp xếp, lịch và báo cáo](/posts/data-modeling-case-study-da-ngon-ngu-sap-xep-lich)

:::summary
Thêm cột giờ gần như tức thì, nhưng câu `ALTER` vẫn cần khoá cả bảng trong chốc lát, và khi nó phải chờ thì mọi truy vấn tới sau cũng chờ theo. Đặt `lock_timeout` vài giây cho mọi migration rồi thử lại. Thuộc tính nào dùng để lọc, nối hay ràng buộc thì làm cột thật, thứ chỉ để hiển thị và ít dòng có thì để trong JSON.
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
Thuộc tính để **lọc, JOIN, sắp xếp, constraint** thành cột thật; thuộc tính **thưa, chỉ hiển thị** để trong JSON. Trường JSON vẫn index được khi cần.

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
- Lọc, JOIN, constraint: cột thật; thưa: JSON.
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

Chuyện của một buổi chiều:

```text
13:58  job báo cáo bắt đầu đọc bảng orders
14:00  Flyway chạy: ALTER TABLE orders ADD COLUMN note text
14:00  API bắt đầu trả 503
14:10  job báo cáo xong, API sống lại
```

Câu `ALTER` này đã chạy thử, mất 3 ms. Nó không sai chỗ nào. Mười phút kia là thời gian đứng chờ.

## Một câu chờ, cả bảng chờ theo

Thêm một cột cho phép NULL chỉ sửa phần mô tả bảng, không đụng tới dữ liệu, nên bảng to mấy cũng nhanh. Nhưng để sửa phần mô tả, nó cần một khoảnh khắc không ai đang dùng bảng. Job báo cáo đang đọc dở, nên `ALTER` đứng chờ.

Khoá được cấp theo thứ tự tới. Các câu `SELECT` của khách tới sau `ALTER` thì xếp sau nó, dù chúng với job báo cáo vốn chẳng cản gì nhau. Vài giây sau connection pool cạn. Mở `pg_stat_activity` ra sẽ thấy cả hàng dài `wait_event = relation` trên `orders`.

Gặp lúc đang xảy ra thì huỷ câu `ALTER` bằng `pg_cancel_backend`, hàng chờ chạy lại ngay. Còn để lần sau không có chuyện này, dặn nó đừng chờ lâu:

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

Sau 3 giây không lấy được khoá thì migration thất bại, chạy lại lúc khác. Deploy đỏ một lần vẫn dễ chịu hơn API đứng. Báo cáo dài thì cho chạy trên replica. Nếu `CREATE INDEX CONCURRENTLY` hỏng giữa chừng, nó để lại một index ở trạng thái `INVALID`, phải xoá rồi tạo lại.

Đổi tên hay đổi kiểu cột thì đừng làm trong một câu, vì bản code cũ vẫn đang chạy lúc deploy. Thêm cột mới, ghi vào cả hai, chép dữ liệu cũ theo từng lô, chuyển phần đọc sang, rồi mới bỏ cột cũ. Cách này tên là expand/contract.

## Cột thật hay nhét vào JSON

Ngày thêm cột còn phải chép lại cả bảng, người ta đặt sẵn `c1` tới `c6` để dành, và vài năm sau không ai nhớ `c4` là gì. Giờ thêm cột mất vài mili giây, không còn lý do đó nữa.

```mermaid
flowchart TD
  Q{"Thuộc tính dùng để?"} -->|"lọc, JOIN, sắp xếp, ràng buộc"| COL["Cột thật"]
  Q -->|"thưa, chỉ hiển thị"| J["JSON"]
  J --> IX["Index: expression index / GIN"]
  COL --> ADD["Thêm cột: INSTANT / metadata"]
  ADD -.->|"metadata lock"| ML["lock_timeout ngắn + thử lại"]
```

Mã giới thiệu, thứ bạn sẽ tìm theo và cần duy nhất, là cột thật. Màu áo của sản phẩm này, dung tích của sản phẩm kia, mỗi loại một kiểu và chỉ để hiện ra, thì để trong JSON. Thỉnh thoảng cần lọc theo một trường JSON thì đặt index lên biểu thức như trên. Khi trường đó có mặt trong hầu hết các `WHERE`, đưa nó ra thành cột.

## Tiền, giờ và số lớn

Vài kiểu dữ liệu chọn sai từ đầu thì sửa rất mệt. Tiền dùng `DECIMAL` hoặc số nguyên theo đơn vị nhỏ nhất, đừng dùng `FLOAT`, nó không ghi được chính xác 0,1. Giờ thì PostgreSQL dùng `timestamptz`. Ở MySQL, `TIMESTAMP` tự đổi theo múi giờ của connection và chỉ đi tới năm 2038, `DATETIME` thì để nguyên những gì bạn ghi. Id của bảng có thể lớn thì `BIGINT` ngay, vì đổi kiểu cột là phải ghi lại cả bảng.

## View che mất một GROUP BY

View là câu truy vấn được đặt tên, tiện để che bớt JOIN hay giữ tên cũ sau khi đổi bảng. Nó không lưu dữ liệu, trừ materialized view, loại này đọc nhanh nhưng là số của lần làm mới gần nhất.

Có một view đếm số bài của mỗi tác giả, trên 2 triệu bài. Ai đó JOIN ba tác giả vào nó, trông rất nhẹ, mà mất 65 ms, vì database đếm gần như cho mọi tác giả rồi mới lấy ba người. Viết thẳng, đếm riêng từng người bằng `LATERAL`, thì 0,05 ms. Gặp một view trong câu chậm, hãy mở định nghĩa của nó ra xem có `GROUP BY` không.

Ở PostgreSQL, view còn chạy với quyền của người tạo ra nó. Bảng có phân quyền theo dòng mà đọc qua view thì phân quyền ấy bị bỏ qua, trừ khi tạo view với `security_invoker = true`.

## Bài tập

### Bài 1: Migration "online, chạy vài ms"

AI viết migration này cho PostgreSQL 19, bảng `app_user` có 50 triệu dòng, ghi "online, không downtime, chạy vài ms". Có ba chỗ hỏng. Bạn tìm ra, nói cách chứng minh, rồi sửa.

```sql
ALTER TABLE app_user ADD COLUMN public_id uuid NOT NULL DEFAULT uuidv7();
ALTER TABLE app_user ADD COLUMN referral_code text GENERATED ALWAYS AS (data->>'referral_code');
CREATE INDEX app_user_referral_idx ON app_user (referral_code);
```

::::deep[Lời giải Bài 1]
Câu đầu ghi lại cả bảng. Mặc định là một hằng số thì PostgreSQL chỉ cần nhớ nó, còn `uuidv7()` cho mỗi dòng một giá trị khác nên phải ghi từng dòng, và khoá bảng suốt lúc đó. Một triệu dòng mất khoảng 1 giây, 50 triệu là cỡ một phút cả bảng đứng. Thêm cột cho phép NULL, đặt mặc định cho dòng mới, chép dòng cũ theo lô, rồi thêm `NOT NULL ... NOT VALID` và `VALIDATE`.

Câu thứ hai không ghi `STORED` nên cột được tính lúc đọc, không nằm trên đĩa. Câu thứ ba vì vậy báo `indexes on virtual generated columns are not supported`. Bỏ cột đó, đặt index lên biểu thức `((data->>'referral_code'))`. MySQL thì cho index cột loại này.

Câu thứ ba còn thiếu `CONCURRENTLY`, nên chặn mọi lệnh ghi trong lúc tạo. Và cả file không có `lock_timeout`.

Chứng minh bằng một bản sao 1 triệu dòng: bật `\timing`, và so `pg_relation_filenode('app_user')` trước và sau từng câu. Số này đổi nghĩa là bảng vừa bị ghi lại.
::::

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
