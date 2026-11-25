---
title: "Schema thay đổi theo thời gian: cột JSON, DDL online, kiểu dữ liệu và view"
description: "Vì sao cột dự phòng c1..c6 đã lỗi thời, thêm cột và index không downtime trên MySQL 8.4 và PostgreSQL 16, index trường JSON, chọn kiểu chuỗi, số, tiền, thời gian, và view MERGE, TEMPTABLE, materialized cùng các bẫy hiệu năng và bảo mật, kèm số đo thật."
date: 2026-11-18
area: database
level: senior
kind: concept
series: backend-advanced
tags: [json-column, online-ddl, data-types, database-view, materialized-view]
---

> Cụm bài **Data modeling**: [1. Quy trình data modeling](/posts/quy-trinh-data-modeling-va-table-template) · **2. Cột JSON, DDL online, kiểu dữ liệu và view** · [3. Case study đa ngôn ngữ, sắp xếp, lịch và báo cáo](/posts/data-modeling-case-study-da-ngon-ngu-sap-xep-lich)

Schema không đứng yên: thuộc tính mới mỗi sprint, bảng lên trăm triệu dòng, view mọc ra "cho gọn". Bài này giúp chọn JSON hay cột thật, đổi schema không downtime, chọn kiểu dữ liệu và dùng view đúng chỗ; số đo trên MySQL 8.4 và PostgreSQL 16 (Docker, Apple Silicon, chỉ nên đọc như tỉ lệ). Nên đọc trước [phần 1](/posts/quy-trinh-data-modeling-va-table-template) (cột `data` JSON) và [bài database cơ bản](/posts/database) (ba thuật toán ALTER).

:::summary
- Cột dự phòng `c1..c6` là anti-pattern: thêm cột thật giờ chỉ tốn vài ms.
- Trường JSON index được: generated column (MySQL), expression index hoặc GIN (PostgreSQL).
- Lọc, JOIN, sắp xếp, ràng buộc → cột thật; thuộc tính thưa, chỉ hiển thị → JSON.
- ALTER "online" vẫn cần metadata lock; transaction dài làm cả bảng đứng. Đặt `lock_timeout` ngắn.
- Tiền: `DECIMAL` hoặc số nguyên, không `FLOAT`/`DOUBLE`. MySQL: `TIMESTAMP` đổi theo `time_zone`, dừng ở 2038.
- Bẫy số 1: JOIN vào view có `GROUP BY` thì view bị tính toàn bộ (65 ms so với 0,05 ms).
- View PostgreSQL chạy với quyền chủ view; `security_invoker` kiểm quyền người gọi.

**Hình dung:** view là công thức nấu ăn, mỗi lần gọi là nấu lại; materialized view là món nấu sẵn trong tủ, nhanh nhưng có thể nguội.
:::

**Sơ đồ tóm tắt:**

```mermaid
flowchart TD
  Q{Thuộc tính dùng để?} -->|"lọc, JOIN, sắp xếp, ràng buộc"| COL[Cột thật]
  Q -->|"thưa, chỉ hiển thị"| J[JSON]
  J --> IX["Index: generated column / GIN"]
  COL --> ADD["Thêm cột: INSTANT / metadata"]
  ADD -.->|"metadata lock"| ML["lock_timeout ngắn + thử lại"]
  M["Tiền: DECIMAL, không FLOAT"]
  V[View] --> VG["GROUP BY bị JOIN: tính hết"]
  V --> SI[security_invoker]
  V -.-> MV["Materialized view: nhanh, có thể cũ"]
```

::::sheet
### Bỏ cột dự phòng c1..c6
Cột JSON và cột dự phòng là lời giải cho giới hạn của **MySQL cũ**. Giờ thêm cột thật gần như miễn phí, nên cứ thêm qua migration.

| Thao tác (1 triệu dòng) | Thời gian |
| --- | --- |
| MySQL 8 `ADD COLUMN`, `INSTANT` | ~3 ms |
| MySQL `ADD COLUMN`, `COPY` (cách cũ) | 3,56 s |
| PostgreSQL 11+ thêm cột default hằng | 0,8 ms |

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


## 1. Mở rộng schema: cột JSON, cột dự phòng và DDL online

**Ý chính:** cột JSON và cột dự phòng sinh ra vì giới hạn của MySQL cũ, giờ đã hết; cứ `ALTER` thêm cột thật qua migration.

