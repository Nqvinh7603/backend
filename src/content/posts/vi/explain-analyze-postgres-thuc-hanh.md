---
title: "Lab index PostgreSQL trên dataset hãng bay: B-tree, hash, LIKE, composite và covering"
description: "Thực hành với EXPLAIN ANALYZE trên PostgreSQL 18 và 2 triệu booking: có và không có index, B-tree và hash, LIKE với collation và pg_trgm, khi nào planner bỏ index, thứ tự cột composite và skip scan, ORDER BY, covering index INCLUDE; cách duyệt index do AI đề xuất."
date: 2026-11-18
area: database
level: senior
kind: practice
series: backend-advanced
tags: [composite-index, covering-index, hash-index, pg-trgm, index-selectivity, explain-analyze]
---

> Cụm bài **Tối ưu truy vấn**: [1. SQL chạy thế nào và đọc execution plan](/posts/sql-chay-the-nao-va-execution-plan) · **2. Lab index PostgreSQL trên dataset hãng bay** · [3. Thuật toán JOIN và partition](/posts/join-algorithm-va-partition)

:::summary
```mermaid
flowchart LR
  Q["Câu truy vấn"] --> P{"Lấy bao nhiêu % bảng?"}
  P -->|"phần nhỏ"| I["Index: cột bằng trước, range sau"]
  P -->|"phần lớn"| S["Seq Scan là đúng"]
  I --> B["Đo bằng Buffers, không bằng ms"]
```

- Đo index bằng số page (`Buffers`), không bằng mili giây; PostgreSQL 18 tự in `Buffers` trong `EXPLAIN ANALYZE`.
- B-tree tra một dòng trong 3,1 triệu dòng: 4 page thay vì ~29.000; hash chỉ nhỉnh một page và chỉ phục vụ `=`.
- Lấy 94% bảng thì Seq Scan đúng; ép index đọc 1,97 triệu page, chậm hơn 9 lần.
- Composite: cột **bằng** trước, **range/sort** sau cùng; "high cardinality trước" là quy tắc sai.
- **Skip scan** của PostgreSQL 18 cứu được cột đầu ít giá trị, không cứu được thứ tự cột sai.

**Đọc tiếp nếu:** bạn sắp thêm index cho một câu chậm, hoặc duyệt `CREATE INDEX` do AI viết.
:::

::::sheet
### Đo bằng page, không bằng mili giây
`EXPLAIN ANALYZE` in plan thật kèm **số page** (khối 8 KB) đã đọc; từ PostgreSQL 18 không cần ghi `BUFFERS`. Tin `Buffers` hơn thời gian, vì thời gian đổi theo cache.

```sql
EXPLAIN ANALYZE
SELECT * FROM tickets0
WHERE ticket_no = '0005434508964';
-- Không index: Parallel Seq Scan
--   ~29.000 page, 55–72 ms
-- B-tree: Index Scan, 4 page, 0,07 ms
-- Bảng gấp 10: B-tree cao thêm ~1 tầng
```

### Hash index và LIKE
Hash chỉ phục vụ `=` và chỉ nhỉnh hơn B-tree một page, nên mặc định chọn **B-tree**. Với **collation** ngôn ngữ như `en_US.utf8`, B-tree thường không phục vụ `LIKE 'abc%'`.

- `LIKE 'abc%'`: index `COLLATE "C"` hoặc `text_pattern_ops`
- `LIKE '%abc'`: không B-tree nào cứu, dùng `pg_trgm` + GIN
- Hash với `>=`: không dùng được, rơi về Seq Scan
- MySQL InnoDB dùng index cho `LIKE 'abc%'` bình thường

### Khi nào planner bỏ index
Index chỉ có lợi khi lấy **phần nhỏ** của bảng. Dữ liệu rải rác (**correlation** gần 0) thì Index Scan đọc lại cùng page hàng trăm lần.

| Khoảng `book_date` | Plan | Thời gian |
| --- | --- | --- |
| 1 ngày (0,26%) | Bitmap Heap Scan | 19 ms |
| 1 năm (94%) | Seq Scan | 132 ms |
| 1 năm, ép index | Index Scan, 1,97 triệu page | 1.194 ms |

