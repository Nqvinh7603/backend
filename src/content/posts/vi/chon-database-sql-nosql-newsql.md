---
title: "Chọn database trong system design: SQL, NoSQL, NewSQL, columnar và time-series"
description: "Giới hạn của một database quan hệ tính bằng số, vì sao RDBMS khó scale ngang, năm họ NoSQL và NewSQL chấm điểm theo cùng một thước, columnar cho OLAP, time-series cho metric, và cách chọn theo mức tranh chấp (contention)."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: system-design
tags: [database-selection, nosql, newsql, columnar, time-series, contention]
---

> Cụm bài **Dữ liệu trong system design**: **1. Chọn database** · [2. Sharding: shard key và resharding](/posts/sharding-chon-shard-key-va-resharding)

:::summary
```mermaid
flowchart TD
  B{"Cần transaction nhiều bản ghi?"} -->|có| C{"Vừa một node?"}
  C -->|có| D["PostgreSQL / MySQL"]
  C -->|không| E["NewSQL hoặc Vitess/Citus"]
  B -->|không| F{"Truy vấn chính"}
  F -->|"theo khoá, ghi rất nhiều"| G["Cassandra"]
  F -->|"quét nhiều dòng để tổng hợp"| J["ClickHouse"]
  F -->|"metric theo thời gian"| K["TimescaleDB"]
```

- Một node quan hệ tầm trung: ~20K QPS đọc, ~1.000 TPS ghi, ~200 TPS khi tranh một dòng.
- Bảng to: query, index, archive, cache, replica rồi mới partition, shard, đổi database.
- RDBMS khó scale ngang: consistency mạnh, join trong một máy, không tự shard.
- NoSQL đổi consistency và truy vấn linh hoạt lấy khả năng ghi và scale; columnar cho báo cáo, time-series cho metric.
- Tranh chấp cao là giới hạn của bài toán: đổi database không cứu được một dòng nóng.

**Đọc tiếp nếu:** bạn sắp trả lời "dùng database gì" trong vòng system design, hoặc định thêm một database mới vào hệ thống.
:::

::::sheet
### Giới hạn của một node quan hệ
Biết một node PostgreSQL/MySQL chịu bao nhiêu trước khi nói tới NoSQL. **Tranh chấp** (nhiều transaction cùng khoá một dòng) kéo giới hạn này xuống mạnh.

| Tải (máy tầm trung) | Mức tối đa (ước lượng) |
| --- | --- |
| Đọc đơn giản theo khoá | ~20.000 QPS |
| Ghi, ít tranh chấp | ~1.000 TPS |
| Ghi, nhiều tranh chấp | ~200 TPS |

### Vì sao RDBMS khó scale ngang
RDBMS thiết kế cho một máy với **consistency mạnh**; chia ra nhiều máy là mất join và transaction. NoSQL phân tán từ đầu, nhiều hệ ghi bằng **LSM-tree**.

- Commit phải thấy ngay ở mọi nơi: cần đồng thuận
- Join, foreign key giả định dữ liệu một chỗ
- Ghi B+tree là random I/O
- Không tự shard: ứng dụng hoặc Vitess, Citus lo

### Chọn họ database
Hỏi trước: **có cần transaction nhiều bản ghi không**? Rồi chọn theo truy vấn chính.

```mermaid
flowchart TD
  A{"Cần transaction nhiều bản ghi?"} -->|có, vừa một node| B["PostgreSQL / MySQL"]
  A -->|có, vượt một node| C["NewSQL: TiDB, CockroachDB"]
  A -->|không| D{"Truy vấn chính?"}
  D -->|ghi rất nhiều theo khoá| E["Cassandra / ScyllaDB"]
  D -->|thuộc tính linh hoạt| F["MongoDB"]
  D -->|quét để tổng hợp| G["ClickHouse"]
  D -->|metric theo thời gian| H["TimescaleDB"]
```

### Columnar và time-series
OLAP quét hàng triệu dòng nhưng ít cột, nên **lưu theo cột** chỉ đọc cột cần và nén rất tốt. Cái giá: sửa một dòng rất khó.

- ClickHouse: insert theo lô lớn, không từng dòng
- Bitmap và RLE làm `WHERE ... IN` cực nhanh
- TimescaleDB: hypertable chia chunk theo thời gian
- Xoá dữ liệu cũ = drop chunk, tức thì

### Chọn theo mức tranh chấp
Tranh chấp cao là giới hạn của bài toán, không của database. **Shard không cứu một dòng nóng**.

| Tình huống | Gợi ý |
| --- | --- |
| Ít tranh chấp | NewSQL hoặc shard RDBMS |
| Nhiều tranh chấp, vừa phải | Một node, optimistic lock |
| Flash sale | Redis Lua, queue, chia bucket |