| Vấn đề của MySQL cũ | Giải pháp cũ | Hiện nay |
| --- | --- | --- |
| Thêm cột khoá cả bảng | cột `data JSON` | `INSTANT` (MySQL 8), sửa metadata (PG 11+) |
| Không index được biểu thức JSON | cột dự phòng `c1 VARCHAR(200)`, `c2`, …, `c6 INT` | generated column, expression index, GIN |
| Trước MySQL 5.6, thêm index khoá bảng | `pt-online-schema-change` | Online DDL `INPLACE, LOCK=NONE` (từ 5.6) |

1 triệu dòng: `INSTANT` 3,6 ms, `COPY` 3,56 s (chép lại cả bảng).

::::deep[Bảng đo ALTER trên MySQL 8.4 và PostgreSQL 16 (1 triệu dòng)]
| Thao tác (MySQL 8.4, 1 triệu dòng) | Thời gian |
| --- | --- |
| `ADD COLUMN nickname VARCHAR(50) NULL, ALGORITHM=INSTANT` | 3,6 ms |
| `ADD COLUMN loyalty_tier TINYINT NOT NULL DEFAULT 0, ALGORITHM=INSTANT` | 2,6 ms |
| `ADD INDEX (name), ALGORITHM=INPLACE, LOCK=NONE` | 0,72 s, không chặn ghi |
| `MODIFY name VARCHAR(200)` từ `VARCHAR(100)`, `INPLACE` | 1,2 ms (INSTANT bị từ chối) |
| `ADD COLUMN c1 VARCHAR(10), ALGORITHM=COPY` (cách cũ) | 3,56 s, chép lại cả bảng |

| Thao tác (PostgreSQL 16, 1 triệu dòng) | Thời gian |
| --- | --- |
| `ADD COLUMN loyalty_tier smallint NOT NULL DEFAULT 0` | 0,8 ms (chỉ sửa metadata, từ PG 11) |
| `ADD COLUMN signup_token uuid NOT NULL DEFAULT gen_random_uuid()` | 1,0 s (default "volatile" nên phải ghi lại cả bảng) |

`pt-online-schema-change` làm theo bốn bước: tạo bảng mới, chép dần dữ liệu, dùng trigger đồng bộ thay đổi, rồi đổi tên.
::::

Index trường JSON: **generated column** (cột tự tính từ biểu thức), **expression index** (index thẳng biểu thức), **GIN** (index ngược, tra "JSON có chứa khoá/giá trị này không").

```sql
-- MySQL 8: generated column ảo + index thường
ALTER TABLE app_user
  ADD COLUMN referral_code VARCHAR(20)
      GENERATED ALWAYS AS (data->>'$.referral_code') VIRTUAL,
  ADD INDEX idx_referral (referral_code);
-- Truy vấn viết theo biểu thức gốc vẫn dùng được index:
EXPLAIN SELECT user_id FROM app_user WHERE data->>'$.referral_code' = 'R4242';
-- type: ref, key: idx_referral, rows: 1  (trước đó: type ALL, rows 992.791)

-- MySQL 8.0.17+: multi-valued index cho mảng trong JSON
ALTER TABLE app_user ADD INDEX idx_tags ((CAST(data->'$.tags' AS CHAR(20) ARRAY)));
SELECT COUNT(*) FROM app_user WHERE 't13' MEMBER OF (data->'$.tags');  -- key: idx_tags

-- PostgreSQL: expression index cho một khoá, GIN cho truy vấn chứa
CREATE INDEX app_user_referral_idx ON app_user ((data->>'referral_code'));   -- 21 MB
CREATE INDEX app_user_data_gin ON app_user USING gin (data jsonb_path_ops);  -- 37 MB
SELECT count(*) FROM app_user WHERE data @> '{"tags":["t13"]}';              -- 23 ms, 20.000 dòng
```

:::pitfall[Cột dự phòng c1..c6 tạo sẵn là anti-pattern với database hiện đại]{level=mid}
MySQL 8.0.29+ thêm cột ở mọi vị trí bằng `ALGORITHM=INSTANT`, PostgreSQL 11+ trong 0,8 ms. Cột dự phòng để lại tên vô nghĩa, kiểu đoán sai, không ai dám xoá; hãy thêm cột thật qua migration (Flyway, Liquibase).
:::

:::tradeoff[Thuộc tính mới vào cột JSON hay thành cột thật]{level=senior}
| Chọn | Khi nào |
| --- | --- |
| Cột thật | Lọc, JOIN, sắp xếp, cần ràng buộc (`NOT NULL`, `CHECK`, FK), có ở hầu hết dòng |
| JSON | Thưa, khác theo loại bản ghi (metadata theo kênh bán, cấu hình theo tenant), chỉ hiển thị |
| Vùng giữa | Thỉnh thoảng lọc: generated column/expression index; lọc chính thì nâng thành cột thật |
:::

