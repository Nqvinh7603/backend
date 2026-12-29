---
title: "SQL chạy thế nào và cách đọc execution plan PostgreSQL"
description: "Nhập thêm 3 triệu booking, không ai deploy gì, mà API lịch sử đặt chỗ từ 40 ms lên 2,5 giây. Đọc execution plan của PostgreSQL để thấy planner đoán sai ở đâu, và vì sao có index trên email mà không được dùng."
date: 2026-11-18
area: database
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [execution-plan, explain-analyze, query-planner, index-only-scan, bitmap-scan, pg-stat-statements]
---

> Cụm bài **Tối ưu truy vấn**: **1. SQL chạy thế nào và đọc execution plan** · [2. Lab index PostgreSQL trên dataset hãng bay](/posts/explain-analyze-postgres-thuc-hanh) · [3. Thuật toán JOIN và partition](/posts/join-algorithm-va-partition)

:::summary
PostgreSQL chọn cách chạy theo số dòng nó đoán, nên khi một câu bỗng chậm thì so số dòng đoán với số dòng thật trước. `EXPLAIN ANALYZE` chạy câu lệnh thật, kể cả `DELETE`. Thời gian và số dòng trong plan là của một vòng, phải nhân với `loops`. Vừa nhập một đợt dữ liệu lớn thì chạy `ANALYZE`.
:::

::::sheet
### Các bước PostgreSQL xử lý một câu SQL
Câu SQL đi qua parser, analyzer rồi tới **planner**. Planner dùng **statistics** để ước lượng số dòng và chọn cách chạy rẻ nhất.

```mermaid
flowchart TD
  C["Client, qua pool kết nối"] --> P["Parser: cú pháp"]
  P --> A["Analyzer: bảng, cột, view"]
  A --> O["Planner: chấm điểm plan"]
  O --> E["Executor: chạy cây plan"]
  E --> B["Buffer: shared_buffers, đĩa"]
```

### Thứ tự logic của các mệnh đề trong SELECT
Về logic, `FROM` chạy đầu tiên và `SELECT` chạy gần cuối. Planner được đổi thứ tự miễn là kết quả giống hệt.

- FROM → ON → WHERE → GROUP BY → HAVING
- → SELECT → DISTINCT → ORDER BY → LIMIT
- Alias ở `SELECT` không dùng được trong `WHERE`
- `WHERE` lọc dòng, `HAVING` lọc nhóm

### EXPLAIN ANALYZE và các kiểu scan
`EXPLAIN` chỉ ước lượng, còn `EXPLAIN (ANALYZE, BUFFERS)` chạy câu lệnh thật, kể cả `DELETE`.

| Scan | Hợp khi |
| --- | --- |
| Seq Scan | Cần phần lớn bảng, bảng nhỏ |
| Index Scan | Ít dòng, cần thứ tự index |
| Index Only Scan | Index đủ mọi cột cần, bảng đã VACUUM |
| Bitmap Heap Scan | Số dòng ở mức vừa |

### Đọc actual time, rows và loops trong plan
Đọc từ dòng thụt sâu nhất ra. `actual time` và `rows` là số của một vòng lặp, phải nhân với **`loops`** mới ra tổng.

```text
Index Scan on tickets
  (actual time=0.031..0.032
   rows=1 loops=37)
-- thật: 0,032 × 37 ≈ 1,2 ms
```

### Chọn câu SQL cần tối ưu bằng pg_stat_statements
Xếp các câu SQL theo tổng thời gian chạy trong `pg_stat_statements`. Câu 20 ms chạy 5.000 lần mỗi phút đáng sửa hơn câu 2 giây chạy mỗi ngày một lần.

| Vì sao ước lượng sai | Cách sửa |
| --- | --- |
| Vừa nhập nhiều dữ liệu | Chạy `ANALYZE` |
| Các cột phụ thuộc nhau | `CREATE STATISTICS` |
| Giá trị giả làm lệch dữ liệu | Đổi giá trị giả thành `NULL` |