### Ghi nhớ
- Lấy peak TPS chia cho mức tối đa của một node để ra số node.
- Bảng to: query, index, archive, cache, replica rồi mới shard.
- NewSQL: ACID xuyên shard, đổi lấy độ trễ đồng thuận.
- NoSQL: thiết kế bảng theo truy vấn, chấp nhận eventual consistency.
### Điểm phỏng vấn
- Vì sao RDBMS khó scale ngang? → Consistency mạnh, join một máy, random I/O, không tự shard.
- Báo cáo doanh thu dùng gì? → Columnar như ClickHouse, insert theo lô.
- Dòng tồn kho nóng, shard có giúp? → Không, chia tồn kho thành nhiều dòng.
### Lỗi thường gặp
- Lấy số pgbench làm giới hạn thật thay vì đo tải thật.
- Chọn theo "nhiều QPS" mà quên mức tranh chấp.
- Insert từng dòng vào ClickHouse: lỗi *too many parts*.
::::

## 1. Vấn đề

Đội định chuyển từ PostgreSQL sang Cassandra vì "bảng đơn hàng to và ghi chậm". Đo lại: 50 triệu đơn/ngày ≈ 580 đơn/s, peak ×5 ≈ 2.900 TPS. Nhưng chỗ nghẽn thật là flash sale: mọi request cập nhật cùng dòng `product_id = 42`. Cassandra không cứu được dòng đó, và đội mất luôn transaction.

## 2. Ý chính

Biết một node chịu bao nhiêu trước khi nói tới NoSQL; phần lớn hệ thống không vượt. Lấy peak TPS chia cho mức tối đa để ra số node. RDBMS thiết kế cho **một máy** với consistency mạnh: join, foreign key, transaction giả định dữ liệu ở một chỗ, nên scale ngang phải tự làm. NoSQL phân tán từ đầu, nhiều hệ dùng **LSM-tree** biến ghi ngẫu nhiên thành ghi tuần tự.

| Họ | Ví dụ | Mạnh | Đổi lại |
| --- | --- | --- | --- |
| Quan hệ | PostgreSQL, MySQL | transaction, join, consistency | scale ghi ngang khó |
| Key-value | Redis, DynamoDB | đọc ghi theo khoá cực nhanh | truy vấn theo khoá là chính |
| Wide-column | Cassandra, ScyllaDB | ghi rất nhiều, availability | thiết kế bảng theo truy vấn, eventual consistency |
| Document | MongoDB | schema linh hoạt | join yếu |
| Columnar | ClickHouse | quét nhiều dòng ít cột, nén tốt | update từng dòng rất tệ |
| NewSQL | TiDB, CockroachDB | ACID xuyên shard, tự shard | độ trễ thêm 1–2 vòng đồng thuận |

### 2.1 Chọn theo tranh chấp thế nào?

| Tình huống | Dùng | Không dùng |
| --- | --- | --- |
| Đồng thời cao, tranh chấp **ít** (mỗi user sửa dữ liệu của mình) | shard RDBMS hoặc NewSQL | một node khi peak vượt giới hạn |
| Đồng thời vừa, tranh chấp **nhiều** (giữ ghế, trừ kho) | một node, conditional update, transaction ngắn | shard: dòng nóng vẫn nằm một shard |
| Đồng thời **rất cao**, tranh chấp nhiều (flash sale) | Redis Lua chặn trước, chia tồn kho thành N dòng con, ghi DB bất đồng bộ | đổi database |

## 3. Trong SQL

```sql
-- Tranh chấp vừa: một câu, không đọc rồi ghi
UPDATE product SET stock = stock - 1 WHERE id = 42 AND stock > 0;  -- 0 dòng: hết hàng

-- Dòng nóng: chia tồn kho thành 10 dòng con, mỗi request chọn một bucket ngẫu nhiên
UPDATE product_stock SET stock = stock - 1
WHERE product_id = 42 AND bucket = ? AND stock > 0;

-- Metric theo thời gian: TimescaleDB chia bảng thành chunk theo ngày
SELECT create_hypertable('device_metric', by_range('ts', INTERVAL '1 day'));
SELECT drop_chunks('device_metric', older_than => INTERVAL '90 days');  -- xoá cũ tức thì
```

::::deep[ClickHouse, Elasticsearch và vì sao "chọn hai trong CAP" dễ hiểu nhầm]
- **Columnar**: mỗi cột là một file, `SELECT sum(net_price) WHERE date_key = ...` chỉ đọc hai cột thay vì 20. Cột cùng kiểu nén rất tốt. Insert từng dòng vào ClickHouse tạo hàng nghìn part nhỏ, lỗi *too many parts*: gom lô qua Kafka hoặc buffer, nguồn sự thật giữ ở OLTP.
- **Elasticsearch** nhanh nhờ inverted index (từ → danh sách tài liệu); không dùng làm nguồn sự thật.
- **CAP**: chỉ khi mạng bị chia cắt mới phải chọn giữa consistency và availability. Lúc bình thường, đánh đổi thật là giữa consistency và latency (PACELC).
::::

## 4. Làm việc với AI

**Giao cho AI:** ước lượng back-of-the-envelope từ số user và hành vi, so bảng tính năng các database, viết load test k6 với transaction thật.