::::deep[Vì sao cột thật, và công cụ online DDL]
- Cột thật: database biết kiểu, có thống kê chính xác cho planner, lưu gọn hơn.
- Quá tay khi `data->>'...'` đầy `WHERE` và mỗi dòng một cấu trúc: cần JSON Schema ở ứng dụng hoặc `CHECK (jsonb_typeof(...))`.
- Câu hay gặp "tận dụng JSON nếu có thể" nên sửa thành "tận dụng JSON cho phần thưa và ít truy vấn".
- **Online DDL** (đổi schema mà vẫn cho đọc ghi) lo việc thêm index; PostgreSQL dùng `CREATE INDEX CONCURRENTLY`.
- `pt-online-schema-change` (dùng trigger) và `gh-ost` (đọc binlog, không trigger) vẫn hữu ích khi thao tác chỉ chạy được bằng `COPY` hoặc cần điều tiết tốc độ.
- Ba thuật toán ALTER và expand/contract có ở [bài database cơ bản](/posts/database).
::::

:::pitfall[ALTER "online" vẫn có thể làm tắc cả bảng vì metadata lock]{level=senior}
Cả `INSTANT` lẫn `INPLACE, LOCK=NONE` cần exclusive **metadata lock** (khoá định nghĩa bảng) một chốc ở đầu và cuối. Transaction dài (báo cáo 10 phút, phiên quên commit) làm ALTER chờ, truy vấn mới xếp hàng sau; PostgreSQL tương tự với `ACCESS EXCLUSIVE`.

Phòng: đặt `lock_wait_timeout` (MySQL) hoặc `lock_timeout` (PostgreSQL) khoảng 3 giây rồi thử lại; kiểm tra transaction dài trước.
:::

## 2. Chọn kiểu dữ liệu

**Ý chính:** nhỏ hơn thường tốt hơn, đơn giản là tốt, tránh NULL nếu được; nhưng để ý múi giờ của `TIMESTAMP` và đừng bịa giá trị giả.

| Nhóm | Chọn gì | Lưu ý |
| --- | --- | --- |
| Chuỗi | `VARCHAR` cho chuỗi ngắn; `TEXT` cho log, bình luận | theo độ dài và cách truy vấn |
| Số nguyên | kiểu nhỏ nhất đủ chứa; id có thể lớn thì `BIGINT` từ đầu | `INT(1)` = `INT(11)`, chỉ là độ rộng hiển thị |
| Tiền | `DECIMAL(p, s)` hoặc số nguyên đơn vị nhỏ nhất | không `FLOAT`/`DOUBLE` |
| Thời gian | lưu UTC, có phần lẻ giây | `TIMESTAMP` của MySQL dừng ở 2038 |
| NULL | `NOT NULL` + default cho cột luôn có giá trị | chưa biết thì để `NULL` |

::::deep[Chi tiết chuỗi và số nguyên trên MySQL và PostgreSQL]
**Chuỗi trong MySQL.** `VARCHAR` chỉ dùng số byte cần thiết cộng 1–2 byte độ dài. `TEXT`/`BLOB` có thể được InnoDB đưa ra trang lưu riêng, không index được toàn bộ độ dài (chỉ index prefix) và không dùng index để sắp xếp.

**Chuỗi trong PostgreSQL** khác hẳn: `varchar(n)` và `text` lưu giống nhau. Giá trị dài hơn khoảng 2 KB được nén và đẩy ra bảng **TOAST** (bảng phụ chứa giá trị lớn) tự động; `varchar(n)` chỉ thêm ràng buộc độ dài.

**Số nguyên.** Đổi kiểu khoá chính sau này là migrate cả bảng và mọi bảng tham chiếu, nên chọn `BIGINT` sớm. MySQL 8.4 cảnh báo `Integer display width is deprecated` khi tạo bảng, bỏ độ rộng khỏi định nghĩa, và `INT(1)` vẫn lưu được 123456789.
::::

**Tiền.** `FLOAT`/`DOUBLE` (IEEE 754) lưu ở cơ số 2, nên 0,1 không chính xác (JDK 21):

