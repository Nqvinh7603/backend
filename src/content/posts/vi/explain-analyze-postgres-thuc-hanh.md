---
title: "Lab index PostgreSQL trên dataset hãng bay: B-tree, hash, LIKE, composite và covering"
description: "Cùng một câu tìm đơn đặt vé, index này đọc 1.370 page, đổi chỗ hai cột còn 33. Đo bằng EXPLAIN ANALYZE trên 2 triệu booking để biết đặt cột nào trước, khi nào planner bỏ index là đúng, và skip scan giúp được tới đâu."
date: 2026-11-18
area: database
level: senior
access: pro_only
kind: practice
series: backend-advanced
tags: [composite-index, covering-index, hash-index, pg-trgm, index-selectivity, explain-analyze]
---

> Cụm bài **Tối ưu truy vấn**: [1. SQL chạy thế nào và đọc execution plan](/posts/sql-chay-the-nao-va-execution-plan) · **2. Lab index PostgreSQL trên dataset hãng bay** · [3. Thuật toán JOIN và partition](/posts/join-algorithm-va-partition)

:::summary
Muốn biết index có giúp không, chạy `EXPLAIN ANALYZE` và nhìn số page ở dòng `Buffers`. Index nhiều cột thì để cột so sánh bằng đứng trước, cột lấy theo khoảng đứng sau. Câu nào lấy phần lớn bảng thì quét cả bảng là đúng, và skip scan của PostgreSQL 18 chỉ đỡ được khi cột đầu có ít giá trị.
:::

::::sheet
### Đọc `Buffers` trong `EXPLAIN ANALYZE`
`EXPLAIN ANALYZE` chạy câu lệnh rồi in plan kèm số **page** (khối 8 KB) đã đọc ở dòng `Buffers`. Hãy so sánh số page trước, vì thời gian chạy thay đổi theo cache.

```sql
EXPLAIN ANALYZE
SELECT * FROM tickets0
WHERE ticket_no = '0005434508964';
-- Không index: Parallel Seq Scan
--   ~29.000 page, 55–72 ms
-- B-tree: Index Scan, 4 page, 0,07 ms
-- Bảng gấp 10: B-tree cao thêm ~1 tầng
```

### Chọn index cho `=` và `LIKE`
Mặc định hãy chọn B-tree, vì hash index chỉ dùng được cho `=` và chỉ đọc ít hơn một page. Với **collation** ngôn ngữ như `en_US.utf8`, B-tree thường không dùng được cho `LIKE 'abc%'`.

- `LIKE 'abc%'` cần index `COLLATE "C"` hoặc `text_pattern_ops`
- `LIKE '%abc'` cần `pg_trgm` với GIN
- Hash index không dùng được cho `>=`
- MySQL InnoDB dùng được index cho `LIKE 'abc%'`

### Khi nào PostgreSQL chọn Seq Scan
Index có lợi khi câu lệnh lấy một phần nhỏ của bảng. Khi lấy gần hết bảng mà dữ liệu nằm rải rác, Index Scan phải đọc lại cùng một page hàng trăm lần, nên quét cả bảng nhanh hơn.

| Khoảng `book_date` | Plan | Thời gian |
| --- | --- | --- |
| 1 ngày (0,26%) | Bitmap Heap Scan | 19 ms |
| 1 năm (94%) | Seq Scan | 132 ms |
| 1 năm, ép index | Index Scan, 1,97 triệu page | 1.194 ms |

### Thứ tự cột trong composite index
Trong **composite index**, đặt cột so sánh bằng trước, cột lấy theo khoảng hoặc sắp xếp sau. Khi cột đầu đã là điều kiện khoảng, cột sau chỉ còn dùng để lọc.

```mermaid
flowchart TD
  Q["total_amount >= 400000 AND book_date trong 1 ngày"]
  Q --> A["(book_date, total_amount)"]
  Q --> B["(total_amount, book_date)"]
  A --> A1["Khoanh 0,26% index: 33 page"]
  B --> B1["Khoanh 16% index: 1.370 page"]
```

### Index cho `ORDER BY` và covering index
Index `(a, b)` trả sẵn thứ tự theo `b` khi `a` là điều kiện bằng. **Covering index** thêm cột bằng `INCLUDE` để PostgreSQL trả kết quả từ index mà không đọc bảng.

```sql
CREATE UNIQUE INDEX seats0_pk
  ON seats0 (aircraft_code, seat_no)
  INCLUDE (fare_conditions);
-- Index Only Scan, Heap Fetches: 0, 4 page
-- UNIQUE vẫn chỉ trên (aircraft_code, seat_no)
```

