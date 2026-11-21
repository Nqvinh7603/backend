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

Trong vòng system design, câu "dùng database gì" thường bị trả lời bằng tên sản phẩm yêu thích. Bài này đưa ra một quy trình: ước lượng tải, biết trần của một node quan hệ, rồi chọn họ database theo hình dạng dữ liệu, truy vấn và mức tranh chấp. Phần index, partition một node đã có ở [JOIN và partition](/posts/join-algorithm-va-partition).

:::summary
- Trần thô của một node quan hệ tầm trung: ~20K QPS đọc đơn giản, ~1.000 TPS ghi khi ít tranh chấp, ~200 TPS khi nhiều request cùng tranh một dòng.
- Bảng to: leo thang từ query, index, archive, cache, replica rồi mới partition, shard, đổi database.
- RDBMS khó scale ngang vì: consistency mạnh, join trong một máy, ghi B+tree là random I/O, không tự shard.
- NoSQL đổi consistency và truy vấn linh hoạt lấy khả năng ghi và scale: key-value, document, wide-column, graph, time-series.
- Columnar (ClickHouse) cho báo cáo quét nhiều dòng ít cột; time-series (TimescaleDB) cho metric theo thời gian.
- Bẫy số 1: chọn theo "nhiều QPS" mà quên mức tranh chấp. Nhiều người ghi cùng một dòng thì đổi database không cứu được.

**Hình dung:** chọn database giống chọn xe: xe tải (RDBMS) chở được mọi thứ nhưng chậm khi đông, xe máy (key-value) luồn nhanh nhưng chỉ chở một kiện, xe bồn (columnar) chỉ chở một loại hàng nhưng chở rất nhiều.
:::

::::sheet
### Trần của một node quan hệ
Biết một node PostgreSQL/MySQL chịu bao nhiêu trước khi nói tới NoSQL. **Tranh chấp** (nhiều transaction cùng khoá một dòng) kéo trần xuống mạnh.

| Tải (máy tầm trung) | Trần thô |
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
- Tính peak TPS chia trần để ra số node.
- Bảng to: query, index, archive, cache, replica rồi mới shard.
- NewSQL: ACID xuyên shard, đổi lấy độ trễ đồng thuận.
- NoSQL: thiết kế bảng theo truy vấn, chấp nhận eventual consistency.
### Điểm phỏng vấn
- Vì sao RDBMS khó scale ngang? → Consistency mạnh, join một máy, random I/O, không tự shard.
- Báo cáo doanh thu dùng gì? → Columnar như ClickHouse, insert theo lô.
- Dòng tồn kho nóng, shard có giúp? → Không, chia tồn kho thành nhiều dòng.
### Lỗi thường gặp
- Lấy số pgbench làm trần thật thay vì đo tải thật.
- Chọn theo "nhiều QPS" mà quên mức tranh chấp.
- Insert từng dòng vào ClickHouse: lỗi *too many parts*.
::::

## 1. Trần của một database quan hệ

**Ý chính:** trước khi nói tới NoSQL hay sharding, hãy biết một node PostgreSQL/MySQL chịu được bao nhiêu. Phần lớn hệ thống không vượt trần này.

Con số để ước lượng (thô, phụ thuộc phần cứng và truy vấn):

| Cấu hình | QPS đọc theo khoá | TPS ghi, ít tranh chấp | TPS ghi, nhiều tranh chấp |
| --- | --- | --- | --- |
| Máy tầm trung, bản DB mới | ~20.000 | ~1.000 | ~200 |
| Cloud 4 core, 8 GB, MySQL 5.7 | ~10.000 | ~500 | thấp hơn nữa |

Ở đây **TPS** là transaction nghiệp vụ nhiều câu lệnh kiểu TPC-C (đơn hàng, thanh toán), không phải một câu `INSERT`. **Contention** (tranh chấp) là nhiều transaction cùng cần khoá một dòng, ví dụ cùng trừ tồn kho một sản phẩm hot.

Cách dùng trong phỏng vấn: tính peak QPS/TPS từ yêu cầu, chia cho trần, ra số node hoặc biết ngay "một node đủ". Ví dụ 50 triệu đơn/ngày ≈ 580 đơn/s trung bình, peak ×5 ≈ 2.900 TPS: vượt một node, cần chia ghi.