### Thứ tự cột composite index
B-tree chỉ dùng range trên một cột để khoanh vùng; cột sau range chỉ còn lọc. Cột **bằng** trước, cột **range/sort** sau cùng, không theo cardinality.

```mermaid
flowchart TD
  Q["total_amount >= 400000 AND book_date trong 1 ngày"]
  Q --> A["(book_date, total_amount)"]
  Q --> B["(total_amount, book_date)"]
  A --> A1["Khoanh 0,26% index: 33 page"]
  B --> B1["Khoanh 16% index: 1.370 page"]
```

### ORDER BY và covering index
Index `(a, b)` chỉ trả theo thứ tự `b` khi `a` là điều kiện **bằng**; range trên `a` vẫn phải Sort. **`INCLUDE`** thêm cột vào lá để có Index Only Scan.

```sql
CREATE UNIQUE INDEX seats0_pk
  ON seats0 (aircraft_code, seat_no)
  INCLUDE (fare_conditions);
-- Index Only Scan, Heap Fetches: 0, 4 page
-- UNIQUE vẫn chỉ trên (aircraft_code, seat_no)
```

### Ghi nhớ
- Mỗi index gắn với một truy vấn có thật.
- PostgreSQL không tự tạo index cho foreign key.
- Mỗi index thêm là thêm một lần ghi mỗi `INSERT`.
- Báo cáo quét phần lớn bảng: bảng tổng hợp hoặc BRIN.
### Điểm phỏng vấn
- Khi nào Seq Scan tốt hơn index? → Lấy phần lớn bảng, dữ liệu rải rác.
- Thứ tự cột composite? → Cột bằng trước, range hoặc sort sau cùng.
- Vì sao `LIKE 'abc%'` không dùng index? → Collation khác `C`, cần `text_pattern_ops`.
### Lỗi thường gặp
- "High cardinality trước": đo trên dữ liệu thật thì sai.
- Tin `Index Cond` đủ cột mà không nhìn `Buffers`.
- Đọc plan của bảng khác: luôn kiểm tên bảng trong plan.
::::

## 1. Vấn đề

Màn hình "đơn đặt vé trong ngày, giá từ 4 triệu" đọc **1.370 page** index dù đã có index trên cả hai cột. Đổi thứ tự hai cột, cùng câu đó còn **33 page**. Index "có" chưa chắc là index "đúng".

## 2. Ý chính

B-tree là danh sách đã sắp xếp theo khoá ghép. Nó chỉ nhanh khi câu truy vấn khoanh được một **đoạn liền** nhỏ. Hình dung danh bạ xếp theo họ rồi tên: tìm "Nguyễn An" là lật thẳng tới một trang; tìm "họ A tới M, tên An" phải lật nửa cuốn.

Cột bằng nhảy tới một điểm; cột range đọc một đoạn liền; cột đứng **sau** range chỉ còn lọc từng entry. Vì vậy loại điều kiện quyết định thứ tự cột, không phải cardinality.

| Công cụ | Dùng khi | Không dùng khi |
| --- | --- | --- |
| B-tree một cột | tra bằng, range, `ORDER BY ... LIMIT` trên phần nhỏ bảng | lấy phần lớn bảng |
| Composite `(bằng, range)` | nhiều điều kiện cùng lúc, một câu nóng | sắp cột theo cardinality |
| `INCLUDE` (covering) | bỏ bước đọc heap cho câu nóng | cột hay đổi (mất HOT update) |
| Hash | chỉ tra bằng, khoá dài, đã đo | range, sort, unique |
| `pg_trgm` + GIN | `LIKE '%abc'`, tìm chuỗi con | cần chấm điểm liên quan |
| BRIN | cột thời gian ghi theo thứ tự | dữ liệu lộn xộn, tra một dòng |

Index không có câu truy vấn nào đi kèm là index thừa: nó chỉ thêm một lần ghi cho mọi `INSERT`.

### 2.1 Bảy bước lab cho thấy gì?

Mỗi bước so bản sao không index với bản có index trên dataset hãng bay (bảng `tickets` 3,1 triệu dòng). Đoán trước rồi mới chạy.