### Ghi nhớ
- Chỉ thêm index khi biết nó phục vụ truy vấn nào.
- PostgreSQL không tự tạo index cho foreign key.
- Mỗi index làm `INSERT` phải ghi thêm một chỗ.
- Báo cáo đọc gần hết bảng thì nên tính sẵn vào bảng tổng hợp.
### Điểm phỏng vấn
- Khi nào Seq Scan tốt hơn index? → Khi câu lệnh lấy phần lớn bảng.
- Xếp cột trong composite index thế nào? → Cột so sánh bằng trước, cột khoảng hoặc sắp xếp sau.
- Vì sao `LIKE 'abc%'` không dùng index? → Do collation khác `C`, cần `text_pattern_ops`.
### Lỗi thường gặp
- Đặt cột nhiều giá trị khác nhau trước mà không xem câu truy vấn.
- Thấy `Index Cond` đủ cột thì yên tâm, không xem `Buffers`.
- Đọc nhầm plan của bảng khác vì không kiểm tên bảng.
::::

Màn hình "đơn đặt trong ngày, giá từ 400 nghìn" chạy trên bảng 2 triệu booking. Index đã có, đủ cả hai cột giá và ngày, vậy mà riêng phần đọc index đã mất 1.370 page. Đổi chỗ hai cột rồi chạy lại đúng câu đó: 33 page.

Số liệu trong bài đo trên dữ liệu tự sinh theo dáng bộ demo hãng bay của Postgres Pro. Bạn tải bộ đó về là làm lại được, con số lệch đi một chút. Chép ra một bảng riêng để thoải mái thêm xoá index:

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

Index B-tree là một danh sách đã xếp sẵn, như danh bạ xếp theo họ rồi tới tên. Tìm "Nguyễn An" thì lật thẳng tới một trang. Tìm "họ từ A tới M, tên An" thì phải lật nửa cuốn, vì các ông An nằm rải ở mọi họ. Trong câu trên cả hai điều kiện đều là khoảng, nên khoảng nào hẹp thì cho đứng trước: một ngày chỉ là 0,26% bảng, giá từ 400 nghìn là 16%.

Phổ biến hơn là câu có một điều kiện bằng và một khoảng, ví dụ `customer_id = ?` trong tháng này. Khi đó cột bằng đứng trước, cột khoảng hoặc cột sắp xếp đứng sau. Bạn sẽ nghe lời khuyên "cột nào nhiều giá trị khác nhau thì đặt trước". Bỏ qua nó, vì thứ quyết định là câu truy vấn hỏi cột đó kiểu gì. Màn hình chỉ cần thêm một hai cột nữa thì cho chúng vào `INCLUDE`, database đọc index xong là đủ, khỏi ghé bảng.

## Đọc dòng Buffers trong EXPLAIN ANALYZE

Chạy một câu hai lần, lần sau gần như luôn nhanh hơn vì dữ liệu đã nằm trong RAM. Vì vậy chỉ nhìn mili giây thì dễ kết luận sai. Tổng số page ổn định hơn nhiều giữa các lần chạy. Mỗi page 8 KB, `hit` là page có sẵn trong bộ nhớ đệm của PostgreSQL (shared buffers), `read` là page phải đọc qua hệ điều hành, từ cache của hệ điều hành hoặc từ đĩa. Từ PostgreSQL 18, `EXPLAIN ANALYZE` in sẵn dòng này, bản cũ phải ghi `EXPLAIN (ANALYZE, BUFFERS)`.

Tra một vé trong bảng 3,1 triệu dòng khi chưa có index là khoảng 29.000 page. Có B-tree thì còn 4. Hash index còn 3, chỉ hơn một page mà không làm được gì ngoài so sánh bằng, nên mình gần như không dùng nó.

## Lý do PostgreSQL chọn Seq Scan dù đã có index

Đổi khoảng ngày thành một năm, tức 94% số booking, planner chuyển sang Seq Scan và xong trong 132 ms. Ép nó dùng index thì mất 1.194 ms, chậm hơn 9 lần, đọc tới 1,97 triệu page. Các booking của một ngày nằm rải rác khắp bảng, nên đọc theo index phải quay lại cùng một page hàng trăm lần.

Nên khi thấy Seq Scan, xem câu đó trả về bao nhiêu phần bảng đã. Nếu lấy gần hết bảng thì planner đã chọn đúng. Báo cáo cả năm mà vẫn chậm thì tính sẵn vào một bảng tổng hợp.

Có một trường hợp trông giống nhưng nguyên nhân khác: `LIKE 'abc%'` không dùng index dù chỉ trả vài dòng. Database tạo với collation ngôn ngữ như `en_US.utf8` thì B-tree thường không phục vụ được kiểu tìm này, phải tạo index với `text_pattern_ops`. Còn `LIKE '%abc'` thì cần `pg_trgm` với GIN.