```java
double d = 0;
BigDecimal b = BigDecimal.ZERO;
for (int i = 0; i < 10; i++) {
    d += 0.10;
    b = b.add(new BigDecimal("0.10"));
}
// d = 0.9999999999999999, d == 1.0 -> false
// b = 1.00, so với 1.00 -> true
new BigDecimal(0.1);      // 0.1000000000000000055511151231257827021181583404541015625
BigDecimal.valueOf(0.1);  // 0.1
new BigDecimal("100.00").divide(new BigDecimal("3"), 2, RoundingMode.HALF_EVEN); // 33.33, nhân 3 = 99.99
```

Dùng `DECIMAL` hoặc số nguyên như schema [đặt vé máy bay](/posts/dat-ve-may-bay-booking-ledger-lich-su), và chọn chỗ cho phần dư khi chia (100,00 chia 3 thì một người trả 33,34).

:::pitfall[Trong MySQL, TIMESTAMP mới là kiểu phụ thuộc time_zone, không phải DATETIME]{level=mid}
`TIMESTAMP` đổi từ `time_zone` của phiên sang UTC khi ghi và đổi ngược khi đọc; `DATETIME` lưu nguyên. Ghi `'2026-11-18 09:00:00'` với `time_zone = '+07:00'`, đọc với `'+00:00'`: `TIMESTAMP` trả `02:00`, `DATETIME` vẫn `09:00`.

`TIMESTAMP` dừng ở 2038 (`'2038-01-19 03:14:08'` UTC lỗi 1292): đừng dùng cho hợp đồng, trả góp, bảo hành.
:::

::::deep[Thời gian và NULL: chi tiết]
- Chuỗi: tiêu chí là độ dài và cách truy vấn, không phải tần suất cập nhật như hay được nói.
- Nhiều bảng so sánh `TIMESTAMP` và `DATETIME` của MySQL đảo ngược phần múi giờ, hay ghi `DATETIME` "phụ thuộc time zone".
- Dung lượng từ MySQL 5.6.4: `DATETIME` 5 byte, `TIMESTAMP` 4 byte, cộng 0–3 byte cho phần lẻ giây.
- Nên lưu phần lẻ giây (`TIMESTAMP(3)`), lưu thêm múi giờ khi thời điểm gắn với địa phương (giờ hẹn khám, giờ cất cánh), cho JVM, OS, database cùng chạy UTC.
- `timestamptz`, `Instant` và DST: [ngày giờ trong backend](/posts/datetime-timezone-cho-backend), [lưu ngày giờ trong database và JSON](/posts/luu-ngay-gio-trong-database-va-json).
- High Performance MySQL khuyên tránh cột nullable vì làm index, thống kê, so sánh phức tạp hơn.
::::

**NULL.** Đừng bịa giá trị giả (`'1970-01-01'`, `-1`, chuỗi rỗng): đếm, trung bình sẽ âm thầm sai. `paid_at` của đơn chưa trả nên là `NULL`.

## 3. View: tiện nhưng dễ gây hiểu lầm

**Ý chính:** view chỉ lưu câu truy vấn; nhanh khi được gộp vào truy vấn của bạn, chậm khi phải tính toàn bộ trước.

MySQL chạy view theo hai thuật toán:

| Thuật toán | Cách chạy | Khi nào |
| --- | --- | --- |
| **MERGE** | Gộp câu của bạn với view, chạy thẳng trên bảng gốc, dùng được index | Mặc định khi được |
| **TEMPTABLE** | Tính view vào bảng tạm rồi mới chạy câu của bạn | Bắt buộc khi có `GROUP BY`, `DISTINCT`, hàm tổng hợp, `LIMIT`, `UNION` |

Ép `ALGORITHM=MERGE` chỉ nhận cảnh báo 1354. Từ MySQL 8.0.22, điều kiện trên cột nhóm được đẩy vào view, qua JOIN thì không.

::::deep[Thí nghiệm view trên MySQL 8.4 và PostgreSQL 16]
Ví dụ view đơn giản: `CREATE VIEW simple_bookings AS SELECT book_ref, date(book_date), total_amount FROM bookings`.

MySQL 8.4, bảng `click` 500.000 dòng, view `v_click_count` (`GROUP BY user_id`):

| Truy vấn | Kết quả |
| --- | --- |
| View đơn giản `SELECT * FROM v_click_simple WHERE user_id = 42` | MERGE: `ref` trên `idx_user`, 25 dòng |
| `SELECT * FROM v_click_count WHERE user_id = 42` | Bảng dẫn xuất, nhưng điều kiện được đẩy vào trong: `ref` trên `idx_user`, 25 dòng |
| JOIN `app_user` (3 user) với `v_click_count` | **Materialize toàn bộ view**: quét 500.000 dòng, gom 20.000 nhóm, 65 ms |
| Cùng truy vấn viết thẳng trên bảng `click` | Lookup index cho 3 user, 0,05 ms |

