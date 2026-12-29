---
title: "JOIN chạy thế nào (nested loop, hash join, merge join) và khi nào partition bảng"
description: "Cùng một câu JOIN trên vài triệu dòng, cách ghép này mất 3,7 giây, cách kia 0,7 giây. Đọc plan để biết database đang ghép kiểu gì, tránh bẫy LEFT JOIN, và biết lúc nào chia bảng theo tháng thật sự có lợi."
date: 2026-11-18
area: database
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [nested-loop-join, hash-join, merge-join, table-partitioning, partition-pruning, sharding]
---

> Cụm bài **Tối ưu truy vấn**: [1. SQL chạy thế nào và đọc execution plan](/posts/sql-chay-the-nao-va-execution-plan) · [2. Lab index PostgreSQL trên dataset hãng bay](/posts/explain-analyze-postgres-thuc-hanh) · **3. Thuật toán JOIN và partition**

:::summary
Nested loop tra từng dòng nên hợp khi ít dòng và bảng trong có index. Hash join dựng một bảng băm từ bên nhỏ nên hợp khi ghép phần lớn hai bảng, miễn là đủ bộ nhớ. Partition chỉ làm câu truy vấn nhanh lên khi câu đó lọc theo đúng cột dùng để chia, và nó không giúp database ghi được nhiều hơn.
:::

::::sheet
### So sánh nested loop, hash join và merge join
Không cách ghép nào luôn nhanh nhất. **Optimizer** chọn theo số dòng nó ước lượng và index đang có.

| Thuật toán | Cần gì | Hợp khi |
| --- | --- | --- |
| Nested loop | Index ở bảng trong | Ít dòng, có `LIMIT` |
| Hash join | Bộ nhớ (`work_mem`) | Join phần lớn hai bảng lớn |
| Merge join | Hai bên đã xếp theo cột nối | Có index hai bên (MySQL không có) |

### Hash join dựng bảng băm rồi tra từng dòng
Hash join đọc bảng nhỏ để dựng bảng băm (build), rồi đọc bảng lớn và tra từng dòng (probe). Nó không cần index, nhưng thiếu bộ nhớ thì ghi tạm xuống đĩa.

```mermaid
flowchart TD
  S["Input nhỏ"] -->|build| H["Hash table theo khoá join"]
  L["Input lớn, từng dòng"] -->|probe| H
  H --> R["Dòng khớp"]
  H -.->|"vượt work_mem"| D["Tràn đĩa: Batches > 1"]
```

### Điều kiện ở WHERE làm LEFT JOIN mất dòng
Khi `WHERE` so sánh một cột của bảng phải, các dòng không khớp mang NULL sẽ bị loại. Hãy đặt điều kiện đó ở `ON`.

```sql
-- Sai: mất user chưa có đơn
SELECT u.id, o.id FROM users u
LEFT JOIN orders o ON o.user_id = u.id
WHERE o.status = 'PAID';
-- Đúng: lọc ở ON
LEFT JOIN orders o ON o.user_id = u.id
               AND o.status = 'PAID';
```

### Khác nhau giữa partition và sharding
**Partition** chia bảng thành nhiều bảng con trong một server để đọc ít hơn, xoá dữ liệu cũ nhanh. **Sharding** chia ra nhiều server để ghi nhiều hơn.

- Đếm một tháng từ 188 ms còn 11,6 ms nhờ **partition pruning**
- Bỏ một tháng: `DELETE` mất 316 ms, `DETACH` mất 2 ms
- Khoá chính và unique phải chứa cột dùng để chia
- Câu không lọc theo cột đó phải tìm cả 15 partition

### Thứ tự xử lý khi bảng quá lớn
Đo trước rồi làm từng bước, chưa đủ mới sang bước sau. Bước sau tốn công và khó quay lại hơn.

```mermaid
flowchart TD
  A["Viết lại query"] --> B["Index"]
  B --> C["Archive"]
  C --> D["Cache"]
  D --> E["Read replica"]
  E --> F["Partition, shard"]
  F --> G["Database khác"]
```

### Ghi nhớ
- Nested loop cần index ở bảng trong.
- Hash join không cần index nhưng cần đủ bộ nhớ.
- Partition nằm trong một server, sharding dùng nhiều server.
- Thử index, dọn dữ liệu cũ, cache trước khi sharding.
### Điểm phỏng vấn
- Khi nào hash join nhanh hơn? → Khi ghép phần lớn hai bảng lớn theo điều kiện bằng.
- `Batches: 4` ở node Hash nghĩa là gì? → Bảng băm không vừa bộ nhớ, phải ghi xuống đĩa.
- Partition `orders` theo ngày mất gì? → Unique phải kèm ngày, câu không lọc theo ngày chậm đi.
### Lỗi thường gặp
- Lọc bảng bên phải của `LEFT JOIN` ở `WHERE`.
- Partition bảng nhỏ hoặc bảng chủ yếu được tra theo id.
- Quên rằng `work_mem` tính cho từng node Sort, Hash trong câu.
::::

