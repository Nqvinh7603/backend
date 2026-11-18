---
title: "Các loại index ngoài B-tree: hash, GIN, GiST, bitmap và LSM-tree"
description: "Khi nào B-tree không đủ: hash và adaptive hash index, GIN cho mảng, jsonb và full-text, GiST cho khoảng thời gian, toạ độ và exclusion constraint chống đặt trùng, bitmap index so với bitmap scan, và LSM-tree cho hệ thống ghi nhiều. Có số đo trên PostgreSQL 16 và MySQL 8.4."
date: 2026-11-18
area: database
level: senior
kind: concept
series: backend-advanced
tags: [gin-index, gist-index, lsm-tree, bitmap-index, full-text-search, exclusion-constraint]
---

> Cụm bài **Index chuyên sâu**: [1. Index bên trong](/posts/index-ben-trong-b-tree-clustered-heap) · **2. Các loại index ngoài B-tree**

B-tree trả lời tốt ba loại câu hỏi: "bằng giá trị này", "nằm trong khoảng này", "sắp xếp theo cột này". Backend còn gặp những câu hỏi có hình dạng khác: bài viết **chứa** tag `kafka`, JSON **có** `featured = true`, tiêu đề **khớp** từ khoá, hai khoảng đặt phòng **chồng nhau**, homestay **gần** điểm này nhất, hay một hệ thống nhận hàng trăm nghìn lượt ghi mỗi giây. Slide của khoá học phân loại index theo cấu trúc dữ liệu (B+tree, hash, inverted, LSM-tree, R-tree, bitmap); bài này đi sâu từng loại: cấu trúc, truy vấn nào dùng được, cái giá khi ghi và các bẫy.

Số liệu đo trên PostgreSQL 16 và MySQL 8.4 chạy bằng Docker trên laptop; hãy nhớ tỉ lệ giữa các phương án hơn là con số tuyệt đối. Nên đọc trước [Index bên trong](/posts/index-ben-trong-b-tree-clustered-heap) và [lab index PostgreSQL](/posts/explain-analyze-postgres-thuc-hanh), bài đó đã đo hash index và BRIN.

## 1. Hash index: phần còn thiếu

Lab trước đã cho thấy hash trên PostgreSQL chỉ nhỉnh hơn B-tree với `=`, không phục vụ range, sort, `UNIQUE` hay nhiều cột. Lý do gốc: hàm băm cố ý **phá thứ tự**, hai khoá kề nhau rơi vào hai bucket bất kỳ, nên không thể "đi tiếp sang khoá kế bên". Hai khoá khác nhau có thể trùng bucket (collision), nên index chỉ trả ứng viên và DB phải so lại giá trị thật.

Phía MySQL, engine MEMORY dùng hash mặc định (mất dữ liệu khi restart). InnoDB thì có **adaptive hash index (AHI)**: bạn không tạo nó, InnoDB tự dựng một bảng băm trong bộ nhớ cho các trang B-tree hay bị tra bằng. Slide nói "clustered index InnoDB không thể là hash" là đúng với cấu trúc trên đĩa, nhưng AHI vẫn là một lớp hash phía trên.

:::pitfall[Adaptive hash index của InnoDB có thể thành điểm nghẽn]{level=senior}
Adaptive hash index (AHI) là bảng băm InnoDB tự dựng trong bộ nhớ cho các trang B-tree hay bị tra bằng. Nó giúp point lookup lặp lại, nhưng mọi thay đổi trên trang đó cũng phải cập nhật AHI, được bảo vệ bằng latch chia theo `innodb_adaptive_hash_index_parts`. Với ghi đồng thời cao, `JOIN` lớn hay `LIKE` quét nhiều trang, chờ latch AHI có thể thành nút cổ chai, và `DROP TABLE` lớn phải dọn các mục AHI. Từ MySQL 8.4 `innodb_adaptive_hash_index` mặc định là `OFF` (lab trên 8.4.11 xác nhận), còn ở 5.7 và 8.0 mặc định là `ON`. Chỉ bật khi đo được lợi ích với tải thật.
:::

## 2. GIN: inverted index cho "chứa phần tử"

### 2.1. Cấu trúc

B-tree trên cột `tags text[]` coi **cả mảng** là một giá trị, chỉ trả lời "mảng bằng đúng mảng này". GIN (Generalized Inverted Index) lật ngược: tách mỗi giá trị thành các phần tử, với mỗi phần tử lưu danh sách dòng chứa nó, gọi là **posting list**. Đây cũng là lõi của [Elasticsearch](/posts/elasticsearch-indexing-co-ban).

```mermaid
flowchart LR
  R1["id 1: {kafka, java}"] --> K2["kafka → [1, 3]"]
  R1 --> K1["java → [1]"]
  R2["id 2: {redis}"] --> K3["redis → [2, 3]"]
  R3["id 3: {kafka, redis}"] --> K2
  R3 --> K3
```