**Bảng dẫn xuất** (derived table) là kết quả trung gian của một subquery trong `FROM`. PostgreSQL 16 cũng vậy: lọc trực tiếp trên view 0,06 ms, JOIN với dải `author_id` cao thì phải tổng hợp 1,8 triệu dòng, 242 ms.

Sách cũ nói TEMPTABLE thì "mất index"; điều đó không còn đúng hoàn toàn từ 8.0.22.

:::til[Từ MySQL 8.0.22, điều kiện lọc được đẩy vào trong view có GROUP BY]{level=senior}
Từ MySQL 8.0.22, optimizer có **derived condition pushdown**. Với view `v_click_count` (`GROUP BY user_id`) trên 500.000 dòng, `SELECT * FROM v_click_count WHERE user_id = 42` vẫn chạy `ref` trên `idx_user` và chỉ đọc 25 dòng, vì điều kiện trên cột nhóm được áp trước khi tổng hợp.

Điều kiện trên cột tổng hợp (`cnt > 30`) hay điều kiện đến từ JOIN thì không được đẩy. Bật tắt bằng `optimizer_switch='derived_condition_pushdown=on'`.
:::
::::

:::pitfall[View có GROUP BY bị JOIN vào sẽ được tính toàn bộ trước khi lọc]{level=senior}
Điều kiện qua JOIN không được đẩy vào, database tính hết view rồi mới ghép: MySQL 8.4 mất 65 ms (gom 20.000 nhóm) so với 0,05 ms viết thẳng; PostgreSQL 16 với 2 triệu bài viết 242 ms so với 0,06 ms. Luôn xem `EXPLAIN`, nhất là view lồng view.
:::

**Materialized view** lưu sẵn kết quả, phải refresh để cập nhật. MySQL không có; PostgreSQL có:

```sql
CREATE MATERIALIZED VIEW mv_post_count AS
SELECT author_id, count(*) AS cnt FROM post GROUP BY author_id;

REFRESH MATERIALIZED VIEW CONCURRENTLY mv_post_count;
-- ERROR: cannot refresh materialized view "public.mv_post_count" concurrently
-- HINT: Create a unique index with no WHERE clause ...
CREATE UNIQUE INDEX ON mv_post_count (author_id);
REFRESH MATERIALIZED VIEW CONCURRENTLY mv_post_count;  -- 417 ms, người đọc không bị chặn
```

`REFRESH` thường khoá người đọc, `CONCURRENTLY` thì không. Dữ liệu trễ tới lần refresh kế: hợp báo cáo, không hợp số dư.

Ba công dụng: đơn giản hoá truy vấn, lớp bảo mật, tương thích ngược khi đổi tên bảng. View đơn giản (một bảng, không tổng hợp) **cập nhật được**; tốt nhất không dùng, nếu dùng thì thêm `WITH CHECK OPTION`.

::::deep[Công dụng và quyền của view trên PostgreSQL 16]
| Công dụng của view | Lưu ý |
| --- | --- |
| Đơn giản hoá truy vấn phức tạp | Hợp người phân tích; code ứng dụng để truy vấn trong repository |
| Lớp bảo mật (nhân sự thấy hồ sơ, kế toán thấy số dư) | PostgreSQL mặc định chạy với quyền **chủ view** |
| Tương thích ngược | Đổi tên bảng `user` thành `account`, tạo view `user` cho code cũ |

- **Quyền chủ view:** role `hr` không có quyền trên bảng `author` vẫn đọc được 100.000 dòng qua view.
- **`WITH (security_invoker = true)`** (từ PG 15): view kiểm quyền người gọi, khi đó `hr` nhận `permission denied`.
- **`security_barrier`**: chặn hàm do người dùng viết đọc lén dòng bị lọc.
- **`WITH CHECK OPTION`:** view `v_sg_author` lọc `country = 'SG'`; lệnh đổi một tác giả sang `VN` qua view bị từ chối với `new row violates check option`.
- `CONCURRENTLY` chậm hơn vì so từng dòng; chọn chế độ quyền của view là quyết định bảo mật có chủ đích.
::::

## Bài tập

### Bài 1: Gỡ cột dự phòng khỏi một bảng cũ