Ghép 2,1 triệu booking với 3,1 triệu vé trên PostgreSQL. Để database tự chọn, nó dùng hash join và xong trong 0,7 giây. Bắt nó dùng nested loop thì mất 3,7 giây. Rồi thử lọc còn chừng 6% số booking trước khi ghép: hai cách gần như bằng nhau, đều quanh 0,4 giây.

Câu SQL không nói phải ghép kiểu gì, database tự quyết theo số dòng nó đoán sẽ gặp. Đoán trúng thì bạn không cần quan tâm. Đoán sai thì một trang đang chạy bỗng treo, và lúc đó bạn phải đọc được plan.

## Nested loop join hợp khi ít dòng và bảng trong có index

Nested loop lấy từng dòng của bảng ngoài rồi sang bảng trong tìm dòng khớp. Đây là plan của câu đã lọc:

```text
Nested Loop  (actual time=1.378..428.104 rows=196171 loops=1)
  ->  Seq Scan on bookings b  (rows=132789)
  ->  Index Only Scan using tickets_book_ref_idx on tickets t  (actual time=0.002..0.002 rows=1 loops=132789)
```

Một lần tìm chỉ 0,002 ms, nghe như không đáng kể. Nhưng `loops=132789`, nhân lên là khoảng 270 ms. Con số `actual time` ở node trong là của một lần lặp, nên luôn nhớ nhân với `loops`.

Vì vậy nested loop rất hợp với màn hình chỉ cần vài chục dòng, nhất là có `LIMIT`. Nó cần index trên cột nối của bảng trong; thiếu thì mỗi dòng bên ngoài là một lần quét hết bảng trong. Lỗi hay gặp trên production là planner đoán bên ngoài có 10 dòng, thật ra có 100.000. Thấy hai số `rows` ước lượng và thực tế lệch nhau xa thì việc đầu tiên là chạy `ANALYZE` cho bảng để cập nhật thống kê.

## Hash join cần đủ work_mem để không ghi tạm xuống đĩa

Hash join đọc bên nhỏ trước, dựng thành một bảng băm trong bộ nhớ. Sau đó đọc bên lớn một lượt, dòng nào cũng tra vào bảng đó.

```mermaid
flowchart LR
  subgraph Build["1. Build: input nhỏ"]
    C["bookings đã lọc"] --> H["Hash table theo book_ref"]
  end
  subgraph Probe["2. Probe: input lớn"]
    T["tickets 3,1 triệu dòng"] --> L{"có trong bảng?"}
  end
  H -.-> L
  L -->|"có"| O["Trả dòng ghép"]
```

```text
Hash Join  (actual time=148.566..728.749 rows=196171 loops=1)
  ->  Seq Scan on tickets t  (rows=3100000)
  ->  Hash  (rows=132789)  Buckets: 262144  Batches: 1  Memory Usage: 7106kB
```

Nó không cần index, chỉ cần đủ bộ nhớ. `Batches: 1` nghĩa là bảng băm nằm gọn trong bộ nhớ. Hạ `work_mem` xuống 1 MB, cùng câu này ra `Batches: 4` kèm `temp written`: nó phải chia nhỏ rồi ghi tạm xuống đĩa.

Thấy vậy, nhiều người tăng `work_mem` cho cả server. Con số đó tính cho từng node Sort hay Hash của từng câu. 200 connection, mỗi câu ba node, 256 MB một node thì không server nào chịu nổi. Hãy `SET LOCAL work_mem` trong transaction của riêng job báo cáo.

PostgreSQL còn cách thứ ba là merge join. Khi hai bên đã xếp sẵn theo cột nối, thường nhờ index, nó đọc cả hai từ đầu tới cuối và ghép dần. MySQL không có cách này. Hash join thì MySQL có từ 8.0.18.

## Điều kiện ở WHERE làm LEFT JOIN mất dòng

Ngoài tốc độ, câu JOIN còn phải trả về đúng dòng. Lỗi JOIN dễ lọt qua review nhất nằm ở chỗ đặt điều kiện:

```sql
-- Mọi khách, kèm đơn PAID nếu có: điều kiện ở ON
SELECT c.name, o.id FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id AND o.status = 'PAID';
-- An | 10    Binh | NULL    Chi | NULL

-- Điều kiện ở WHERE: NULL = 'PAID' không đúng, khách không có đơn bị loại
SELECT c.name, o.id FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id
WHERE o.status = 'PAID';
-- An | 10            (plan ra Hash Join, không còn Hash Left Join)
```

`WHERE` chạy sau khi ghép. Khách không có đơn mang `o.status` là NULL, không qua được phép so sánh nên bị loại khỏi kết quả. Điều kiện về bảng bên phải thì để ở `ON`.

## Partition bảng theo tháng có lợi khi nào

Bảng lớn lên, sẽ có người đề nghị partition. Đó là chia một bảng thành nhiều bảng con trong cùng một server, theo giá trị của một cột:

```sql
CREATE TABLE bookings_p (
  book_ref char(6) NOT NULL, book_date timestamptz NOT NULL, total_amount numeric(10,2) NOT NULL,
  PRIMARY KEY (book_ref, book_date)            -- bắt buộc chứa partition key
) PARTITION BY RANGE (book_date);
CREATE TABLE bookings_p_201703 PARTITION OF bookings_p
  FOR VALUES FROM ('2017-03-01') TO ('2017-04-01');
```

Đếm booking của một tháng từ 188 ms xuống 11,6 ms, vì database bỏ qua các tháng khác. Bỏ một tháng cũ thì càng rõ: `DELETE` mất 316 ms và để lại dòng chết chờ `VACUUM` dọn, `DETACH PARTITION` mất 2 ms.

Đổi lại, tra một booking theo `book_ref` giờ phải tìm trong cả 15 bảng con, vì câu đó không nói tháng nào. Khoá chính cũng buộc phải kèm `book_date`, nên database không còn bảo đảm `book_ref` là duy nhất trên toàn bảng.

Mình chỉ partition khi các câu chính đều lọc theo cột chia, hoặc khi phải xoá dữ liệu cũ đều đặn. Còn khi một server không ghi kịp nữa thì partition không giúp gì. Lúc đó phải chia ra nhiều server (sharding), và nên thử hết index, dọn dữ liệu cũ, cache trước đã, vì chia rồi khó quay lại.

## Bài tập

### Bài 1: Sửa báo cáo LEFT JOIN bị mất 8.600 khách

Báo cáo "mọi khách hàng và doanh thu tháng này" đang ra 12.000 dòng. AI sửa một chút, ghi "chỉ thêm điều kiện thời gian", báo cáo còn 3.400 dòng. Sửa thế nào, và bạn thêm kiểm tra gì để lần sau không lọt?

```sql
SELECT c.id, c.name, coalesce(sum(o.total), 0) AS revenue
FROM customers c LEFT JOIN orders o ON o.customer_id = c.id
WHERE o.created_at >= date_trunc('month', now())
GROUP BY c.id, c.name;
```

::::deep[Lời giải Bài 1]
Khách không mua gì trong tháng bị `WHERE` loại, chỉ còn 3.400 khách có đơn. `coalesce` ở trên thành thừa, đó cũng là dấu hiệu để nhận ra lúc review.

Đưa điều kiện lên `ON`: `LEFT JOIN orders o ON o.customer_id = c.id AND o.created_at >= date_trunc('month', now())`.

Kiểm tra: số dòng của báo cáo phải bằng `count(*)` của `customers`. Trong test, tạo một khách không có đơn nào và một khách chỉ có đơn tháng trước, cả hai phải ra doanh thu 0.
::::

### Bài 2: Chọn index hay partition cho bảng 800 triệu dòng

Bảng `bookings` 800 triệu dòng, 600 GB. API "lịch sử đặt chỗ của hành khách" có p95 từ 50 ms lên 900 ms. Nó lọc theo `passenger_id`, sắp theo `book_date DESC`, phân trang bằng `OFFSET`. AI đề xuất partition theo tháng của `book_date`. Bạn đồng ý không?

::::deep[Lời giải Bài 2]
Chưa. API lọc theo `passenger_id` mà không nói tháng nào, nên mỗi lần gọi phải tìm trong mọi partition, có khi chậm hơn bây giờ.

Tạo index `(passenger_id, book_date DESC)` trước, rồi đổi `OFFSET` sang keyset: `WHERE passenger_id = :id AND book_date < :last ORDER BY book_date DESC LIMIT 20`. Thêm `book_ref` làm cột phụ nếu một khách có thể có hai booking cùng thời điểm. Đo lại p95, thường tới đây là đủ.

Mình đổi ý khi công ty yêu cầu chỉ giữ dữ liệu vài năm. Lúc đó partition theo tháng đáng làm vì bỏ dữ liệu cũ rất rẻ, còn index trên thì tạo ở từng partition.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| nested loop join | /ˈnestɪd luːp dʒɔɪn/ | join bằng vòng lặp lồng | "A nested loop is fine here because the outer side has only a few rows." |
| hash join | /hæʃ dʒɔɪn/ | join bằng bảng băm | "For a large report the planner switched to a hash join." |
| build side | /bɪld saɪd/ | phía dựng bảng băm | "The smaller input should be the build side." |
| merge join | /mɜːdʒ dʒɔɪn/ | join bằng trộn hai dãy đã sắp xếp | "Both inputs come sorted from indexes, so a merge join needs no sort." |
| partition pruning | /pɑːˈtɪʃn ˈpruːnɪŋ/ | bỏ qua partition không liên quan | "Partition pruning only works if the query filters on the partition key." |
| partition key | /pɑːˈtɪʃn kiː/ | cột dùng để chia partition | "Every unique constraint has to include the partition key." |
| sharding | /ˈʃɑːdɪŋ/ | chia dữ liệu qua nhiều server | "Sharding spreads write load, but cross-shard joins get expensive." |
| join decomposition | /dʒɔɪn ˌdiːkɒmpəˈzɪʃn/ | tách join thành nhiều câu | "Join decomposition makes per-entity caching more effective." |