Bên trong, GIN là một B-tree **trên các phần tử**, mỗi lá trỏ tới posting list nén (dài quá thì thành posting tree). `tags @> ARRAY['kafka','redis']` tra hai phần tử rồi lấy giao hai danh sách. GIN trả về một tập dòng không theo thứ tự nào, nên gần như luôn đi kèm **Bitmap Heap Scan**.

### 2.2. Mảng tag

Mỗi bài có 1–4 tag trong 50 tag, phân bố lệch (`tag0` có trong 92.065 bài, `tag49` trong 7.386 bài). GIN trên `tags` chỉ 1,6 MB cho bảng 64 MB.

| Truy vấn | Không index | Có GIN |
| --- | --- | --- |
| `tags @> ARRAY['tag49']` | Parallel Seq Scan 20,8 ms | 3,6 ms |
| `tags @> ARRAY['tag49','tag48']` (156 dòng) | Seq Scan | 0,43 ms |
| `tags && ARRAY['tag49','tag48']` (một trong hai) | Seq Scan | 5,0 ms |
| `'tag49' = ANY(tags)` | Seq Scan 18 ms | **vẫn Seq Scan 18 ms** |

:::pitfall[`'x' = ANY(tags)` không dùng được GIN index trên mảng]{level=mid}
GIN chỉ phục vụ các **toán tử** thuộc operator class của nó; với mảng là `@>`, `<@`, `&&` và `=`. Biểu thức `'tag49' = ANY(tags)` cho cùng kết quả với `tags @> ARRAY['tag49']` nhưng planner không tự đổi: trên bảng 300.000 dòng có GIN, `= ANY` vẫn Seq Scan 18 ms còn `@>` chỉ 3,6 ms. Với JPA/Hibernate hay jOOQ, kiểm tra SQL sinh ra; nếu ORM không hỗ trợ, dùng native query `tags @> CAST(:tags AS text[])`.
:::

### 2.3. jsonb: hai operator class

Với `attrs jsonb` dạng `{"lang": "vi", "author_id": 42, "featured": false}`:

| Operator class | Index gì | Toán tử | Kích thước |
| --- | --- | --- | --- |
| `jsonb_ops` (mặc định) | Từng key và từng value | `@>`, `?`, `?|`, `?&`, `@?`, `@@` | 3,7 MB |
| `jsonb_path_ops` | Hash của cả đường dẫn tới value | `@>`, `@?`, `@@` | 2,7 MB |

`attrs @> '{"author_id": 42}'` chạy 0,07 ms. `attrs ? 'promo'` (có key không) chỉ dùng được `jsonb_ops`. Còn `attrs->>'author_id' = '42'` **không** dùng GIN nào (Seq Scan 33 ms) vì `->>` cộng `=` trên text không thuộc operator class. Cách sửa là expression index B-tree trên đúng biểu thức: `CREATE INDEX ON post (((attrs->>'author_id')::int))`, câu `WHERE (attrs->>'author_id')::int = 42` còn 0,08 ms.

:::tradeoff[GIN trên cả cột jsonb hay expression index trên một key]{level=senior}
- **GIN `jsonb_path_ops` trên cả cột**: một index phục vụ `@>` cho mọi key, kể cả key thêm sau này. Đổi lại chỉ có containment (không range, không sort), ghi chậm hơn, và ước lượng selectivity của `@>` khá thô.
- **Expression B-tree trên một key**: nhỏ, ghi rẻ, hỗ trợ `=`, range và `ORDER BY`, ước lượng tốt. Đổi lại mỗi key một index, và query phải viết **đúng biểu thức** đã index, kể cả phần ép kiểu.
- Thực tế: key có truy vấn nóng, range hoặc sort thì tách thành cột thật (generated column) hoặc expression index; GIN dành cho phần thuộc tính linh hoạt mà người dùng lọc theo tổ hợp tuỳ ý.
:::

### 2.4. Full-text search

`title ILIKE '%kafka%production%'` quét cả bảng: 180 ms. Full-text của PostgreSQL tách văn bản thành **lexeme** (`tsvector`), câu tìm thành `tsquery`, và index `tsvector` bằng GIN:

```sql
ALTER TABLE post ADD COLUMN tsv tsvector
  GENERATED ALWAYS AS (to_tsvector('simple', title)) STORED;
CREATE INDEX post_tsv_gin ON post USING gin (tsv);

SELECT id, title, ts_rank(tsv, q) AS rank
FROM post, websearch_to_tsquery('simple', 'kafka production') q
WHERE tsv @@ q
ORDER BY rank DESC LIMIT 10;
```

5.981 bài khớp; cả câu (gồm xếp hạng từng dòng rồi sort) 22 ms, riêng Bitmap Index Scan 1,9 ms. `websearch_to_tsquery` hiểu cú pháp kiểu Google (`"cụm từ"`, `-loại trừ`, `or`), an toàn hơn `to_tsquery` với chuỗi người dùng gõ.