**Đề:** bảng `customer` cũ có `c1 VARCHAR(200)` đang chứa mã giới thiệu và `c5 INT` đang chứa hạng thành viên. Đổi thành cột có tên, không downtime.

::::deep[Lời giải Bài 1: expand/contract sáu bước]
Dàn ý, chưa chạy toàn bộ trên dữ liệu thật. **Expand/contract**: thêm cái mới song song, chuyển dần, rồi mới bỏ cái cũ. Vì sao cần ghi kép khi bản cũ và bản mới cùng chạy trong rolling update có ở [Chiến lược deploy](/posts/chien-luoc-deploy-rolling-blue-green-canary).

1. **Expand**: `ALTER TABLE customer ADD COLUMN referral_code VARCHAR(20) NULL, ADD COLUMN loyalty_tier TINYINT NULL, ALGORITHM=INSTANT`.
2. **Ghi kép**: phiên bản ứng dụng mới ghi cả `c1` và `referral_code`, đọc vẫn từ `c1`.
3. **Backfill theo batch**: `UPDATE customer SET referral_code = c1, loyalty_tier = c5 WHERE id BETWEEN ? AND ? AND referral_code IS NULL`, mỗi batch vài nghìn dòng, nghỉ giữa các batch để replica theo kịp.
4. **Kiểm tra**: đếm dòng lệch nhau bằng 0; thêm `NOT NULL` và index nếu cần.
5. **Chuyển đọc** sang cột mới; sau một chu kỳ release, ngừng ghi `c1`, `c5`.
6. **Contract**: `DROP COLUMN c1, DROP COLUMN c5` (MySQL 8.0.29+ làm được bằng `INSTANT`).
::::

### Bài 2: Sửa truy vấn JOIN với view đếm

**Đề:** màn hình quản trị hiển thị 3 tác giả kèm số bài viết bằng cách JOIN bảng `author` với view `v_post_count` (`SELECT author_id, count(*) FROM post GROUP BY author_id`). Trên 2 triệu bài viết, truy vấn mất hàng trăm mili giây. Giải thích và sửa.

::::deep[Lời giải Bài 2: LATERAL thay cho JOIN với view (PostgreSQL 16)]
```sql
-- Trước: view bị tổng hợp gần như toàn bộ rồi mới merge join
SELECT a.author_id, v.cnt
FROM author a JOIN v_post_count v USING (author_id)
WHERE a.author_id BETWEEN 90000 AND 90002;
-- GroupAggregate (actual rows=90002) <- Index Only Scan on post (actual rows=1800041)
-- Execution Time: 241.796 ms

-- Sau: đếm riêng cho từng tác giả bằng LATERAL
SELECT a.author_id, c.cnt
FROM author a
CROSS JOIN LATERAL (
  SELECT count(*) AS cnt FROM post p WHERE p.author_id = a.author_id
) c
WHERE a.author_id BETWEEN 90000 AND 90002;
-- Nested Loop -> Aggregate (loops=3) -> Index Only Scan on post (rows=20, loops=3)
-- Execution Time: 1.049 ms
```

Điều kiện `author_id BETWEEN ...` nằm trên bảng `author`, nên planner không đẩy được vào trong `GROUP BY` của view. Nó chọn merge join và phải tổng hợp mọi tác giả có id nhỏ hơn 90.002.

Viết `LATERAL` (hoặc subquery tương quan trong `SELECT`) biến bài toán thành 3 lần tra index `post (author_id, ...)`. Trên MySQL 8.4 cách tương tự là viết thẳng trên bảng `click` với `GROUP BY` sau JOIN (0,05 ms so với 65 ms ở mục 3). Nếu cần số đếm cho rất nhiều tác giả cùng lúc, cột đếm phi chuẩn hoá ở [phần 1](/posts/quy-trinh-data-modeling-va-table-template) hoặc materialized view hợp hơn.
::::

## Ghi nhớ

- [ ] Giải thích được vì sao cột dự phòng `c1..c6` từng hợp lý và giờ là anti-pattern.
- [ ] Chọn được JSON hay cột thật, và index trường JSON trên cả hai database.
- [ ] Biết vì sao ALTER "online" vẫn tắc bảng và cách phòng bằng `lock_timeout`.
- [ ] Chọn đúng kiểu cho tiền và thời gian; tránh hiểu lầm `TIMESTAMP`/`DATETIME`.
- [ ] Biết khi nào view dùng được index, khi nào bị tính toàn bộ.
- [ ] Biết bẫy quyền của view PostgreSQL và `security_invoker`.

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