## Skip scan trong PostgreSQL 18 khi không lọc cột đầu của index

Từ PostgreSQL 18, câu không có điều kiện trên cột đầu vẫn có thể dùng index. Nó nhảy qua từng giá trị của cột đầu rồi tìm trong từng nhóm. Dòng `Index Searches` trong plan cho biết nó đã đi từ gốc cây xuống mấy lần.

Với index `(passenger_name, ticket_no)` mà cột tên chỉ có 8 giá trị, tìm theo số vé mất 17 lần đi từ gốc cây xuống, 69 page. Với `(total_amount, book_date)`, cột giá có 5.667 giá trị, tìm theo ngày mất 1.958 lần và khoảng 15.000 page đọc không liền nhau, hết 212 tới 316 ms khi dữ liệu chưa có trong cache. Vì vậy skip scan chỉ có lợi khi cột đầu có ít giá trị. Bài 2 là một job ban đêm gặp đúng trường hợp này.

Trước khi thêm index nào, viết ra câu truy vấn nó phục vụ và chạy plan trước với sau. Không viết ra được thì đừng thêm, vì mỗi `INSERT` từ nay phải ghi thêm một chỗ. Trên production nhớ dùng `CREATE INDEX CONCURRENTLY`, ngoài transaction.

## Bài tập

### Bài 1: Chọn thứ tự cột index cho status và created_at

Cần lấy 50 đơn lỗi mới nhất trong ngày. AI đề xuất index dưới đây vì "`created_at` có cardinality cao hơn `status`". Đồng nghiệp thử với `status = 'PAID'`, thấy đọc 5 page và không có Sort, nên duyệt. Đơn `FAILED` chỉ chiếm khoảng một phần nghìn. Index này hỏng ở đâu và bạn chứng minh thế nào?

```sql
-- WHERE status = 'FAILED' AND created_at >= now() - interval '1 day'
-- ORDER BY created_at DESC LIMIT 50
CREATE INDEX orders_created_status ON orders (created_at, status);
```

::::deep[Lời giải Bài 1]
Index này đi từ đơn mới nhất lùi về, bỏ qua đơn không đúng `status`, đủ 50 thì dừng. `PAID` có ở khắp nơi nên dừng rất sớm. `FAILED` thì cứ nghìn đơn mới có một, phải đi qua khoảng 50.000 entry mới gom đủ. Ngày nào ít lỗi hơn 50 đơn thì nó đi hết cả ngày.

Thử với 400.000 đơn trên PostgreSQL 19: câu `FAILED` đọc 222 page với `(created_at, status)`, và 49 page với `(status, created_at DESC)`. Trong 49 page đó gần hết là đọc 50 dòng ở bảng. Câu `PAID` thì hai index như nhau, 5 page. `Index Cond` của cả hai đều ghi đủ hai điều kiện, nên chỉ nhìn dòng đó là không thấy lỗi.

Sửa: `CREATE INDEX CONCURRENTLY orders_status_created ON orders (status, created_at DESC)`. Và khi duyệt index, thử với giá trị hiếm nhất mà màn hình thật sẽ hỏi.
::::

### Bài 2: Truy vấn chậm đi sau khi nâng cấp lên PostgreSQL 18

Nâng PostgreSQL 17 lên 18, job báo cáo 2 giờ sáng từ khoảng 50 ms lên 200 tới 300 ms. Sáng ra chạy lại thì 38 ms. Plan lần chậm có `Bitmap Index Scan on bookings1_amount_date`, `Index Cond` chỉ có `book_date`, `Index Searches: 1958`, `Buffers: shared hit=3904 read=11141`. Vì sao chậm, vì sao chạy lại thì nhanh, và bạn sửa thế nào?

::::deep[Lời giải Bài 2]
Câu này không lọc `total_amount`, cột đầu của index. Bản 17 chưa có skip scan nên planner chọn quét tuần tự cả bảng. Bản 18 chọn skip scan: gần 2.000 lần đi từ gốc cây xuống, đọc khoảng 15.000 page không liền nhau.

Chạy lại thì nhanh vì các page đã nằm trong shared buffers, `read` về 0. Lúc job chạy vào 2 giờ sáng, phần lớn page chưa có trong shared buffers, nên hãy đo bằng số `read` của lần đầu.

Cần khắc phục ngay thì đặt `SET enable_bitmapscan = off` trong session của job rồi xem lại plan, đừng đặt cho cả server. Sửa gốc là tạo index bắt đầu bằng `book_date`, hoặc chuyển báo cáo sang bảng tổng hợp.
::::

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