Với tiếng Việt: PostgreSQL không có cấu hình ngôn ngữ tiếng Việt, nên dùng `'simple'` (không stem) cộng `unaccent` để tìm không dấu (`'Tối ưu Kafka'` thành `'toi' 'uu' 'kafka'`). `unaccent()` không `IMMUTABLE`, đưa thẳng vào generated column sẽ lỗi `generation expression is not immutable`; phải bọc trong một hàm `IMMUTABLE` gọi `unaccent` với dictionary chỉ định rõ. Cần tách từ, đồng nghĩa, gợi ý thì chuyển sang Elasticsearch/OpenSearch.

:::pitfall[Token duy nhất mỗi dòng làm GIN full-text phình to]{level=senior}
GIN lưu mỗi lexeme khác nhau một lần. Nếu văn bản được index chứa thứ gần như duy nhất mỗi dòng (mã đơn, số thứ tự, UUID, URL), mỗi dòng sinh một key mới với posting list một phần tử. Trong lab, tiêu đề có thêm hậu tố `#<id>` làm GIN trên `tsvector` của 300.000 dòng nặng **19 MB**; bỏ hậu tố, cùng dữ liệu còn **2,5 MB**, thời gian tạo index giảm từ 0,8 s xuống 0,28 s. Chỉ đưa vào `tsvector` phần văn bản người dùng thật sự tìm; mã định danh để ở cột riêng với B-tree.
:::

**MySQL** có `FULLTEXT` trên InnoDB (`MATCH ... AGAINST`). Lab trên 100.000 tiêu đề tiếng Việt: `+kafka +production` ra 2.078 dòng, đúng bằng `LIKE`; `+toi` không dấu vẫn khớp "tối" nhờ collation `utf8mb4_0900_ai_ci`; nhưng `+ưu` ra **0 dòng** vì parser mặc định bỏ token ngắn hơn `innodb_ft_min_token_size = 3` ký tự, mà nhiều âm tiết tiếng Việt chỉ có hai ký tự. Parser `ngram` (cụm 2 ký tự, sinh ra cho tiếng Trung, Nhật, Hàn) tìm được "ưu" nhưng index lớn hơn và dễ khớp nhầm. Lần nạp đầu trong lab còn dính bẫy client `mysql` mặc định `latin1`: chuỗi UTF-8 bị mã hoá hai lần và `MATCH` trả 0 dòng cho mọi từ có dấu; luôn đặt `--default-character-set=utf8mb4` hoặc `SET NAMES utf8mb4`.

### 2.5. Cái giá khi ghi: pending list

Một dòng có 4 tag và 3 key JSON nghĩa là GIN phải chèn vào 7 posting list ở 7 chỗ. Để giảm chi phí, GIN mặc định bật `fastupdate`: dòng mới vào một **pending list** chưa sắp xếp, chỉ được gộp vào cấu trúc chính khi list vượt `gin_pending_list_limit` (mặc định 4 MB), khi autovacuum chạy, hoặc khi gọi `gin_clean_pending_list()`. Chèn 300.000 dòng vào bảng có hai GIN (`tags`, `attrs`): không index 0,29 s; `fastupdate = on` 1,07 s; `fastupdate = off` 4,5 s.

:::tradeoff[GIN fastupdate bật hay tắt]{level=senior}
- **Bật** (mặc định): ghi nhanh hơn nhiều (lab: 1,07 s so với 4,5 s cho 300.000 dòng với hai GIN), nhưng mọi truy vấn phải quét thêm pending list, và **câu `INSERT` nào làm list vượt ngưỡng phải tự gộp cả list**, tạo những cú nhảy lớn ở p99 dù độ trễ trung bình đẹp.
- **Tắt**: mỗi lần ghi trả đủ chi phí, độ trễ đều nhưng cao; đọc không phải quét pending list.
- Bảng nạp theo lô hoặc ghi vừa phải: để bật và cho autovacuum dọn đều. Bảng OLTP nhạy với p99: giảm `gin_pending_list_limit` cho riêng index đó hoặc tắt `fastupdate`, rồi đo. Nạp dữ liệu lớn lần đầu thì tạo GIN **sau** khi nạp (lab: 0,14 s cho 300.000 dòng).
:::

## 3. GiST và SP-GiST: khoảng, toạ độ và "gần nhất"

### 3.1. Ý tưởng R-tree