### Ghi nhớ
- Xem trước tiên chỗ `rows` ước lượng lệch thực tế trên 10 lần.
- Job nhập dữ liệu nên chạy `ANALYZE` ở bước cuối.
- `Heap Fetches` cao ở Index Only Scan nghĩa là bảng thiếu `VACUUM`.
- Sửa SQL và index trước, cấu hình database sau.
### Điểm phỏng vấn
- `EXPLAIN` khác `EXPLAIN ANALYZE` thế nào? → `EXPLAIN` chỉ ước lượng, `EXPLAIN ANALYZE` chạy thật và đo.
- Seq Scan có luôn xấu không? → Không, nó rẻ nhất khi cần phần lớn bảng.
- Có nên tắt `enable_seqscan` để ép dùng index? → Không, sửa statistics hoặc dữ liệu.
### Lỗi thường gặp
- Chạy `EXPLAIN ANALYZE DELETE` mà không bọc trong `BEGIN` ... `ROLLBACK`.
- Quên nhân `loops`, trong khi 0,01 ms × 100.000 vòng là 1 giây.
- Không xem SQL do ORM sinh, như `upper(email)` không dùng được index trên `email`.
::::

::::lab
**Nhiệm vụ:** Viết sao kê tháng `GET /accounts/{id}/statement?month=2026-10` (Phase 1, `wallet-service`) rồi đọc `EXPLAIN ANALYZE` của nó.

**Tự viết:** câu SQL, endpoint, ghi chú từng plan · **Được nhờ agent:** seed, hàm in plan.

1. Viết query join `ledger_entry` với `transfer`: lọc `account_id`, `created_at` trong `[đầu tháng, đầu tháng sau)` giờ Việt Nam, `status = 'COMPLETED'`, `GROUP BY` ngày.
2. Gọi endpoint cho account 1: phải ra 31 ngày.
3. `EXPLAIN (ANALYZE, BUFFERS)` account 42 (86 dòng) và account 1 (9 740 dòng): ghi kiểu scan, join, rows ước lượng và thực tế.
4. Trên cùng connection `SET random_page_cost = 1.1`, EXPLAIN lại account 1; đo median mỗi biến thể.

### Kết quả phải thấy
```text
GET /accounts/1/statement?month=2026-10 -> [{"day":"2026-10-01","entries":283,"net":-14835.00},...
account 42:  Nested Loop  (cost=5.94..1043.29 rows=84 width=9) (actual time=0.100..1.832 rows=84 loops=1)
account 1:   Parallel Hash Join  (cost=9153.69..17233.37 rows=3834 width=9) (actual time=199.001..247.809 rows=2922 loops=3)
               ->  Parallel Seq Scan on transfer t  (cost=0.00..7278.72 rows=204218 width=8) (actual time=0.029..96.411 rows=163340 loops=3)
account 1, random_page_cost = 1.1:  Nested Loop  (cost=172.26..10859.21 rows=3834 width=9) (actual time=1.280..34.772 rows=2922 loops=3)
               ->  Index Scan using transfer_pkey on transfer t  (cost=0.42..1.15 rows=1 width=8) (actual time=0.005..0.005 rows=1 loops=9740)
statement account 1   range 178.14 ms | range + random_page_cost = 1.1  42.45 ms
```

### Thử phá
Lọc bằng `(created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN ...`: `Index Cond` chỉ còn `account_id = 1`, `Rows Removed by Filter: 30087`, planner đoán 204 dòng thay vì 3247, 42,45 ms thành 104,39 ms. Thêm: tắt autovacuum, bulk insert 100 000 transfer cho account 7, query trước `ANALYZE`: đoán `rows=95`, thực tế 100127, Nested Loop (222,66 ms); sau `ANALYZE` là Hash Join (154,78 ms).

### Agent hỏi lại bạn
- Vì sao account 42 chạy Nested Loop, account 1 chạy Hash Join?
- Hạ `random_page_cost` nói gì với planner?
- Buộc phải lọc theo ngày thì giữ index thế nào?
::::

Đêm qua có đợt nhập 3 triệu booking. Sáng nay API "lịch sử đặt chỗ" từ 40 ms lên 2,5 giây. Không ai deploy gì, câu SQL vẫn là câu của tháng trước. Code giữ nguyên mà tốc độ đổi thì phải xem database đang chạy câu đó theo cách nào.

## Planner chọn execution plan dựa vào statistics

```mermaid
flowchart LR
  P["Parser"] --> A["Analyzer"] --> O["Planner<br/>dựa vào statistics"]
  O --> E["Executor<br/>chạy cây plan"]
  S["ANALYZE → pg_stats"] -.-> O
```

Câu SQL chỉ nói bạn muốn lấy gì. Lấy bằng đường nào là do planner chọn: nó nghĩ ra vài cách, ước lượng mỗi cách phải đụng bao nhiêu dòng, rồi lấy cách rẻ nhất. Bản kế hoạch đó gọi là execution plan. Muốn xem thì đặt `EXPLAIN (ANALYZE, BUFFERS)` trước câu SQL.