| Bước | Câu hỏi | Kết quả |
| --- | --- | --- |
| 1 | Tra một vé, có và không có B-tree | ~29.000 page so với 4 page |
| 2 | Hash hay B-tree | `=`: 3 page so với 4; `>=`: hash không dùng được |
| 3 | `LIKE 'abc%'`, `LIKE '%abc'` | collation khác `C` cần `text_pattern_ops`; hậu tố cần `pg_trgm` |
| 4 | 1 ngày, 1 tháng, 1 năm | 94% bảng: Seq Scan đúng, ép index chậm 9 lần |
| 5 | Thứ tự cột composite | 33 page so với 1.370 page |
| 6 | `ORDER BY` cùng range | range trên cột đầu vẫn phải Sort |
| 7 | Covering index `INCLUDE` | Index Only Scan, 4 page |

## 3. Trong PostgreSQL

Bước 5, phần đáng nhớ nhất. Chạy trên bản sao để không ảnh hưởng bảng thật.

```sql
CREATE TABLE bookings0 AS TABLE bookings;       -- không chép index, constraint
CREATE INDEX b_date_amount ON bookings0 (book_date, total_amount);
VACUUM ANALYZE bookings0;

EXPLAIN ANALYZE SELECT * FROM bookings0
WHERE total_amount >= 400000                     -- range, giữ 16% bảng
  AND book_date >= '2017-03-01' AND book_date < '2017-03-02';
-- Bitmap Index Scan on b_date_amount: node index đọc 33 page

DROP INDEX b_date_amount;
CREATE INDEX b_amount_date ON bookings0 (total_amount, book_date);
-- cùng câu: node index đọc 1.370 page (range đứng trước, cột sau chỉ còn lọc)
```

PostgreSQL 17 trở về trước: ghi `EXPLAIN (ANALYZE, BUFFERS)`. MySQL InnoDB cùng quy tắc thứ tự cột, có skip scan từ 8.0.13, không có bitmap scan.

::::deep[Skip scan của PostgreSQL 18: khi nào cứu, khi nào hại]
Thiếu điều kiện trên cột đầu, PostgreSQL 18 vẫn dùng được B-tree bằng cách nhảy qua từng giá trị của cột đầu. Dòng `Index Searches` trong plan cho biết số lần đi từ gốc cây.

| Index | Câu | Plan |
| --- | --- | --- |
| `(passenger_name, ticket_no)`, cột đầu 8 giá trị | `WHERE ticket_no = ?` | `Index Searches: 17`, 69 page, 0,05 ms |
| `(total_amount, book_date)`, cột đầu 5.667 giá trị | `book_date` trong một ngày | `Index Searches: 1958`, ~15.000 page đọc ngẫu nhiên; cache lạnh 212–316 ms |

Cột đầu ít giá trị: skip scan cứu. Cột đầu nhiều giá trị: hàng nghìn lần tra cây, có khi tệ hơn Seq Scan cũ. Nó không thay được index đúng thứ tự.
::::

## 4. Làm việc với AI

AI viết `CREATE INDEX` rất nhanh và hay sắp cột theo "cardinality cao trước". Phần bạn giữ là câu truy vấn thật, plan trước/sau và giá ghi.

**Giao cho AI:** sinh dữ liệu giả cùng hình dạng, script `EXPLAIN ANALYZE` cho từng biến thể, tóm tắt plan dài thành bảng, liệt kê index có `idx_scan = 0`.

**Tự kiểm trong code AI viết:**

- [ ] Mỗi index mới đi kèm câu truy vấn nó phục vụ và plan trước/sau.
- [ ] Thứ tự cột: điều kiện bằng trước, range hoặc sort sau cùng.
- [ ] So `Buffers` (nhất là phần `read`), không chỉ mili giây của một lần chạy.
- [ ] Migration dùng `CREATE INDEX CONCURRENTLY`, không nằm trong transaction.
- [ ] Không trùng index đã có: `(a)` thừa khi đã có `(a, b)`.

## 5. Bài tập

### Bài 1: Duyệt index AI đề xuất

AI giải thích: "đặt `created_at` trước vì cardinality cao hơn `status` (3 giá trị)". Tìm lỗi, nêu cách chứng minh bằng plan, sửa.