GiST (Generalized Search Tree) là khung dựng cây cân bằng cho mọi kiểu dữ liệu định nghĩa được "hộp bao" và phép "chồng lấn". Ý tưởng R-tree trong slide: mỗi node trong lưu một **hình chữ nhật bao** (bounding box) chứa mọi thứ bên dưới; tìm "cái gì chồng lên vùng này" chỉ đi xuống các nhánh có hộp bao giao với vùng đó. Khác B-tree, các hộp **có thể chồng nhau**, nên một truy vấn có thể đi nhiều nhánh và kết quả từ index cần kiểm tra lại. Với `tstzrange`, "hộp" là đoạn thời gian nhỏ nhất chứa các đoạn con. SP-GiST (space-partitioned) chia không gian thành vùng **không chồng nhau** (quadtree, k-d tree), thường nhỏ hơn với điểm phân bố đều: 8,9 MB so với 13 MB của GiST trên 200.000 điểm.

### 3.2. Exclusion constraint: chống đặt phòng trùng

"Một phòng không có hai booking chồng thời gian" không viết được bằng `UNIQUE`, còn kiểm tra bằng code (`SELECT` rồi `INSERT`) thì có race condition giữa hai transaction (xem [transaction và isolation level](/posts/transaction-isolation-locking)). PostgreSQL có **exclusion constraint**: tổng quát hoá `UNIQUE` thành "không có hai dòng mà mọi toán tử liệt kê đều đúng".

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;  -- cho phép dùng = trên bigint trong GiST

CREATE TABLE room_booking (
  id      bigserial PRIMARY KEY,
  room_id bigint    NOT NULL,
  during  tstzrange NOT NULL,
  EXCLUDE USING gist (room_id WITH =, during WITH &&)
);

INSERT INTO room_booking (room_id, during) VALUES
  (1, tstzrange('2026-12-01 14:00+07', '2026-12-03 12:00+07', '[)')),
  (1, tstzrange('2026-12-03 12:00+07', '2026-12-05 12:00+07', '[)')), -- nối tiếp: OK
  (2, tstzrange('2026-12-01 14:00+07', '2026-12-03 12:00+07', '[)')); -- phòng khác: OK

INSERT INTO room_booking (room_id, during)
VALUES (1, tstzrange('2026-12-02 14:00+07', '2026-12-04 12:00+07', '[)'));
-- ERROR: conflicting key value violates exclusion constraint (SQLSTATE 23P01)
```

Biên `[)` làm khách trả phòng 12:00 và khách nhận phòng 12:00 không bị coi là chồng lấn. Thử đồng thời: session A chèn phòng 7 ngày 10–12 và giữ transaction 2 giây; session B chèn phòng 7 ngày 11–13 **bị chặn chờ** khoảng 1,5 giây, A commit thì B nhận lỗi `23P01`. Ràng buộc đúng cả khi chạy song song, không cần khoá ở tầng ứng dụng. Index GiST của ràng buộc cũng được planner dùng cho truy vấn thường như "phòng nào bận ngày 1/3".

:::pitfall[Index btree_gist trên cột bigint bị bỏ qua khi so với literal int]{level=senior}
Extension `btree_gist` chỉ có toán tử cùng kiểu (`int8 = int8`), không có toán tử khác kiểu như B-tree thường (`int8 = int4`). Trên bảng `room_booking` 200.000 dòng có exclusion constraint `(room_id WITH =, during WITH &&)`, câu `WHERE room_id = 500 AND during && ...` (literal `500` là `int4`) chỉ đưa `during` vào Index Cond, lọc `room_id` sau: 6,4 ms, loại 1.999 dòng. Viết `room_id = 500::bigint` thì cả hai cột vào Index Cond, thành Index Only Scan 0,65 ms. Qua JDBC, tham số `Long` được gửi là `bigint` nên thường không dính; dính khi viết SQL tay hoặc khi entity khai báo `Integer` cho cột `bigint`.
:::

### 3.3. Tìm gần nhất (KNN)

GiST và SP-GiST sắp xếp **theo khoảng cách** ngay trong index với toán tử `<->`:

```sql
CREATE INDEX homestay_loc_gist ON homestay USING gist (loc);  -- loc kiểu point
SELECT id, name FROM homestay ORDER BY loc <-> point(105.85, 21.03) LIMIT 5;
```

Trên 200.000 điểm: SP-GiST 0,03 ms, GiST 0,08 ms, không index thì Parallel Seq Scan cộng top-N sort 30 ms. Index duyệt "hộp gần nhất trước" và dừng khi đủ 5 kết quả. `point` là toạ độ phẳng; khoảng cách thật theo kinh vĩ độ cần PostGIS kiểu `geography`, vẫn dùng GiST bên dưới. MySQL có `SPATIAL INDEX` (R-tree) cho kiểu hình học nhưng không có KNN qua index như `<->`.

## 4. Bitmap index và bitmap scan: hai thứ khác nhau

Slide gợi ý bitmap index cho bài toán "đếm đơn đang PROCESSING". Cần tách hai khái niệm:

- **Bitmap index lưu sẵn** (Oracle, kho dữ liệu dạng cột): mỗi giá trị của cột một chuỗi bit, bit thứ i bằng 1 nếu dòng i có giá trị đó, nén rất tốt. `status = 'PROCESSING' AND region = 'HN'` là AND hai chuỗi bit, đếm là đếm bit 1.
- **Bitmap scan lúc chạy** (PostgreSQL): không có bitmap index trên đĩa. Executor dùng B-tree/GIN/GiST dựng bitmap **trong bộ nhớ** (`Bitmap Index Scan`), có thể AND/OR nhiều bitmap (`BitmapAnd`, `BitmapOr`), rồi đọc heap theo thứ tự vật lý. MySQL không có cả hai; gần nhất là **index merge** (`Using union(idx_author, idx_lang)` cho `author_id = 42 OR lang = 'ja'` trong lab).

:::pitfall[Bitmap index lưu sẵn không dùng cho bảng OLTP]{level=senior}
Trong bitmap index kiểu Oracle, một bit ứng với một dòng nhưng khoá khi cập nhật nằm trên cả một đoạn bitmap phủ rất nhiều dòng. Hai transaction đổi `status` của hai đơn khác nhau có thể tranh cùng một đoạn, gây chờ khoá và deadlock; mỗi lần cập nhật còn phải giải nén và nén lại. Bitmap index chỉ hợp với kho dữ liệu nạp theo lô. Bảng `orders` ghi liên tục thì trên PostgreSQL dùng partial index, bảng đếm tổng hợp, hoặc đẩy báo cáo sang kho dữ liệu riêng.
:::

Trên bảng `orders` 1 triệu dòng có 5.105 đơn PROCESSING: không index, `count(*)` Parallel Seq Scan 43 ms; B-tree `(status)` 6,9 MB cho Index Only Scan 0,37 ms; **partial index** `(id) WHERE status = 'PROCESSING'` chỉ **128 KB** cho Index Only Scan 0,69 ms. Đơn chuyển sang COMPLETED tự rời partial index. Còn `count(*) WHERE status = 'COMPLETED'` (90% bảng) thì không index nào giúp: vẫn Seq Scan 90 ms, đúng như slide nói đừng index cột ít giá trị cho giá trị phổ biến.

## 5. LSM-tree: khi ghi là chính

B-tree cập nhật **tại chỗ**: tìm đúng trang, sửa, ghi trang xuống đĩa. Với tải ghi rất lớn, các lần ghi ngẫu nhiên vào nhiều trang là giới hạn. LSM-tree (Log-Structured Merge tree) **không bao giờ sửa tại chỗ**:

```mermaid
flowchart TB
  W["Ghi (put/delete)"] --> WAL["WAL trên đĩa"]
  W --> M["Memtable trong RAM"]
  M -->|"đầy: flush"| L0["L0: SSTable bất biến"]
  L0 -->|"compaction"| L1["L1"]
  L1 -->|"compaction"| L2["L2: lớn gấp ~10 lần L1"]
  R["Đọc key"] --> M
  R --> BF["Bloom filter từng SSTable"]
  BF --> L0
  BF --> L1
  BF --> L2