Plan của câu đang chậm ghi ước lượng `rows=1`, thực tế `rows=48000`. Planner tưởng chỉ có một dòng nên chọn nested loop, rất nhanh với một dòng và rất chậm với 48.000. Mình nhìn chỗ này trước mọi thứ khác: hai số lệch nhau quá 10 lần thì planner đã chọn dựa trên một con số sai.

Con số ước lượng lấy từ statistics, bản thống kê do lệnh `ANALYZE` ghi lại. Autovacuum có tự chạy lệnh này, nhưng mặc định phải đợi khoảng 10% bảng thay đổi. Cách sửa trường hợp này nằm ở bài tập 2.

## Đọc EXPLAIN ANALYZE: thứ tự node, actual time và loops

Plan là một cái cây. Dòng thụt vào sâu nhất chạy trước rồi đưa kết quả lên dòng trên nó.

Số trong ngoặc `actual` là của một vòng lặp. `actual time=0.031..0.032 rows=1 loops=37` nghĩa là chạy 37 lần, tổng khoảng 1,2 ms và 37 dòng. Riêng node có chữ `Parallel` thì `loops` là số tiến trình cùng chạy một lúc: nhân lên để ra số dòng, còn thời gian phải chờ thì vẫn cỡ một vòng.

Dưới mỗi node, `Index Cond` là phần điều kiện dùng để đi trong index. `Filter` thì đọc dòng lên rồi mới xét, và `Rows Removed by Filter` cho biết đã đọc thừa bao nhiêu. Số này lớn thì nên cân nhắc thêm index.

Các plan trong bài chạy trên PostgreSQL 16. Từ bản 18, `EXPLAIN ANALYZE` tự kèm `BUFFERS` và số dòng thực tế có hai số lẻ, như `rows=1.00`, cách đọc thì vẫn vậy.

Có một điều phải nhớ trước khi thử trên máy thật: `EXPLAIN ANALYZE` chạy câu lệnh thật. Đặt nó trước `DELETE` là mất dữ liệu, nên bọc lại:

```sql
BEGIN;
EXPLAIN (ANALYZE, BUFFERS) DELETE FROM bookings WHERE book_date < '2017-01-01';
ROLLBACK;
```

Dữ liệu còn nguyên, nhưng trong lúc chạy vẫn giữ khoá và vẫn ghi đĩa, nên với production thì làm trên một bản sao.

## Chọn giữa Seq Scan, Index Scan và Bitmap Heap Scan

Trên bộ dữ liệu hãng bay, tìm một vé khi chưa có index thì PostgreSQL đọc cả bảng, gọi là Seq Scan: 30.000 page, 98 ms. Có index thì còn 4 page, 0,5 ms. Vì vậy nhiều người cứ thấy chữ Seq Scan là thêm index. Nhưng một báo cáo cần tới 90% bảng thì đọc thẳng từ đầu tới cuối vẫn rẻ hơn, vì khi đi qua index, mỗi dòng có thể phải đọc một page ở vị trí khác.

Khi số dòng ở mức vừa, như 5.404 booking trong một ngày, PostgreSQL dùng Bitmap Heap Scan: gom danh sách page cần đọc rồi đọc theo thứ tự, 17 ms. Index chứa đủ mọi cột câu SQL cần thì có Index Only Scan, khỏi phải vào bảng. Thấy `Heap Fetches` cao ở đó là bảng đang thiếu `VACUUM`.

## Index trên email không dùng được khi WHERE có upper(email)

```java
// Spring Data: findByEmailIgnoreCase(email)
// SQL sinh ra: ... WHERE upper(u.email) = upper(?)
//
// EXPLAIN (ANALYZE, BUFFERS) trên dữ liệu cỡ production:
//   Seq Scan on users (actual time=0.02..41.7 rows=1 loops=1)
//     Filter: (upper(email) = 'AN@X.VN')
//     Rows Removed by Filter: 499999      -> index trên email không dùng được
//
// Sửa bằng migration:
//   CREATE INDEX users_upper_email_idx ON users (upper(email));
//   Index Scan using users_upper_email_idx (actual time=0.03..0.03 rows=1)
```

Index lưu `email`, câu SQL lại tìm `upper(email)`, nên PostgreSQL không dùng được index đó. Hàm `upper` này do Spring Data thêm vào vì `IgnoreCase` trong tên method, đọc code Java thì không thấy. Index phải dựng trên đúng biểu thức mà câu SQL dùng, dựng nhầm trên `lower(email)` là vẫn đọc cả bảng. Vì vậy hãy bật log để xem SQL thật trước khi viết migration.

