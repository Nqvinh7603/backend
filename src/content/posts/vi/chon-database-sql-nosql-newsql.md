---
title: "Chọn database trong system design: SQL, NoSQL, NewSQL, columnar và time-series"
description: "Team định bỏ PostgreSQL sang Cassandra vì ghi chậm, đo ra thì mọi request đang tranh nhau đúng một dòng. Một máy chịu được bao nhiêu, lúc nào mới cần đổi database, và báo cáo với dữ liệu cảm biến nên để đâu."
date: 2026-11-18
area: system-design
level: senior
access: pro
kind: concept
series: system-design
tags: [database-selection, nosql, newsql, columnar, time-series, contention]
---

> Cụm bài **Dữ liệu trong system design**: **1. Chọn database** · [2. Sharding: shard key và resharding](/posts/sharding-chon-shard-key-va-resharding)

:::summary
Phần lớn hệ thống chạy vừa một PostgreSQL hoặc MySQL, nên hãy đo xem đang nghẽn ở đâu trước khi nghĩ tới chuyện đổi. Nếu nhiều request cùng sửa một dòng thì database nào cũng chậm như nhau, phải sửa thiết kế. Chỉ thêm hệ khác khi có một kiểu truy vấn mà database quan hệ làm dở, như quét hàng trăm triệu dòng để làm báo cáo.
:::

::::sheet
### Giới hạn của một node quan hệ
Biết một node PostgreSQL/MySQL chịu bao nhiêu trước khi nói tới NoSQL. **Contention** (nhiều transaction cùng lock một dòng) kéo giới hạn này xuống mạnh.

| Tải (máy tầm trung) | Mức tối đa (ước lượng) |
| --- | --- |
| Đọc đơn giản theo khoá | ~20.000 QPS |
| Ghi, ít contention | ~1.000 TPS |
| Ghi, nhiều contention | ~200 TPS |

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

### Chọn theo mức contention
Contention cao là giới hạn của bài toán, không của database. **Shard không cứu một dòng nóng**.

| Tình huống | Gợi ý |
| --- | --- |
| Ít contention | NewSQL hoặc shard RDBMS |
| Nhiều contention, vừa phải | Một node, optimistic lock |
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
- Chọn theo "nhiều QPS" mà quên mức contention.
- Insert từng dòng vào ClickHouse: lỗi *too many parts*.
::::

Cuộc họp gần như đã chốt: chuyển bảng đơn hàng từ PostgreSQL sang Cassandra, vì bảng to và ghi chậm. Có người đề nghị đo trước. 50 triệu đơn mỗi ngày là khoảng 580 đơn mỗi giây, giờ cao điểm gấp 5 thành 2.900. Con số không nhỏ, nhưng lúc hệ thống chậm thật thì mới khoảng vài trăm.

Xem kỹ thì mấy phút đó là flash sale, và request nào cũng đang chờ để sửa dòng `product_id = 42`. Sang Cassandra thì vẫn chỉ có một món hàng số 42 cho mọi người tranh nhau, mà đội còn mất luôn transaction đang dùng để trừ kho và tạo đơn cùng lúc.

## Sức của một máy

Để nhẩm nhanh cho một máy tầm trung, có thể lấy mức này: đọc theo khoá khoảng 20.000 lượt mỗi giây, ghi khoảng 1.000 transaction, và khi mọi người tranh một dòng thì chỉ còn chừng 200. Đây là mức thận trọng cho transaction có vài câu lệnh. Máy mạnh và transaction ngắn sẽ đi xa hơn nhiều, nên hãy chạy tải thử với đúng transaction của mình.

Quan trọng là khoảng cách giữa hai số cuối. Cùng một máy, chỉ khác ở chỗ có tranh nhau hay không mà chênh năm lần. Cho nên câu hỏi đầu tiên là request có đụng cùng một dòng không, rồi mới tới có bao nhiêu request.

## Dòng số 42

Tranh nhau vừa phải thì một câu lệnh đúng là đủ. Đừng đọc ra, tính trong Java rồi ghi lại, vì khoá bị giữ lâu hơn và dễ bán lố.

```sql
UPDATE product SET stock = stock - 1 WHERE id = 42 AND stock > 0;  -- 0 dòng: hết hàng

-- Vẫn nghẽn: chia tồn kho thành 10 dòng con, mỗi request chọn một bucket ngẫu nhiên
UPDATE product_stock SET stock = stock - 1
WHERE product_id = 42 AND bucket = ? AND stock > 0;
```

Mười dòng con thì mười người sửa được cùng lúc. Cái giá là lúc gần hết hàng, bucket này trống mà bucket kia còn, phải thử thêm vài bucket trước khi báo hết. Đông hơn nữa thì đặt Redis phía trước để từ chối sớm. Chia shard không giúp gì ở đây, dòng 42 vẫn nằm trọn trên một máy.

