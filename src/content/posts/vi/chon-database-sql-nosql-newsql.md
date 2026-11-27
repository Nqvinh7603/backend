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

Trong vòng system design, câu "dùng database gì" hay bị trả lời bằng tên sản phẩm yêu thích. Bài này đi theo quy trình: ước lượng tải, biết giới hạn của một node quan hệ, rồi chọn họ database theo hình dạng dữ liệu, truy vấn và mức tranh chấp. Index và partition trên một node có ở [JOIN và partition](/posts/join-algorithm-va-partition).

:::summary
- Một node quan hệ tầm trung: ~20K QPS đọc, ~1.000 TPS ghi, ~200 TPS khi tranh một dòng.
- Bảng to: query, index, archive, cache, replica rồi mới partition, shard, đổi database.
- RDBMS khó scale ngang: consistency mạnh, join trong một máy, ghi B+tree random I/O, không tự shard.
- NoSQL đổi consistency và truy vấn linh hoạt lấy khả năng ghi và scale.
- Columnar (ClickHouse) cho báo cáo quét nhiều dòng ít cột; time-series (TimescaleDB) cho metric.
- Tranh chấp cao là giới hạn của bài toán: đổi database không cứu được.

**Hình dung:** xe tải (RDBMS) chở mọi thứ nhưng chậm khi đông, xe máy (key-value) luồn nhanh nhưng chở một kiện, xe bồn (columnar) chở một loại hàng nhưng rất nhiều.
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

## 1. Giới hạn của một database quan hệ

**Ý chính:** biết một node PostgreSQL/MySQL chịu bao nhiêu trước khi nói tới NoSQL; phần lớn hệ thống không vượt.

| Cấu hình | QPS đọc theo khoá | TPS ghi, ít tranh chấp | TPS ghi, nhiều tranh chấp |
| --- | --- | --- | --- |
| Máy tầm trung, bản DB mới | ~20.000 | ~1.000 | ~200 |
| Cloud 4 core, 8 GB, MySQL 5.7 | ~10.000 | ~500 | thấp hơn nữa |

Lấy peak TPS chia cho mức tối đa để ra số node. Ví dụ 50 triệu đơn/ngày ≈ 580 đơn/s, peak ×5 ≈ 2.900 TPS: vượt một node, cần chia ghi.

:::pitfall[Lấy số benchmark làm giới hạn thật]{level=mid}
pgbench, sysbench cho hàng chục nghìn TPS trên câu lệnh đơn giản; transaction thật có 5–10 câu, index phụ, trigger và tranh chấp. Đo bằng tải thật (k6, Gatling) trước khi kết luận cần scale.
:::