:::pitfall[Lấy số benchmark làm trần thật]{level=mid}
pgbench hay sysbench trên câu lệnh đơn giản cho ra hàng chục nghìn TPS, nhưng transaction thật có 5–10 câu, index phụ, trigger và tranh chấp. Dùng con số thô ở trên để ước lượng, rồi đo bằng tải thật (k6, Gatling) trước khi kết luận cần scale.
:::

**Bảng to thì làm gì:** đo trước (kích thước, tỉ lệ đọc/ghi, truy vấn chính) rồi leo từng bậc: viết lại query → index → archive dữ liệu cũ → cache → tận dụng song song (parallel query, nhiều worker) → primary-replica → partition/shard → database khác. Chi tiết từng bậc và một case study ở [JOIN và partition](/posts/join-algorithm-va-partition#8-case-study-một-bảng-quá-lớn-thì-làm-gì).

## 2. Vì sao RDBMS khó scale ngang

**Ý chính:** RDBMS được thiết kế cho một máy với consistency mạnh; scale ngang phải tự làm và mất đúng những thứ làm nó dễ dùng (join, transaction).

| Lý do | Giải thích ngắn |
| --- | --- |
| Consistency mạnh | Mỗi commit phải được mọi người đọc sau thấy ngay; trải qua nhiều máy thì cần đồng thuận, rất đắt. |
| Thiết kế nguyên khối | Join, foreign key, transaction giả định mọi dữ liệu ở một chỗ. Chia ra là mất. |
| Random I/O khi ghi | Mỗi insert phải tìm đúng lá B+tree (của PK và mọi index phụ) rồi sửa trang, tức nhiều lần đọc/ghi ngẫu nhiên. |
| Không tự shard | Chia dữ liệu, định tuyến, rebalance đều do ứng dụng hoặc middleware (Vitess, Citus). |

NoSQL đi hướng ngược lại: phân tán từ đầu, nhiều hệ dùng **LSM-tree** (ghi vào bộ nhớ và log tuần tự, sau đó gộp file theo lô) để biến ghi ngẫu nhiên thành ghi tuần tự, và có sẵn auto-sharding (MongoDB, Cassandra).

:::til[Random I/O và sequential I/O chênh nhau hàng chục tới hàng nghìn lần]{level=mid}
Trên HDD, đọc ngẫu nhiên tốn một lần quay đĩa (~10 ms), đọc tuần tự gần như miễn phí. SSD thu hẹp khoảng cách nhưng ghi tuần tự vẫn nhanh hơn nhiều và ít mòn hơn. Vì thế WAL, Kafka và LSM-tree đều "chỉ nối vào cuối".
:::

## 3. Năm họ NoSQL, NewSQL và cách chấm điểm

**Ý chính:** chấm mỗi họ theo cùng các tiêu chí (dễ học, dễ mô hình hoá, throughput, availability, consistency, hệ sinh thái, thiên đọc hay ghi) rồi chọn theo tiêu chí bài toán cần nhất.

Thang 1–5 sao, theo đánh giá phổ biến (mang tính định hướng, không tuyệt đối):

| Họ | Ví dụ | Dễ mô hình | Throughput | Availability | Consistency | Thiên về |
| --- | --- | --- | --- | --- | --- | --- |
| Quan hệ | PostgreSQL, MySQL | 3 | 2 | 1 | 5 | đọc, cân bằng |
| Key-value | Redis, DynamoDB | 1 | 4 | 4 | 2 | đọc |
| Document | MongoDB, Couchbase | 3 | 2 | 3 | 2 | đọc |
| Wide-column | Cassandra, ScyllaDB | 1 | 4 | 4 | 1 | **ghi** |
| Graph | Neo4j, JanusGraph | 2 | 3 | 3 | 3 | đọc |
| Time-series | TimescaleDB, InfluxDB | 2 | 4 | 2 | 3 | ghi |
| NewSQL | TiDB, CockroachDB | 3 | 3 | 3 | cao | cân bằng |

Khi nào nghĩ tới NoSQL: cần throughput đọc/ghi cao, cần scale ngang dễ, **không** cần consistency mạnh giữa các bản ghi, và không cần chức năng đặc biệt của SQL (join phức tạp, ràng buộc). Hai lựa chọn hay gặp:

- **MongoDB** khi mô hình dữ liệu linh hoạt và vẫn cần truy vấn phong phú: thông tin thiết bị IoT, catalog sản phẩm nhiều thuộc tính.
- **ScyllaDB/Cassandra** khi cần ghi rất nhiều và truy vấn theo khoá đã biết trước: tin nhắn, bài đăng, timeline.

**NewSQL** (TiDB, CockroachDB) giữ SQL và transaction ACID nhưng tự shard và tự nhân bản bằng Raft (thuật toán đồng thuận: đa số node đồng ý thì mới commit). Cái giá: chưa đủ ANSI SQL, độ trễ mỗi transaction cao hơn một node vì phải đồng thuận, OLAP còn yếu (TiDB bù bằng TiFlash). **Middleware** (Vitess cho MySQL, Citus cho PostgreSQL) giữ database quen thuộc nhưng thêm một lớp phải vận hành.

:::tradeoff[RDBMS + sharding tự làm, NewSQL hay NoSQL]{level=senior}
- **RDBMS tự shard**: giữ SQL, đội đã quen; nhưng định tuyến, resharding, transaction xuyên shard là việc của bạn.
- **NewSQL**: transaction xuyên shard có sẵn, scale gần tuyến tính khi ít tranh chấp; đổi lại độ trễ cao hơn (1–2 vòng đồng thuận) và đội phải học vận hành hệ mới.
- **NoSQL**: throughput và availability tốt nhất, nhưng phải thiết kế bảng theo truy vấn (query-first) và chấp nhận eventual consistency.
- Chọn theo câu hỏi: "Có cần transaction nhiều bản ghi không?" Không → NoSQL. Có, và dữ liệu vượt một node → NewSQL hoặc middleware.
:::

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

**Ý chính:** OLAP (phân tích: quét hàng triệu dòng, chỉ cần vài cột) chạy nhanh khi dữ liệu lưu theo **cột** thay vì theo dòng, vì chỉ đọc cột cần và nén rất tốt.

Lưu theo dòng: một trang chứa các dòng đầy đủ. Lưu theo cột: mỗi cột là một file riêng, giá trị thứ *i* của mọi file thuộc cùng dòng *i*. Câu `SELECT sum(net_price) FROM fact_sales WHERE date_key = 140102` chỉ đọc hai file cột thay vì cả bảng 20 cột.

Hai kỹ thuật làm nó nhanh:

- **Bitmap theo giá trị**: cột ít giá trị khác nhau (low cardinality) như `product_sk` có một bitmap cho mỗi giá trị (bit thứ *i* = 1 nếu dòng *i* có giá trị đó). `WHERE product_sk IN (29, 30, 74)` là OR ba bitmap rồi đếm số bit 1, CPU làm việc này bằng lệnh popcount, cực nhanh.
- **Run-length encoding** (RLE): bitmap thưa được nén thành "9 số 0, 1 số 1, phần còn lại 0" → tiết kiệm dung lượng nhiều lần.

Cái giá: sửa một dòng giữa dữ liệu đã nén rất khó. Cách giải: ghi vào bộ nhớ trước (giống memtable của LSM), rồi gộp theo lô xuống đĩa. ClickHouse khuyên **insert theo lô lớn** (hàng nghìn tới trăm nghìn dòng mỗi lần), không insert từng dòng.

:::pitfall[Dùng ClickHouse như database giao dịch]{level=senior}
Insert từng dòng tạo hàng nghìn "part" nhỏ, merge không theo kịp và bị lỗi *too many parts*. `UPDATE/DELETE` là mutation chạy nền, viết lại cả part. Đặt ClickHouse sau một hàng đợi (Kafka) hoặc buffer để gom lô, và giữ nguồn sự thật ở OLTP.
:::

## 5. Time-series và search

**Ý chính:** dữ liệu gắn thời gian, chỉ thêm vào, xoá theo tuổi (metric, log thiết bị) hợp với time-series database; tìm theo nội dung văn bản hợp với search engine.

**TimescaleDB** là extension của PostgreSQL. Bạn tạo một **hypertable**, nó tự chia thành nhiều bảng con (**chunk**) theo khoảng thời gian (ví dụ 1 ngày) và tuỳ chọn theo không gian (`device_id`). Lợi ích:

- Insert luôn rơi vào chunk mới nhất, index nhỏ, vừa RAM.
- Xoá dữ liệu cũ = drop chunk (tức thì), không `DELETE` từng dòng.
- Nén chunk cũ theo cột, có continuous aggregate (bảng tổng hợp tự cập nhật).

Mẹo tăng tốc ghi cho workload nặng ghi: gom lô trong bộ nhớ, commit theo lô, ghi song song nhiều worker, và cân nhắc `synchronous_commit = off` (commit trả về trước khi WAL xuống đĩa; mất tối đa vài trăm ms dữ liệu khi crash, nhưng không hỏng dữ liệu). Chỉ dùng cho dữ liệu chấp nhận mất một ít như metric.

**Elasticsearch** nhanh nhờ inverted index (từ → danh sách tài liệu), chạy song song trên nhiều shard/segment, dựa vào filesystem cache, và chấm điểm liên quan để dừng sớm. Chi tiết ở [Elasticsearch indexing cơ bản](/posts/elasticsearch-indexing-co-ban).

:::tradeoff[TimescaleDB hay InfluxDB/Prometheus]{level=mid}
- **TimescaleDB**: vẫn là PostgreSQL (SQL, join với bảng thiết bị, backup quen thuộc); throughput ghi thấp hơn hệ chuyên dụng.
- **InfluxDB/Prometheus**: ghi và nén metric rất tốt, ngôn ngữ truy vấn riêng, join với dữ liệu nghiệp vụ khó.
- Metric hạ tầng → Prometheus. Dữ liệu IoT cần join với thông tin nghiệp vụ → TimescaleDB.
:::

## 6. Chọn theo mức tranh chấp

**Ý chính:** cùng là "cần consistency mạnh", lời giải khác nhau tuỳ request có tranh cùng một dòng hay không. Tranh chấp cao là giới hạn của bài toán, không phải của database.

| Tình huống | Gợi ý |
| --- | --- |
| Consistency mạnh + đồng thời cao + **ít** tranh chấp (mỗi user sửa dữ liệu của mình) | NewSQL (TiDB) hoặc shard RDBMS: chia ra nhiều node là tăng TPS gần tuyến tính. |
| Consistency mạnh + đồng thời vừa + **nhiều** tranh chấp (ví dụ giữ ghế, trừ kho) | Một node RDBMS + optimistic lock / conditional update, giữ transaction ngắn. Xem [optimistic và pessimistic locking](/posts/optimistic-va-pessimistic-locking). |
| Consistency mạnh + đồng thời **rất cao** + nhiều tranh chấp (flash sale) | Đổi cách làm: trừ kho trong Redis bằng Lua, xếp hàng qua queue, chia nhỏ tồn kho thành nhiều "bucket", rồi ghi DB bất đồng bộ. |

:::pitfall[Shard để cứu một dòng nóng]{level=senior}
Mọi request flash sale đều cập nhật dòng `product_id = 42`. Shard theo `product_id` thì dòng đó vẫn nằm trên **một** shard, TPS không đổi. Phải giảm tranh chấp ở tầng thiết kế: tách tồn kho thành N dòng con, gom request trong bộ nhớ, hoặc dùng Redis làm cổng chặn trước.
:::

## Ghi nhớ

- Nói được trần thô của một node quan hệ (QPS, TPS ít/nhiều tranh chấp) và dùng nó để ước lượng số node.
- Giải thích được bốn lý do RDBMS khó scale ngang và LSM-tree giúp NoSQL ghi nhanh thế nào.
- Chọn được họ database cho: tin nhắn chat, catalog sản phẩm, báo cáo doanh thu, metric thiết bị, tìm kiếm sản phẩm.
- Giải thích được vì sao columnar nhanh cho OLAP mà chậm cho update.
- Phân biệt được ba tình huống theo mức tranh chấp và lời giải cho mỗi cái.

## Câu hỏi phỏng vấn

### Mid

:::interview[Khi nào bạn chọn NoSQL thay vì PostgreSQL?]{level=mid}
**Khi truy vấn chính đã biết trước và đi theo khoá, cần throughput hoặc scale ngang vượt một node, và không cần transaction hay ràng buộc giữa nhiều bản ghi.**

Ví dụ tin nhắn chat: luôn đọc theo `channel_id`, ghi rất nhiều, không cần join → Cassandra/ScyllaDB. Ngược lại, đơn hàng + thanh toán cần transaction và báo cáo linh hoạt → PostgreSQL, scale bằng replica/partition trước.
:::

:::interview[Vì sao insert vào bảng có nhiều index trên MySQL chậm dần khi bảng lớn?]{level=mid}
**Mỗi index là một B+tree; mỗi insert phải tìm đúng trang lá trong từng cây, và khi index vượt RAM thì mỗi lần tìm là random I/O xuống đĩa.**

Khoá ngẫu nhiên (UUIDv4) làm tệ hơn vì chèn vào giữa cây, gây page split. Cách giảm: bớt index phụ, khoá tăng dần (UUIDv7, Snowflake), insert theo lô, hoặc dùng hệ LSM cho workload chỉ-ghi.
:::

:::interview[Columnar database nhanh hơn row-store ở đâu và chậm hơn ở đâu?]{level=mid}
**Nhanh khi quét nhiều dòng nhưng ít cột (chỉ đọc file các cột cần, nén tốt, bitmap); chậm khi đọc hay sửa một dòng đầy đủ, vì dòng đó nằm rải rác ở mọi file cột.**

Vì vậy OLTP dùng row-store, báo cáo dùng columnar, nối bằng CDC hoặc Kafka.
:::

:::interview[ACID khác BASE thế nào? Eventual consistency trong thực tế nghĩa là gì?]{level=mid}
**ACID hứa mỗi transaction trọn vẹn, nhất quán, cô lập và bền; BASE (Basically Available, Soft state, Eventually consistent) chấp nhận dữ liệu tạm lệch giữa các bản sao để luôn phục vụ được và scale ngang.**

Eventually consistent nghĩa là nếu ngừng ghi thì mọi bản sao sẽ hội tụ về cùng giá trị, nhưng không hứa khi nào. Thực tế: vừa sửa profile, tải lại vẫn thấy bản cũ; số like nhảy lên xuống; hai người cùng mua được món hàng cuối. Ứng dụng phải tự lo: đọc từ nơi vừa ghi (read-your-writes), thao tác idempotent, giải quyết xung đột (version, last-write-wins) và job đối soát. Nhiều hệ cho chọn mức nhất quán theo từng câu, như Cassandra `QUORUM` hay strongly consistent read của DynamoDB.
:::

:::interview[MongoDB: khi nào embed document con, khi nào tham chiếu (reference)?]{level=mid}
**Embed khi dữ liệu con thuộc về cha, luôn đọc cùng nhau và số lượng có giới hạn; reference khi dữ liệu con tăng không giới hạn, được dùng chung, hoặc hay được đọc và sửa riêng.**

- Embed: một lần đọc là đủ, cập nhật trong một document là atomic. Ví dụ: địa chỉ trong user, các dòng hàng trong đơn hàng.
- Reference: tránh document phình (giới hạn 16 MB) và trùng lặp; đổi lại phải đọc hai lần hoặc dùng `$lookup`. Ví dụ: bình luận của bài viết, sản phẩm trong đơn hàng (chỉ chép lại tên và giá lúc mua).
- Quy tắc: thiết kế theo câu truy vấn, không theo chuẩn hoá. Một mảng có thể dài mãi là dấu hiệu nên tách ra.
:::

### Senior

:::interview[Hệ thống cần 3.000 TPS ghi, consistency mạnh. Bạn chọn gì?]{level=senior}
**Trước tiên hỏi mức tranh chấp: 3.000 TPS rải trên hàng triệu user khác hẳn 3.000 TPS vào cùng vài dòng.**

- Ít tranh chấp: một node khoảng 1.000 TPS nên cần chia ghi. Chọn shard RDBMS theo user (Vitess/Citus) nếu đội mạnh MySQL/PostgreSQL, hoặc TiDB/CockroachDB nếu cần transaction xuyên shard và chấp nhận độ trễ đồng thuận.
- Nhiều tranh chấp: chia node không giúp; giảm tranh chấp bằng thiết kế (tách dòng nóng, Redis + Lua làm cổng, xếp hàng) rồi ghi DB bất đồng bộ.
:::

:::interview[NewSQL có miễn phí không? Cái giá là gì?]{level=senior}
**Không. Mỗi commit cần đa số replica đồng ý (Raft), nên độ trễ ghi cao hơn một node vài ms tới vài chục ms nếu khác vùng, và transaction tranh chấp vẫn phải retry.**

Thêm: chưa đủ ANSI SQL, một số tính năng PostgreSQL/MySQL không có, chi phí vận hành nhiều node, và OLAP cần thành phần riêng. Đáng giá khi dữ liệu và tải ghi vượt một node mà vẫn cần transaction.
:::

:::interview[Bạn thiết kế lưu metric của 1 triệu thiết bị, mỗi 10 giây một điểm, giữ 90 ngày. Database nào và vì sao?]{level=senior}
**Time-series database (TimescaleDB nếu cần join với dữ liệu nghiệp vụ), vì dữ liệu chỉ thêm theo thời gian, đọc theo thiết bị + khoảng thời gian, và xoá theo tuổi.**

Ước lượng: 1M / 10 s = 100K điểm/s, 8,64 tỷ điểm/ngày; ~20 byte/điểm là ~170 GB/ngày, ~15 TB cho 90 ngày khi chưa nén; nén cột (thường ×10) còn ~1,5 TB. Hypertable chunk 1 ngày, nén chunk cũ hơn 2 ngày, retention policy drop chunk sau 90 ngày, continuous aggregate theo phút/giờ cho dashboard. Ghi qua Kafka rồi batch insert.
:::

:::interview[CAP nói gì, và vì sao "MySQL là CA" là cách nói sai?]{level=senior}
**CAP: khi mạng bị chia, hệ phân tán phải chọn trả lời (A) hoặc trả lời đúng bản mới nhất (C). P không phải tuỳ chọn.**

MySQL một node không phân tán nên không thuộc tam giác. Có replica bất đồng bộ thì đọc replica có thể cũ (bỏ C), failover có thể mất ghi. PACELC nhắc thêm: lúc bình thường vẫn phải đổi độ trễ lấy consistency.
:::

:::interview[B-tree và LSM-tree khác nhau thế nào? Vì sao hệ ghi nhiều chọn LSM?]{level=senior}
**B-tree sửa tại chỗ trên page nên đọc nhanh nhưng ghi ngẫu nhiên; LSM-tree ghi tuần tự vào bộ nhớ và file mới rồi gộp sau, nên ghi rất nhanh nhưng đọc và compaction tốn hơn.**

- LSM: ghi vào WAL và memtable, đầy thì flush thành SSTable bất biến; compaction gộp file ở nền. Đọc có thể phải xem nhiều tầng, bloom filter giúp bỏ qua file không chứa key.
- Write amplification (một byte ứng dụng ghi thành bao nhiêu byte xuống đĩa): B-tree ghi lại cả page cho một thay đổi nhỏ; LSM ghi lại dữ liệu nhiều lần qua các vòng compaction, nhưng toàn ghi tuần tự.
- Read amplification (số lần đọc cho một truy vấn): B-tree thấp và ổn định; LSM cao hơn, nhất là range scan. LSM còn có space amplification vì giữ bản cũ tới khi compaction.
- Vì thế log, metrics, message, time series hay dùng LSM (Cassandra, RocksDB, ScyllaDB); OLTP đọc nhiều dùng B-tree (InnoDB, PostgreSQL).
:::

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

---

Ghi chép dựa trên khoá System Design (Ronin Engineer), viết lại theo cách hiểu của mình.