**Tự kiểm trong đề xuất AI viết:**

- [ ] Có con số: peak TPS, kích thước dữ liệu, chia cho giới hạn một node.
- [ ] Đã thử các bậc rẻ (index, archive, cache, replica) trước khi đề xuất đổi database.
- [ ] Nói rõ có cần transaction nhiều bản ghi không, và mất gì khi bỏ nó.
- [ ] Dòng nóng được xử lý bằng thiết kế, không bằng shard.

## 5. Bài tập

### Bài 1: Duyệt đề xuất "chuyển sang MongoDB"

AI đề xuất chuyển hệ thống đặt vé sang MongoDB "để scale". Tải: 300 TPS ghi peak, mỗi lần đặt vé trừ ghế và tạo booking trong cùng transaction, báo cáo doanh thu theo ngày. Bạn trả lời gì?

::::deep[Lời giải Bài 1]
- 300 TPS nằm trong giới hạn một node PostgreSQL/MySQL; không có lý do scale ngang.
- Đặt vé cần transaction nhiều bản ghi và tranh chấp theo ghế: giữ RDBMS, conditional update hoặc optimistic lock, transaction ngắn.
- Báo cáo doanh thu: read replica, hoặc đẩy sang ClickHouse qua CDC nếu quét lớn.
- Đề xuất đổi database khi có số đo cho thấy một node không đủ sau khi đã thử index, cache, replica.
::::

### Bài 2: Chọn database cho bốn tính năng

Một ứng dụng có (a) tin nhắn chat, ghi rất nhiều, đọc theo cuộc trò chuyện; (b) catalog sản phẩm, thuộc tính khác nhau theo loại; (c) báo cáo doanh thu quét 2 năm dữ liệu; (d) nhiệt độ từ 100.000 cảm biến mỗi 10 giây. Chọn họ database cho từng cái, nêu lý do.

::::deep[Lời giải Bài 2]
| Tính năng | Chọn | Lý do |
| --- | --- | --- |
| Chat | Cassandra/ScyllaDB, partition theo `conversation_id` | ghi rất nhiều, đọc theo khoá, không cần transaction |
| Catalog | PostgreSQL với cột `jsonb`, hoặc MongoDB | thuộc tính linh hoạt; PostgreSQL đủ nếu đã dùng |
| Báo cáo | ClickHouse, nạp qua CDC | quét nhiều dòng ít cột |
| Cảm biến | TimescaleDB hoặc InfluxDB | 10.000 điểm/giây, chỉ thêm vào, xoá theo tuổi |

Mỗi database mới là một hệ phải vận hành, backup, giám sát. Đội nhỏ nên bắt đầu bằng PostgreSQL cho (b), (c), (d) rồi tách khi số đo đòi hỏi.
::::

## Tóm tắt

- Một node: ~20K QPS đọc, ~1.000 TPS ghi, ~200 TPS khi tranh một dòng; chia peak ra số node.
- Bảng to: query, index, archive, cache, replica trước khi shard.
- Cần transaction nhiều bản ghi: RDBMS hoặc NewSQL; không cần: NoSQL theo truy vấn chính.
- Columnar cho OLAP, insert theo lô; time-series cho metric, xoá theo chunk.
- Shard không cứu dòng nóng: giảm tranh chấp từ thiết kế.

Đọc thêm: [Sharding: chọn shard key và resharding](/posts/sharding-chon-shard-key-va-resharding).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| contention | /kənˈten.ʃən/ | tranh chấp tài nguyên | "The bottleneck isn't the database, it's contention on a single hot row." |
| scale out | /skeɪl aʊt/ | mở rộng ngang | "Relational databases scale up easily but scale out with a lot of effort." |
| wide-column store | /waɪd ˈkɑː.ləm stɔːr/ | database cột rộng | "Chat messages fit a wide-column store keyed by channel." |
| columnar storage | /kəˈlʌm.nɚ ˈstɔːr.ɪdʒ/ | lưu theo cột | "Columnar storage only reads the columns the query touches." |
| run-length encoding | /rʌn leŋθ ɪnˈkoʊ.dɪŋ/ | nén theo chuỗi lặp | "Low-cardinality columns compress well with run-length encoding." |
| hypertable | /ˈhaɪ.pɚ.teɪ.bəl/ | bảng chia chunk theo thời gian | "A hypertable lets us drop a whole day of data instantly." |
| consensus | /kənˈsen.səs/ | đồng thuận | "Every commit in TiDB waits for a Raft consensus round." |
| query-first modeling | /ˈkwɪr.i fɝːst ˈmɑː.dəl.ɪŋ/ | thiết kế bảng theo truy vấn | "In Cassandra we do query-first modeling, one table per access pattern." |
| eventual consistency | /ɪˈven.tʃu.əl kənˈsɪs.tən.si/ | nhất quán sau cùng | "A like counter can live with eventual consistency." |
| back-of-the-envelope | /bæk əv ðə ˈen.və.loʊp/ | ước lượng nhanh | "A back-of-the-envelope estimate says one node handles this load." |