```

- **Ghi**: vào memtable (cây sắp xếp trong RAM) và ghi nối tiếp vào WAL. Memtable đầy thì xả ra thành **SSTable**, file bất biến đã sắp xếp theo key. Xoá là ghi một **tombstone**.
- **Đọc**: xem memtable rồi các SSTable từ mới đến cũ; **bloom filter** mỗi file trả lời "chắc chắn không có key này" để bỏ qua file.
- **Compaction**: tiến trình nền gộp SSTable, bỏ bản cũ và tombstone. **Size-tiered** gộp các file cùng cỡ (ghi rẻ, tốn chỗ, đọc phải xem nhiều file; mặc định cũ của Cassandra). **Leveled** giữ mỗi tầng lớn gấp ~10 lần tầng trước, key không chồng nhau trong một tầng (đọc và dung lượng tốt hơn, ghi lại nhiều hơn; mặc định của RocksDB).

:::tradeoff[B-tree hay LSM-tree: ba loại amplification]{level=senior}
- **Write amplification**: B-tree ghi cả trang 8–16 KB cho một thay đổi nhỏ, cộng WAL; LSM ghi tuần tự nhưng mỗi byte bị ghi lại nhiều lần qua các tầng compaction (leveled có thể 10–30 lần). Trên SSD, LSM thường vẫn thắng về thông lượng ghi nhờ ghi tuần tự và nén tốt.
- **Read amplification**: B-tree đọc một đường gốc tới lá (3–4 trang); LSM có thể xem memtable và nhiều SSTable, bloom filter chỉ cứu point lookup, không cứu range scan.
- **Space amplification**: B-tree có trang trống một phần (fill factor, bloat); LSM giữ bản cũ và tombstone tới khi compaction.
- Chọn LSM (RocksDB, Cassandra/ScyllaDB, MyRocks, TiKV, CockroachDB) cho tải ghi chiếm đa số: event, log, time-series, counter. Giữ B-tree (InnoDB, PostgreSQL) cho OLTP nhiều đọc, range scan và truy vấn ad-hoc cần độ trễ đọc ổn định. Sự cố điển hình của LSM là compaction tụt hậu: độ trễ đọc tăng dần và đĩa đầy.
:::

Phần này không có lab; các con số amplification là khoảng thường gặp trong tài liệu RocksDB, cần đo lại với tải thật.

## 6. Chọn loại index theo hình dạng truy vấn

| Hình dạng truy vấn | Ví dụ | PostgreSQL | MySQL |
| --- | --- | --- | --- |
| Bằng, khoảng, sắp xếp | `created_at >= ? ORDER BY created_at` | B-tree | B-tree |
| Phần tử trong mảng | `tags @> '{kafka}'` | GIN | Bảng N–N, hoặc multi-valued index trên JSON (8.0.17+) |
| Chứa trong JSON | `attrs @> '{"featured": true}'` | GIN `jsonb_path_ops` | Multi-valued index / generated column |
| Từ khoá trong văn bản | "kafka production" | GIN trên `tsvector` | `FULLTEXT` |
| Chuỗi con bất kỳ | `LIKE '%abc%'` | GIN `pg_trgm` | Search engine |
| Khoảng chồng lấn, chống trùng | `during && ?` | GiST + exclusion constraint | Khoá + kiểm tra |
| Gần nhất | `ORDER BY loc <-> ?` | GiST / SP-GiST / PostGIS | `SPATIAL` lọc theo vùng |
| Giá trị hiếm trong cột ít giá trị | `status = 'PROCESSING'` | Partial index | Index thường |

## 7. Case study: tìm bài theo tag, từ khoá và thời gian

**Đề bài.** Trang quản trị blog: chọn một tag, gõ từ khoá, chọn "30 ngày gần đây", hiện 20 bài mới nhất. Bảng `post` 300.000 dòng, tăng khoảng 2.000 bài/ngày. Có thêm trang "bài mới nhất của một tag" không có từ khoá.

```sql
SELECT id, title, created_at FROM post
WHERE tags @> ARRAY['tag12']
  AND tsv @@ websearch_to_tsquery('simple', 'kafka production')
  AND created_at >= now() - interval '30 days'