```sql
-- WHERE status = 'PAID' AND created_at >= now() - interval '1 day'
-- ORDER BY created_at DESC LIMIT 50
CREATE INDEX orders_created_status ON orders (created_at, status);
```

::::deep[Lời giải Bài 1]
`created_at` là range nên `status` đứng sau chỉ còn lọc: index đọc mọi đơn trong ngày của cả ba trạng thái rồi bỏ hai phần ba.

Sửa: `CREATE INDEX CONCURRENTLY orders_status_created ON orders (status, created_at DESC)`. Cột bằng trước nên index trả đúng thứ tự `created_at DESC` cho một `status`: plan là Index Scan có `Limit`, không Sort, dừng sau vài page.

Chứng minh: `EXPLAIN ANALYZE` với cả hai index trên bản sao bảng, so `Buffers` của node index và sự có mặt của node `Sort`.
::::

### Bài 2: Đọc sự cố sau nâng cấp

Nâng PostgreSQL 17 lên 18 xong, job báo cáo 2 giờ sáng chậm từ ~50 ms lên 200–300 ms; chạy lại ngay thì 38 ms. Plan lần chậm: `Bitmap Index Scan on bookings1_amount_date`, `Index Cond` chỉ có `book_date`, `Index Searches: 1958`, `Buffers: shared hit=3904 read=11141`. Chẩn đoán, vì sao lần hai nhanh, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- **Chẩn đoán:** câu không lọc `total_amount`, cột đầu của index. Bản 17 không dùng được index nên Seq Scan tuần tự. Bản 18 chọn skip scan: gần 2.000 lần tra cây, ~15.000 page đọc ngẫu nhiên.
- **Lần hai nhanh:** mọi page đã ở `shared_buffers` (`read` về 0). Job ban đêm luôn gặp cache lạnh, nên đo bằng phần `read`, không đo lần chạy thứ hai.
- **15 phút:** xác nhận trên replica; cần cứu ngay thì `SET enable_bitmapscan = off` trong phiên của job, không đặt toàn server.
- **Sửa gốc:** index đúng cho câu này, `(book_date)` hoặc `(book_date, total_amount)`, hoặc chuyển báo cáo sang bảng tổng hợp. Sau nâng cấp, `ANALYZE` lại bảng có extended statistics.
::::

## Tóm tắt

- Đo bằng `Buffers`, không bằng mili giây.
- Mặc định B-tree; hash chỉ cho `=` và sau khi đã đo.
- Lấy phần lớn bảng thì Seq Scan là đúng.
- Composite: bằng trước, range và sort sau cùng.
- `Index Searches` cho biết skip scan đang giúp hay đang hại.

Đọc thêm: [Phần 3: Thuật toán JOIN và partition](/posts/join-algorithm-va-partition).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| selectivity | /səˌlekˈtɪvəti/ | độ chọn lọc của điều kiện | "What matters is the selectivity of the actual predicate, not the column's cardinality." |
| leading column | /ˈliːdɪŋ ˈkɒləm/ | cột đầu của index | "A range on the leading column means the second column can't narrow the scan." |
| equality predicate | /iˈkwɒləti ˈpredɪkət/ | điều kiện so sánh bằng | "Equality predicates go first, the range column goes last." |
| covering index | /ˈkʌvərɪŋ ˈɪndeks/ | index chứa đủ cột cần | "With INCLUDE it becomes a covering index and we get an index-only scan." |
| collation | /kəˈleɪʃn/ | quy tắc so sánh và sắp xếp chuỗi | "The database uses a linguistic collation, so a plain B-tree can't serve LIKE prefixes." |
| trigram | /ˈtraɪɡræm/ | bộ ba ký tự | "For a leading wildcard I'd use a trigram GIN index." |
| skip scan | /skɪp skæn/ | quét index nhảy qua từng giá trị cột đầu | "Skip scan only pays off when the leading column has few distinct values." |
| write amplification | /raɪt ˌæmplɪfɪˈkeɪʃn/ | một lần ghi kéo theo nhiều lần ghi | "Every extra index adds write amplification to the booking transaction." |
| foreign key index | /ˈfɒrən kiː ˈɪndeks/ | index trên cột khoá ngoại | "Postgres doesn't create foreign key indexes for you." |