**Bảng to:** đo trước, rồi leo từng bậc: query → index → archive → cache → song song → primary-replica → partition/shard → database khác ([case study](/posts/join-algorithm-va-partition#8-case-study-một-bảng-quá-lớn-thì-làm-gì)).

::::deep[TPS, contention và các bậc cho bảng to]
- Con số thô, phụ thuộc phần cứng và truy vấn. **TPS** ở đây là transaction nghiệp vụ nhiều câu lệnh kiểu TPC-C (đơn hàng, thanh toán), không phải một câu `INSERT`.
- **Contention** (tranh chấp): nhiều transaction cùng cần khoá một dòng, ví dụ cùng trừ tồn kho một sản phẩm hot.
- Trong phỏng vấn, phép chia peak QPS/TPS cho mức tối đa cũng cho biết ngay "một node đủ".
- Đo trước gồm: kích thước, tỉ lệ đọc/ghi, truy vấn chính. "Song song" là parallel query, nhiều worker; "query" là viết lại query.
::::

## 2. Vì sao RDBMS khó scale ngang

**Ý chính:** RDBMS thiết kế cho một máy với consistency mạnh; scale ngang phải tự làm và mất join, transaction.

| Lý do | Vì sao |
| --- | --- |
| Consistency mạnh | Commit phải thấy ngay ở mọi nơi; nhiều máy thì cần đồng thuận, rất đắt |
| Thiết kế nguyên khối | Join, foreign key, transaction giả định dữ liệu ở một chỗ |
| Random I/O khi ghi | Mỗi insert tìm lá B+tree của PK và mọi index phụ rồi sửa trang |
| Không tự shard | Chia, định tuyến, rebalance do ứng dụng hoặc Vitess, Citus |

NoSQL phân tán từ đầu, có auto-sharding (MongoDB, Cassandra); nhiều hệ dùng **LSM-tree** để biến ghi ngẫu nhiên thành ghi tuần tự.

::::deep[LSM-tree và random vs sequential I/O]
LSM-tree ghi vào bộ nhớ và log tuần tự, sau đó gộp file theo lô.

:::til[Random I/O và sequential I/O chênh nhau hàng chục tới hàng nghìn lần]{level=mid}
Trên HDD, đọc ngẫu nhiên tốn một lần quay đĩa (~10 ms), đọc tuần tự gần như miễn phí. SSD thu hẹp khoảng cách nhưng ghi tuần tự vẫn nhanh hơn nhiều và ít mòn hơn. Vì thế WAL, Kafka và LSM-tree đều "chỉ nối vào cuối".
:::
::::

## 3. Năm họ NoSQL, NewSQL và cách chấm điểm

**Ý chính:** chấm mọi họ theo cùng tiêu chí rồi chọn theo tiêu chí bài toán cần nhất.

Thang 1–5 sao, mang tính định hướng:

| Họ | Ví dụ | Dễ mô hình | Throughput | Availability | Consistency | Thiên về |
| --- | --- | --- | --- | --- | --- | --- |
| Quan hệ | PostgreSQL, MySQL | 3 | 2 | 1 | 5 | đọc, cân bằng |
| Key-value | Redis, DynamoDB | 1 | 4 | 4 | 2 | đọc |
| Document | MongoDB, Couchbase | 3 | 2 | 3 | 2 | đọc |
| Wide-column | Cassandra, ScyllaDB | 1 | 4 | 4 | 1 | **ghi** |
| Graph | Neo4j, JanusGraph | 2 | 3 | 3 | 3 | đọc |
| Time-series | TimescaleDB, InfluxDB | 2 | 4 | 2 | 3 | ghi |
| NewSQL | TiDB, CockroachDB | 3 | 3 | 3 | cao | cân bằng |

:::tradeoff[RDBMS + sharding tự làm, NewSQL hay NoSQL]{level=senior}
| Hướng | Được | Mất |
| --- | --- | --- |
| **RDBMS tự shard** | Giữ SQL, đội đã quen | Định tuyến, resharding, transaction xuyên shard là việc của bạn |
| **NewSQL** (TiDB, CockroachDB) | ACID xuyên shard, tự shard bằng Raft | Độ trễ 1–2 vòng đồng thuận, hệ mới phải học |
| **NoSQL** | Throughput, availability tốt nhất | Thiết kế bảng theo truy vấn (query-first), eventual consistency |

Hỏi: "Có cần transaction nhiều bản ghi không?" Không → NoSQL. Có, vượt một node → NewSQL hoặc middleware.
:::

::::deep[Khi nào NoSQL, giới hạn của NewSQL và middleware]
- Tiêu chí chấm đầy đủ: dễ học, dễ mô hình hoá, throughput, availability, consistency, hệ sinh thái, thiên đọc hay ghi; theo đánh giá phổ biến, không tuyệt đối.
- Nghĩ tới NoSQL khi: cần throughput đọc/ghi cao, scale ngang dễ, **không** cần consistency mạnh giữa các bản ghi, không cần chức năng đặc biệt của SQL (join phức tạp, ràng buộc).
- **MongoDB**: mô hình linh hoạt mà vẫn cần truy vấn phong phú (thiết bị IoT, catalog nhiều thuộc tính). **ScyllaDB/Cassandra**: ghi rất nhiều, truy vấn theo khoá biết trước (tin nhắn, bài đăng, timeline).
- **NewSQL** dùng Raft: đa số node đồng ý mới commit. Cái giá: chưa đủ ANSI SQL, độ trễ mỗi transaction cao hơn một node, OLAP còn yếu (TiDB bù bằng TiFlash). Scale gần tuyến tính khi ít tranh chấp.
- **Middleware** (Vitess cho MySQL, Citus cho PostgreSQL) giữ database quen thuộc nhưng thêm một lớp phải vận hành.
::::

::::deep[CAP, PACELC và vì sao tam giác "chọn hai" dễ gây hiểu nhầm]
Tam giác CAP hay vẽ MySQL ở cạnh CA, MongoDB/HBase ở CP, Cassandra/DynamoDB ở AP. Thực tế:

- **P không phải lựa chọn**: hệ phân tán nào cũng gặp chia mạng. Câu hỏi đúng là "khi chia mạng, bỏ C hay bỏ A".
- Một database đơn node như MySQL không phải "CA", nó chỉ không phân tán. Khi thêm replica bất đồng bộ, nó thành hệ có thể đọc dữ liệu cũ.
- Nhiều hệ chỉnh được theo từng truy vấn: Cassandra với `QUORUM` gần với CP, với `ONE` là AP; MongoDB với `writeConcern: majority` và `readConcern: majority` khác hẳn mặc định.
- **PACELC** bổ sung: khi **không** có chia mạng (E — else), hệ vẫn phải chọn giữa độ trễ (L) và consistency (C). Đây mới là đánh đổi bạn gặp hằng ngày.

**Consistency trong ACID khác consistency trong CAP**: ACID-C là "dữ liệu thoả mọi ràng buộc", CAP-C là "mọi lần đọc thấy lần ghi mới nhất" (linearizability).
::::

```mermaid
flowchart TD
  A[Bài toán dữ liệu] --> B{Cần transaction nhiều bản ghi?}
  B -->|Có| C{Vừa một node, kể cả replica?}
  C -->|Có| D[PostgreSQL / MySQL]
  C -->|Không| E[NewSQL hoặc Vitess/Citus]
  B -->|Không| F{Truy vấn chính}
  F -->|Theo khoá, ghi rất nhiều| G[Cassandra / ScyllaDB]
  F -->|Theo khoá, cần cực nhanh| H[Redis / DynamoDB]
  F -->|Linh hoạt, nhiều thuộc tính| I[MongoDB]
  F -->|Quét nhiều dòng để tổng hợp| J[ClickHouse]
  F -->|Metric theo thời gian| K[TimescaleDB]
  F -->|Full-text| L[Elasticsearch]
```

## 4. Columnar storage cho báo cáo

**Ý chính:** OLAP quét hàng triệu dòng nhưng ít cột; lưu theo **cột** thì chỉ đọc cột cần và nén rất tốt.

Mỗi cột là một file riêng: `SELECT sum(net_price) FROM fact_sales WHERE date_key = 140102` chỉ đọc hai file cột thay vì cả bảng 20 cột.

| Kỹ thuật | Làm gì |
| --- | --- |
| Bitmap theo giá trị | `WHERE product_sk IN (29, 30, 74)` = OR ba bitmap rồi đếm bit (popcount) |
| Run-length encoding (RLE) | Bitmap thưa nén thành "9 số 0, 1 số 1, còn lại 0" |

Cái giá: sửa một dòng giữa dữ liệu đã nén rất khó. ClickHouse khuyên **insert theo lô lớn**, không từng dòng.

:::pitfall[Dùng ClickHouse như database giao dịch]{level=senior}
Insert từng dòng tạo hàng nghìn "part" nhỏ, merge không kịp: lỗi *too many parts*. Đặt ClickHouse sau Kafka hoặc buffer để gom lô; nguồn sự thật giữ ở OLTP.
:::

::::deep[Lưu theo cột chi tiết]
- Lưu theo dòng: một trang chứa các dòng đầy đủ. Lưu theo cột: giá trị thứ *i* của mọi file cột thuộc cùng dòng *i*.
- Bitmap dùng cho cột low cardinality như `product_sk`: mỗi giá trị một bitmap, bit thứ *i* = 1 nếu dòng *i* có giá trị đó. CPU đếm bit 1 bằng lệnh popcount, cực nhanh. RLE tiết kiệm dung lượng nhiều lần.
- Cách giải bài toán update: ghi vào bộ nhớ trước (giống memtable của LSM), rồi gộp theo lô xuống đĩa. Lô ClickHouse cỡ hàng nghìn tới trăm nghìn dòng mỗi lần.
- `UPDATE/DELETE` trong ClickHouse là mutation chạy nền, viết lại cả part.
::::

## 5. Time-series và search

**Ý chính:** dữ liệu gắn thời gian, chỉ thêm vào, xoá theo tuổi hợp với time-series; tìm theo văn bản hợp với search engine.

**TimescaleDB** (extension của PostgreSQL) chia **hypertable** thành **chunk** theo thời gian (ví dụ 1 ngày), tuỳ chọn theo `device_id`.

| Lợi ích | Vì sao |
| --- | --- |
| Insert nhanh | Luôn rơi vào chunk mới nhất, index nhỏ, vừa RAM |
| Xoá cũ tức thì | Drop chunk, không `DELETE` từng dòng |
| Nén, tổng hợp | Nén chunk cũ theo cột; continuous aggregate tự cập nhật |

**Elasticsearch** nhanh nhờ inverted index (từ → danh sách tài liệu), xem [Elasticsearch indexing cơ bản](/posts/elasticsearch-indexing-co-ban).

:::tradeoff[TimescaleDB hay InfluxDB/Prometheus]{level=mid}
| | TimescaleDB | InfluxDB/Prometheus |
| --- | --- | --- |
| Mạnh | Vẫn là PostgreSQL: SQL, join bảng thiết bị, backup quen | Ghi và nén metric rất tốt |
| Yếu | Throughput ghi thấp hơn hệ chuyên dụng | Ngôn ngữ riêng, khó join dữ liệu nghiệp vụ |
| Dùng cho | IoT cần join nghiệp vụ | Metric hạ tầng (Prometheus) |
:::

::::deep[Tăng tốc ghi time-series và vì sao Elasticsearch nhanh]
- Workload nặng ghi: gom lô trong bộ nhớ, commit theo lô, ghi song song nhiều worker.
- `synchronous_commit = off`: commit trả về trước khi WAL xuống đĩa; crash mất tối đa vài trăm ms dữ liệu nhưng không hỏng dữ liệu. Chỉ dùng cho dữ liệu chấp nhận mất một ít như metric.
- Elasticsearch còn chạy song song trên nhiều shard/segment, dựa vào filesystem cache, và chấm điểm liên quan để dừng sớm.
::::

## 6. Chọn theo mức tranh chấp

**Ý chính:** cùng "cần consistency mạnh", lời giải khác hẳn tuỳ request có tranh cùng một dòng hay không.

| Đồng thời / tranh chấp | Gợi ý |
| --- | --- |
| Cao / **ít** (mỗi user sửa dữ liệu của mình) | NewSQL (TiDB) hoặc shard RDBMS: TPS tăng gần tuyến tính |
| Vừa / **nhiều** (giữ ghế, trừ kho) | Một node + [optimistic lock](/posts/optimistic-va-pessimistic-locking) / conditional update, transaction ngắn |
| **Rất cao** / nhiều (flash sale) | Trừ kho bằng Redis Lua, queue, chia "bucket", ghi DB bất đồng bộ |

:::pitfall[Shard để cứu một dòng nóng]{level=senior}
Mọi request flash sale cập nhật dòng `product_id = 42`; shard theo `product_id` thì dòng đó vẫn nằm trên **một** shard. Phải giảm tranh chấp từ thiết kế: tách tồn kho thành N dòng con, gom request trong bộ nhớ, hoặc dùng Redis chặn trước.
:::

## Ghi nhớ

- [ ] Giới hạn một node: ~20K QPS đọc, ~1.000 / ~200 TPS ghi; chia peak ra số node.
- [ ] Bảng to: query, index, archive, cache, replica trước khi shard.
- [ ] Bốn lý do RDBMS khó scale ngang; LSM-tree giúp NoSQL ghi nhanh.
- [ ] Chọn họ cho: chat, catalog, báo cáo doanh thu, metric thiết bị, tìm kiếm sản phẩm.
- [ ] Columnar nhanh cho OLAP, chậm cho update; ClickHouse insert theo lô.
- [ ] Ba tình huống tranh chấp và lời giải; shard không cứu dòng nóng.

Đọc thêm cho thời AI: [RAG với PostgreSQL và pgvector](/posts/rag-postgresql-pgvector), khi nào pgvector trong database chính là đủ, khi nào cần vector DB riêng.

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