ORDER BY created_at DESC
LIMIT 20;
```

**Các phương án.** (1) Ba index riêng: GIN `tags`, GIN `tsv`, B-tree `created_at`, để planner tự chọn. (2) Một GIN nhiều cột với `btree_gin`: một index nhận cả ba điều kiện, nhưng GIN không trả theo thứ tự nên vẫn phải sort, và ghi đắt hơn. (3) Đưa tìm kiếm sang Elasticsearch đồng bộ qua CDC: ranking và tiếng Việt tốt nhất, nhưng thêm một hệ thống và dữ liệu trễ vài giây.

**Đo phương án 1.** Planner không dùng `BitmapAnd`. Nó bắt đầu từ điều kiện nó tin là chọn lọc nhất (`tsv`, 5.981 dòng), lọc `tags` và `created_at` trên từng dòng heap, ra 34 dòng, sort: 4,9 ms khi dữ liệu trong cache, 176 ms khi cache lạnh (đọc 4.444 trang từ đĩa). Với trang chỉ có tag, plan đổi hẳn: `Index Scan Backward` trên B-tree `created_at`, lọc tag từng dòng, dừng khi đủ 20 bài: 0,13 ms với `tag49`, 0,02 ms với `tag0`.

**Chọn.** Phương án 1: ba index nhỏ, mỗi cái phục vụ nhiều màn hình, đủ nhanh ở 300.000 dòng. Chuyển sang phương án 3 khi cần ranking tốt cho tiếng Việt hoặc khi tìm kiếm chiếm phần lớn CPU của database chính.

:::pitfall[ORDER BY ... LIMIT trên B-tree thời gian có thể quét gần hết index khi bộ lọc quá hiếm]{level=senior}
Với `WHERE tags @> '{x}' ORDER BY created_at DESC LIMIT 20`, planner hay chọn đi ngược B-tree `created_at` và lọc tag từng dòng, vì nó giả định dòng khớp rải đều theo thời gian. Lab: tag phổ biến đọc 67 dòng (0,02 ms), `tag49` (2,5% bảng) đọc 487 dòng (0,13 ms). Nếu tag rất hiếm hoặc các bài có tag đó dồn hết vào quá khứ, plan này phải đi gần hết index mới gom đủ 20 dòng, và độ trễ nhảy từ micro giây lên hàng trăm mili giây trên **cùng một câu SQL**. Theo dõi max time trong `pg_stat_statements` hoặc `auto_explain`; với bộ lọc hiếm, viết lại để planner bắt đầu từ GIN rồi sort tập nhỏ.
:::

## Bài tập

### Bài 1: Chống đặt phòng trùng ở tầng database

**Đề (diễn đạt lại).** Hai khách bấm đặt cùng phòng cùng lúc thỉnh thoảng đều thành công. Chặn ở tầng database và trả HTTP 409 cho người đến sau.

**Lời giải.** Exclusion constraint như mục 3.2, biên `[)`. Ở Spring Boot, lỗi `23P01` đi qua Hibernate thành `DataIntegrityViolationException`; bắt và đổi thành 409:

```java
@Transactional
public Booking book(long roomId, OffsetDateTime checkIn, OffsetDateTime checkOut) {
    try {
        return repo.saveAndFlush(new Booking(roomId, checkIn, checkOut)); // flush để lỗi nổ ở đây
    } catch (DataIntegrityViolationException e) {
        if (e.getMostSpecificCause() instanceof SQLException sql
                && "23P01".equals(sql.getSQLState())) {      // exclusion_violation
            throw new RoomAlreadyBookedException(roomId);    // @ResponseStatus(CONFLICT)
        }
        throw e;
    }
}
```

Nếu không muốn map `tstzrange` trong JPA, lưu `check_in`, `check_out` rồi đặt constraint trên biểu thức `EXCLUDE USING gist (room_id WITH =, tstzrange(check_in, check_out, '[)') WITH &&)`. Phần SQL đã chạy trên PG16, kể cả thử hai session song song; đoạn Java chưa chạy.

### Bài 2: Vì sao ba câu này không dùng index?

**Đề.** Có GIN trên `tags`, GIN `jsonb_path_ops` trên `attrs`, exclusion constraint GiST `(room_id WITH =, during WITH &&)` với `room_id bigint`. Giải thích và sửa:

```sql
SELECT id FROM post WHERE 'tag49' = ANY(tags);
SELECT id FROM post WHERE attrs->>'author_id' = '42';
SELECT 1 FROM room_booking WHERE room_id = 500 AND during && tstzrange('2027-03-01','2027-03-02');
```

**Lời giải (đã chạy).** (1) `= ANY` không thuộc operator class GIN mảng; viết `tags @> ARRAY['tag49']` (18 ms xuống 3,6 ms). (2) `->>` cộng `=` trên text không phải toán tử GIN; viết `attrs @> '{"author_id": 42}'` (0,07 ms) hoặc tạo expression index rồi viết đúng biểu thức (0,08 ms). (3) `500` là `int4` mà `btree_gist` không có `int8 = int4`; viết `500::bigint` (6,4 ms xuống 0,65 ms). Bài học: index được chọn theo **toán tử và kiểu**, không theo tên cột; đọc `Index Cond` và `Filter` trong plan.

## Câu hỏi phỏng vấn

### Junior

:::interview[Vì sao hash index không phục vụ được range hay ORDER BY?]{level=junior}
Hàm băm cố ý rải các khoá gần nhau vào bucket bất kỳ, nên index không giữ thứ tự, không thể đi từ khoá này sang khoá kế tiếp. Hash chỉ trả lời "bằng giá trị này", và vì có collision nên DB vẫn phải so lại giá trị thật.
:::

:::interview[Inverted index là gì?]{level=junior}
Cấu trúc lưu, với mỗi phần tử (từ, tag, key JSON), danh sách các dòng chứa nó, giống mục lục cuối sách. "Chứa X" là tra X; "chứa X và Y" là giao hai danh sách. GIN của PostgreSQL và Elasticsearch đều theo ý tưởng này.
:::

### Mid

:::interview[jsonb_ops và jsonb_path_ops khác nhau thế nào?]{level=mid}
`jsonb_ops` index từng key và value, hỗ trợ `@>` và các toán tử kiểm tra key `?`, `?|`, `?&`. `jsonb_path_ops` index hash của cả đường dẫn, nhỏ hơn và thường nhanh hơn cho `@>` nhưng không hỗ trợ `?`. Cả hai không phục vụ `attrs->>'k' = 'v'`; trường hợp đó cần expression index.
:::

:::interview[Full-text search trong PostgreSQL hoạt động thế nào?]{level=mid}
Văn bản thành `tsvector` (lexeme chuẩn hoá kèm vị trí) theo một cấu hình ngôn ngữ, câu tìm thành `tsquery`, `@@` kiểm tra khớp, GIN trên `tsvector` để tìm nhanh, `ts_rank` để xếp hạng. Thường lưu `tsvector` trong generated column. Tiếng Việt dùng cấu hình `simple` cộng `unaccent`.
:::

:::interview[Exclusion constraint giải quyết gì mà UNIQUE không giải quyết được?]{level=mid}
`UNIQUE` chỉ cấm hai dòng bằng nhau. Exclusion constraint cấm hai dòng mà mọi toán tử liệt kê đều đúng, ví dụ `room_id WITH =, during WITH &&` cấm hai booking cùng phòng chồng thời gian. Nó dùng index GiST và đúng cả khi transaction chạy song song: transaction sau chờ rồi nhận lỗi `23P01`.
:::

:::interview[GIN fastupdate ảnh hưởng gì tới độ trễ?]{level=mid}
Khi bật, dòng mới vào pending list chưa sắp xếp nên ghi rẻ hơn nhiều, nhưng đọc phải quét thêm list, và câu ghi nào làm list vượt `gin_pending_list_limit` phải gộp cả list, tạo đột biến ở p99. Tắt thì độ trễ ghi đều nhưng cao hơn.
:::

### Senior

:::interview[Bitmap index và bitmap heap scan của PostgreSQL khác nhau thế nào?]{level=senior}
Bitmap index (Oracle, kho dữ liệu) lưu trên đĩa, mỗi giá trị một chuỗi bit, rất tốt cho cột ít giá trị nhưng khoá theo đoạn bitmap nên tệ với OLTP ghi đồng thời. PostgreSQL không có loại đó; nó dựng bitmap trong bộ nhớ lúc chạy từ B-tree/GIN/GiST, có thể AND/OR nhiều bitmap, rồi đọc heap theo thứ tự vật lý. "Đếm đơn PROCESSING" trên PG giải bằng partial index.
:::

:::interview[Khi nào chọn storage engine LSM-tree thay vì B-tree?]{level=senior}
Khi tải ghi lớn và chiếm đa số (event, log, time-series, counter), truy cập theo key, cần nén tốt. Phải chấp nhận read amplification (bloom filter chỉ giúp point lookup), write amplification do compaction, dung lượng tạm thời lớn và rủi ro compaction tụt hậu. OLTP nhiều đọc, range scan và truy vấn ad-hoc thì B-tree hợp hơn.
:::

:::interview[Size-tiered và leveled compaction khác nhau thế nào?]{level=senior}
Size-tiered gộp các SSTable cùng cỡ: ghi lại ít nên ghi rẻ, nhưng một key nằm ở nhiều file và cần nhiều chỗ trống khi gộp. Leveled giữ tầng sau lớn gấp ~10 lần tầng trước, file trong một tầng không chồng key: đọc và dung lượng tốt hơn, nhưng mỗi byte bị ghi lại nhiều lần hơn.
:::

:::interview[Bạn thiết kế index cho màn hình tìm bài theo tag, từ khoá, thời gian, mới nhất trước thế nào?]{level=senior}
Bắt đầu bằng index đơn phục vụ được nhiều màn hình: GIN `tags`, GIN `tsvector`, B-tree `created_at`. Đo plan trên dữ liệu thật: planner thường bắt đầu từ điều kiện chọn lọc nhất rồi lọc phần còn lại, hoặc đi ngược B-tree thời gian khi có `LIMIT`. Theo dõi max latency vì plan `ORDER BY ... LIMIT` tệ với bộ lọc hiếm. Khi cần ranking và tiếng Việt tốt hơn thì chuyển sang Elasticsearch đồng bộ bằng CDC.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| inverted index | /ɪnˈvɜːtɪd ˈɪndeks/ | index đảo, từ phần tử tới danh sách dòng | "GIN is an inverted index, so it answers containment queries, not range queries." |
| posting list | /ˈpəʊstɪŋ lɪst/ | danh sách dòng chứa một phần tử | "Each tag maps to a compressed posting list of row IDs." |
| operator class | /ˈɒpəreɪtə klɑːs/ | tập toán tử một index hỗ trợ | "The index wasn't used because `= ANY` isn't in the operator class." |
| containment | /kənˈteɪnmənt/ | quan hệ "chứa" | "Use the containment operator so the GIN index kicks in." |
| exclusion constraint | /ɪkˈskluːʒn kənˈstreɪnt/ | ràng buộc cấm các dòng xung đột | "An exclusion constraint guarantees no overlapping bookings, even under concurrency." |
| bounding box | /ˈbaʊndɪŋ bɒks/ | hộp bao | "Each GiST node keeps a bounding box of everything beneath it." |
| pending list | /ˈpendɪŋ lɪst/ | danh sách chờ gộp của GIN | "A full pending list makes one unlucky insert pay for the cleanup." |
| compaction | /kəmˈpækʃn/ | gộp file nền trong LSM | "If compaction falls behind, read latency creeps up." |
| write amplification | /raɪt ˌæmplɪfɪˈkeɪʃn/ | số lần ghi thực tế trên mỗi lần ghi logic | "Leveled compaction trades write amplification for faster reads." |
| bloom filter | /bluːm ˈfɪltə/ | cấu trúc xác suất kiểm tra "chắc chắn không có" | "Bloom filters let us skip SSTables that can't contain the key." |
| partial index | /ˈpɑːʃl ˈɪndeks/ | index chỉ trên một phần dòng | "A partial index on the PROCESSING rows is fifty times smaller." |

---

*Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