## Khi một máy thật sự không đủ

Trước đó còn vài bậc rẻ hơn: sửa truy vấn và index, chuyển dữ liệu cũ đi, thêm cache, thêm replica để đọc, partition bảng lớn. Hết các bậc đó mới tới câu hỏi trong hình.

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

Cần sửa nhiều bản ghi trong một transaction thì ở lại thế giới SQL. Chia shard PostgreSQL hoặc MySQL bằng Citus, Vitess, hoặc dùng NewSQL như TiDB, CockroachDB. Loại sau tự chia dữ liệu mà vẫn giữ transaction xuyên máy, đổi lại mỗi lần commit phải chờ đa số các máy đồng ý, chậm hơn một hai vòng mạng.

Không cần transaction như vậy, ghi rất nhiều và luôn đọc theo một khoá, như tin nhắn theo cuộc trò chuyện, thì Cassandra hay ScyllaDB hợp. Bạn phải nghĩ ra truy vấn trước rồi mới thiết kế bảng, thêm một kiểu tìm mới thường là thêm một bảng. Còn chỉ cần vài thuộc tính linh hoạt cho sản phẩm thì cột `jsonb` của PostgreSQL thường đủ, chưa phải thêm MongoDB.

## Báo cáo và cảm biến

Báo cáo doanh thu hai năm phải quét hàng trăm triệu dòng nhưng chỉ dùng hai ba cột. PostgreSQL lưu theo dòng nên phải kéo cả dòng lên. ClickHouse lưu riêng từng cột, chỉ đọc cột cần và nén rất tốt. Nó không hợp để sửa từng dòng, và insert từng dòng một sẽ sinh ra hàng nghìn phần nhỏ rồi báo lỗi *too many parts*. Hãy chép dữ liệu sang theo lô, còn bản gốc vẫn ở PostgreSQL.

Dữ liệu cảm biến hay metric thì chỉ thêm vào, ít sửa, và cũ thì xoá. TimescaleDB là extension của PostgreSQL, tự cắt bảng theo ngày, nên xoá dữ liệu cũ là bỏ hẳn một mảnh, gần như tức thì:

```sql
SELECT create_hypertable('device_metric', by_range('ts', INTERVAL '1 day'));
SELECT drop_chunks('device_metric', older_than => INTERVAL '90 days');
```

Mỗi hệ thêm vào là thêm một thứ phải backup, theo dõi và có người biết sửa lúc nửa đêm. Đội vài người thì mình sẽ để tất cả trong PostgreSQL tới khi có số đo nói rằng không được nữa.

## Bài tập

### Bài 1: Chuyển hệ thống đặt vé sang MongoDB

AI đề xuất chuyển sang MongoDB "để scale". Tải cao nhất là 300 lượt ghi mỗi giây, mỗi lần đặt vé trừ ghế và tạo booking trong một transaction, cuối ngày có báo cáo doanh thu. Bạn trả lời gì?

::::deep[Lời giải Bài 1]
300 lượt ghi mỗi giây còn trong sức một máy, nên lý do "để scale" chưa có.

Đặt vé cần sửa nhiều bản ghi cùng lúc và nhiều người tranh một ghế. PostgreSQL làm tốt việc đó với UPDATE có điều kiện và transaction ngắn. MongoDB cũng có transaction nhiều document, nhưng chuyển sang thì tốn công mà không được thêm gì. Báo cáo chạy trên replica, sau này quét nặng thì chép sang ClickHouse.

Mình sẽ nói rõ khi nào thì đổi ý: có số đo cho thấy một máy không đủ sau khi đã sửa index, thêm cache và replica.
::::

### Bài 2: Bốn loại dữ liệu

Một ứng dụng có (a) tin nhắn chat, ghi rất nhiều, đọc theo cuộc trò chuyện; (b) danh mục sản phẩm, mỗi loại một bộ thuộc tính; (c) báo cáo doanh thu quét 2 năm; (d) nhiệt độ của 100.000 cảm biến, 10 giây một lần. Đặt mỗi thứ ở đâu?

::::deep[Lời giải Bài 2]
(a) Cassandra hoặc ScyllaDB, partition theo `conversation_id` kèm một mốc thời gian để partition không phình mãi.

(b) PostgreSQL với cột `jsonb`. Đội đã quen MongoDB thì dùng cũng được.

(c) ClickHouse, nạp qua CDC.

(d) TimescaleDB hoặc InfluxDB. 100.000 cảm biến, 10 giây một lần là 10.000 điểm mỗi giây, chỉ thêm vào và xoá theo tuổi.

Đội nhỏ thì bắt đầu với PostgreSQL cho (b), (c), (d), tách ra khi số đo đòi hỏi.
::::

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