## Chọn câu SQL cần tối ưu bằng pg_stat_statements

Câu chậm nhất chưa chắc đáng sửa nhất. Bật `pg_stat_statements` rồi xếp theo `total_exec_time`. Câu 20 ms chạy 5.000 lần mỗi phút lấy của database 100 giây mỗi phút, còn câu 2 giây chạy mỗi ngày một lần thì để đó cũng được. Khi thử, dùng dữ liệu cỡ thật, vì với bảng 100 dòng thì planner gần như luôn chọn Seq Scan. [Lab index trên dataset hãng bay](https://steelreed.com/posts/explain-analyze-postgres-thuc-hanh/) có sẵn dữ liệu để bạn làm.

## Bài tập

### Bài 1: Tìm node chậm nhất trong plan Nested Loop

```text
Nested Loop (actual time=5.0..49.0 rows=17 loops=3)
  -> Parallel Seq Scan on bookings b (actual time=4.9..48.5 rows=12 loops=3)
       Filter: (book_date >= '2017-03-01 10:00' AND book_date < '2017-03-01 10:10')
       Rows Removed by Filter: 700000
  -> Index Scan using tickets_book_ref_idx on tickets t (actual time=0.031..0.032 rows=1 loops=37)
```

AI nói "Index Scan on tickets chạy 37 lần nên đây là chỗ chậm". Bạn thấy đúng không, và sửa ở đâu?

::::deep[Lời giải Bài 1]
Không đúng. 37 lần nhưng mỗi lần 0,032 ms, cộng lại khoảng 1,2 ms. Thời gian nằm ở `Parallel Seq Scan on bookings`: ba tiến trình cùng chạy, mỗi cái bỏ đi 700.000 dòng để giữ lại chừng 12 dòng, mất 48,5 ms.

Thêm index trên `bookings(book_date)`. Phần `bookings` thành Index Scan đọc vài page cho khoảng 37 dòng, không cần chạy song song nữa, cả câu xuống dưới 1 ms.
::::

### Bài 2: Truy vấn chậm sau khi nhập 3 triệu dòng

Không deploy, chỉ có job nhập 3 triệu dòng đêm qua. `mean_exec_time` của câu nặng nhất từ 3 ms lên 1.800 ms. Plan ước lượng `rows=1`, thực tế `rows=48000`. AI đề xuất `SET enable_nestloop = off` cho cả database. Bạn làm gì?

::::deep[Lời giải Bài 2]
Xem `last_analyze` và `last_autoanalyze` của bảng trong `pg_stat_user_tables`. Nếu cả hai đều trước đợt nhập thì statistics vẫn mô tả bảng trước khi nhập. Chạy `ANALYZE tickets`, mất vài giây, không chặn ghi, rồi xem lại plan.

Đừng tắt nested loop cho cả database. Mọi câu khác cũng đổi plan theo, và chỗ đoán sai vẫn còn đó.

Để không lặp lại, cho job nhập dữ liệu tự chạy `ANALYZE` ở bước cuối. Nếu vẫn đoán sai vì dữ liệu lệch, ví dụ mọi khách không khai giấy tờ đều mang số `'0000 000000'`, thì đổi giá trị giả đó thành `NULL`.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| execution plan | /ˌeksɪˈkjuːʃn plæn/ | kế hoạch thực thi | "The execution plan shows a sequential scan on a two-million-row table." |
| query planner | /ˈkwɪəri ˈplænə/ | bộ lập kế hoạch truy vấn | "The planner picked a nested loop because it expected a single row." |
| sequential scan | /sɪˈkwenʃl skæn/ | quét tuần tự toàn bảng | "For ninety percent of the table a sequential scan is actually cheaper." |
| index-only scan | /ˈɪndeks ˈəʊnli skæn/ | quét chỉ trên index | "It's an index-only scan, but heap fetches are high because the table hasn't been vacuumed." |
| visibility map | /ˌvɪzəˈbɪləti mæp/ | bản đồ đánh dấu page mà mọi dòng đều hiển thị với mọi transaction | "The visibility map tells Postgres which heap pages it can skip." |
| bitmap heap scan | /ˈbɪtmæp hiːp skæn/ | đọc heap theo bitmap page | "A bitmap heap scan turns random reads into mostly sequential ones." |
| spill to disk | /spɪl tə dɪsk/ | tràn ra đĩa | "The sort spilled to disk because it exceeded work_mem." |
| generic plan | /dʒəˈnerɪk plæn/ | plan dùng chung cho mọi tham số | "After five executions the prepared statement switched to a generic plan." |
