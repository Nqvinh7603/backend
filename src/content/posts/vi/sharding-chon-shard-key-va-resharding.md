---
title: "Sharding trong system design: chọn shard key, bốn case study và resharding"
description: "Khi nào thật sự cần shard, range vs hash vs consistent hashing, ba tính chất của shard key tốt, bốn case study (đơn hàng, giao dịch thanh toán, metric thiết bị, tin nhắn Discord), ID toàn cục, truy vấn xuyên shard và cách resharding không downtime bằng logical shard."
date: 2026-11-18
area: system-design
level: senior
access: pro_only
kind: concept
series: system-design
tags: [sharding, shard-key, consistent-hashing, resharding, snowflake-id]
---

> Cụm bài **Dữ liệu trong system design**: [1. Chọn database](/posts/chon-database-sql-nosql-newsql) · **2. Sharding: shard key và resharding**

:::summary
```mermaid
flowchart LR
  K["order user_id=42"] --> H["hash(42) % 1024 = 517"]
  H --> M{"Bản đồ logical → vật lý"}
  M -->|"0–255"| D0[("DB 0")]
  M -->|"256–511"| D1[("DB 1")]
  M -->|"512–767"| D2[("DB 2")]
  M -->|"768–1023"| D3[("DB 3")]
```

- Chưa có nút thắt thì đừng shard: ≥ 50M dòng thì partition, ≥ 200M dòng hoặc ≥ 3.000 TPS ghi mới nghĩ tới shard.
- Shard key tốt: là entity gốc của truy vấn, nhỏ, nhiều giá trị khác nhau.
- Range dễ hiểu nhưng tạo điểm nóng; hash chia đều nhưng truy vấn theo khoảng phải hỏi mọi shard. Thường chọn hash.
- `hash % N` làm gần như mọi key đổi chỗ khi N đổi; dùng logical shard hoặc consistent hashing.
- Truy vấn không có shard key thành scatter-gather; transaction và join xuyên shard gần như không có.

**Đọc tiếp nếu:** bảng của bạn đã vượt một máy, hoặc ai đó đề xuất shard "cho chắc".
:::

::::sheet
### Khi nào cần shard
Shard khi một node (đã có index, cache, replica, partition) không chịu nổi **tải ghi** hoặc **dung lượng**. Đọc nhiều thì replica và cache thường đủ.

- Gợi ý: ≥ 50M dòng thì partition trước
- ≥ 200M dòng hoặc ≥ 3.000 TPS ghi thì nghĩ tới shard
- Đừng shard sớm "cho chắc"

### Range, hash hay directory
Không chiến lược nào vừa chia đều vừa giữ truy vấn theo khoảng rẻ. **Hash** là lựa chọn mặc định.

| Chiến lược | Ưu | Nhược |
| --- | --- | --- |
| Range | Truy vấn khoảng rẻ | Điểm nóng ở shard mới nhất |
| Hash | Chia đều | Khoảng phải hỏi mọi shard |
| Directory | Di chuyển từng key | Bảng tra là nút thắt |

### Logical shard tránh băm lại
`hash % N` làm gần như mọi key đổi chỗ khi N đổi. **Logical shard**: `hash % 1024` không bao giờ đổi, chỉ bản đồ logic → vật lý thay đổi.

```mermaid
flowchart TD
  K["order user_id=42"] --> H["hash(42) % 1024 = 517"]
  H --> M{"Bản đồ logical → vật lý"}
  M -->|"0–255"| D0["DB 0"]
  M -->|"256–511"| D1["DB 1"]
  M -->|"512–767"| D2["DB 2"]
  M -->|"768–1023"| D3["DB 3"]
```

### Chọn shard key
Liệt kê truy vấn phổ biến nhất trước, rồi chọn key mà truy vấn đó **luôn có**. Ví dụ đơn hàng theo `HASH(user_id)`, tin nhắn Discord theo `HASH(channel_id)`.

- **Entity gốc**: dữ liệu liên quan cùng một shard
- **Nhỏ**: `bigint` tốt hơn chuỗi dài
- **Nhiều giá trị**: `country_code` ~200 giá trị là tệ
- Không đổi theo thời gian

### Truy vấn xuyên shard
Truy vấn không có shard key thành **scatter-gather**: hỏi mọi shard, latency bằng shard chậm nhất. Join và transaction xuyên shard gần như không có.

| Nhu cầu | Cách làm |
| --- | --- |
| Đơn theo `shop_id` | Bảng `order_by_shop` qua outbox/CDC |
| Email unique toàn cục | Bảng tra `email → user_id` |
| Join bảng nhỏ | Replicate lên mọi shard |

### Resharding không downtime
Làm một lần cho vài năm, ví dụ 1.024 logical shard trên 16 DB. Về sau chỉ chuyển **nguyên khối** logical shard sang máy mới.

```mermaid
flowchart TD
  A["Copy nền: snapshot + CDC"] --> B["So số dòng, checksum"]
  B --> C["Chặn ghi vài giây, lag về 0"]
  C --> D["Đổi bản đồ, mở ghi"]
  D --> E["Giữ dữ liệu cũ rồi xoá"]
```

### Ghi nhớ
- Hash chia đều key, không chia đều tải.
- Consistent hashing: thêm server chỉ khoảng 1/N key di chuyển.
- Nhúng shard vào ID: đọc `order_id` là biết shard.
- Mỗi shard vẫn cần primary + replica.
### Điểm phỏng vấn
- Partition khác shard thế nào? → Partition trong một máy, shard chia ra nhiều máy.
- Đang `hash % 8`, cần lên 12? → Chuyển sang logical shard, di chuyển bằng CDC.
- Bảng transaction thanh toán shard thế nào? → Không shard tới khi buộc phải.
### Lỗi thường gặp
- Shard theo range thời gian, 98% truy cập dồn vào một shard.
- Tưởng unique constraint vẫn đúng trên toàn bộ các shard.
- Double-write không job đối soát, sót đường ghi.
::::

::::lab
**Nhiệm vụ:** Chia `account` của MiniWallet ra hai shard PostgreSQL (Phase 5, module `sharding`) theo `hash(accountId) % 2`, đếm key phải chuyển khi thêm shard thứ ba.

**Tự viết:** `ShardRouter`, `ConsistentHashRouter`, chuyển tiền xuyên shard, `ShardingTest` · **Được nhờ agent:** `pom.xml`, Testcontainers, schema, dữ liệu mẫu.

1. Viết `ShardRouter.modulo(n)`: trộn bit id (SplitMix64), `floorMod`; mở 10.000 tài khoản, đếm dòng mỗi shard.
2. Chuyển 10 từ An (shard 1) sang Bình (shard 0) bằng hai transaction riêng, "crash" sau khi trừ; in tổng.
3. Sửa: trên shard người gửi, trừ tiền và ghi `pending_credit` cùng transaction; relay cộng tiền, chặn trùng bằng `applied_credit`.
4. Chạy relay hai lần, lần đầu chết trước khi đánh dấu `sent`; tổng phải là 2000.
5. Viết `ConsistentHashRouter` (200 virtual node/shard); với 100.000 key, đếm key đổi shard khi 2→3.

### Kết quả phải thấy
```text
key = hash(accountId) % 2 -> shard0=4996 shard1=5004
naive, crash after debit : An=990.00 Binh=1000.00 total=1990.00
outbox, before relay     : An=990.00 Binh=1000.00 (10 in flight)
outbox, relay ran twice  : applied=1 then 0, An=990.00 Binh=1010.00 total=2000.00
2 -> 3 shards, 100000 keys: modulo moved 66803 (66.8%), ring moved 34070 (34.1%), ring load [31794, 34136, 34070]
```

### Thử phá
Đổi shard key thành `city` (HCM 45%, HN 30%): `shard0=9250 shard1=750`. Shard 0 gánh 92,5% lượt ghi; thêm shard cũng không tách được HCM.

### Agent hỏi lại bạn
- Vì sao `% n` chuyển ~2/3 key, ring chỉ ~1/3? Logical shard giúp gì?
- Relay cộng tiền rồi chết trước khi đánh dấu `sent`: gì chặn cộng hai lần?
- Truy vấn "mọi transfer hôm nay" sau khi shard thế nào?
::::

## 1. Vấn đề

Bảng `order` shard theo `hash(user_id) % 4`. Thêm DB thứ năm: `% 5` làm khoảng 80% key đổi chỗ. Trang "đơn của shop" không có `user_id` nên hỏi cả 5 shard; hai shard cùng nhận một `email` vì unique chỉ kiểm trong từng shard.

## 2. Ý chính

Shard như chia thư viện ra nhiều toà nhà; xếp sách (shard key) sai thì người đọc chạy qua mọi toà để tìm một cuốn. Shard khi index, cache, replica, partition vẫn không chịu nổi **tải ghi** hoặc **dung lượng**. Cái giá: mất unique, foreign key, transaction và join toàn cục. Đã shard thì dùng **logical shard** (`hash % 1024` cố định, chỉ đổi bản đồ logic → vật lý).

| Chiến lược | Dùng khi | Không dùng khi |
| --- | --- | --- |
| **Hash** (mặc định) | chia đều key | cần truy vấn theo khoảng rẻ |
| Range (`created_at`, id) | truy vấn khoảng, xoá dữ liệu cũ theo khoảng | dữ liệu mới nhận gần hết tải: **điểm nóng** |
| Directory (bảng tra `key → shard`) | cần dời từng key, tenant lớn riêng | bảng tra không cache được, thành nút thắt |

### 2.1 Chọn shard key thế nào?

Chọn key mà truy vấn phổ biến nhất luôn có. Key tốt là **entity gốc** (đơn theo `user_id`), **nhỏ**, **nhiều giá trị** (`country_code` ~200 giá trị là tệ) và **không đổi**. Hash chia đều **key**, không chia đều **tải**: người 100 triệu follower vẫn dồn vào một shard; tách key con (`celeb:42#0..#15`).

| Hệ thống / bảng | Key | Ghi chú |
| --- | --- | --- |
| E-commerce `order` | `HASH(user_id)` | nhúng logical shard vào `order_id` để tra chi tiết đi thẳng |
| Thanh toán `transaction` | **chưa shard** tới khi buộc phải | giao dịch thuộc hai tài khoản; khi buộc thì bút toán kép, mỗi dòng shard theo `account_id` |
| Chat `message` | `HASH(channel_id)` | khoá `(channel_id, message_id)`, sắp theo Snowflake ID |

## 3. Trong Java

```java
// Snowflake ID nhúng logical shard: 41 bit ms | 10 bit logical shard | 12 bit thứ tự
synchronized long nextId(long logicalShard) {   // 0..1023
  long now = System.currentTimeMillis() - EPOCH;        // đọc đồng hồ bên trong lock
  if (now < lastMs) throw new IllegalStateException("clock moved backwards");   // đồng hồ lùi: từ chối
  if (now == lastMs) {
    seq = (seq + 1) & 0xFFF;
    if (seq == 0) now = waitNextMs(lastMs);             // hết 4.096 ID trong ms này
  } else {
    seq = 0;
  }
  lastMs = now;
  return (now << 22) | (logicalShard << 12) | seq;
}
long shardOf(long orderId) { return (orderId >> 12) & 0x3FF; }   // tra chi tiết đơn không cần bảng tra
```

ID tăng theo thời gian nên index `(channel_id, message_id)` vừa định vị vừa phân trang. Đồng hồ chạy lùi (NTP chỉnh) có thể sinh trùng: chờ hoặc từ chối khi phát hiện.

::::deep[Truy vấn xuyên shard và resharding không downtime]
- **Thiếu shard key**: đơn theo `shop_id` thì thêm bảng `order_by_shop` shard theo `shop_id`, cập nhật qua outbox/CDC; bảng nhỏ ít đổi (danh mục) thì replicate mọi shard; top 20 toàn hệ thì gộp top 20 mỗi shard hoặc dùng kho phân tích. Scatter-gather chỉ cho tác vụ admin hiếm.
- **Unique toàn cục**: bảng tra `email → user_id` shard theo `email`, ghi trước, có unique.
- **Resharding**: 1.024 logical shard trên 16 DB (64 mỗi DB). DB quá tải thì chuyển nửa số logical shard sang DB mới: copy nền bằng snapshot + CDC → so số dòng, checksum → chặn ghi vài giây, lag về 0, đổi bản đồ → giữ dữ liệu cũ để quay lại rồi xoá.
- **Double-write** từ app dễ hiểu nhưng hai lần ghi không atomic, dễ sót đường ghi; **CDC** (Debezium, VReplication) không sót. Có công cụ (Vitess `Reshard`, Citus `rebalance_table_shards`) thì dùng.
- **Consistent hashing** (Cassandra, DynamoDB): hash ring, thêm server chỉ dời ~1/N key, dùng nhiều virtual node mỗi server.
- Mỗi shard vật lý vẫn có primary + replica, cùng bài toán replication lag.
::::

## 4. Làm việc với AI

**Giao cho AI:** ước lượng số shard từ TPS và dung lượng, router chọn `DataSource`, script kiểm phân bố key theo shard.

**Tự kiểm:**

- [ ] Có số đo nút thắt ghi hoặc dung lượng; đã thử replica, cache, partition.
- [ ] Truy vấn phổ biến nhất luôn mang shard key.
- [ ] Dùng logical shard (hoặc consistent hashing), không `hash % số_DB`.
- [ ] Unique toàn cục có bảng tra riêng; không join xuyên shard.

## 5. Bài tập

### Bài 1: Shard bảng chuyến đi của ứng dụng gọi xe

`trip` 2 tỷ dòng, 4.000 chuyến mới/s giờ cao điểm. Truy vấn: (a) tài xế xem chuyến hiện tại và lịch sử, (b) khách xem lịch sử, (c) vận hành xem mọi chuyến đang chạy trong một thành phố, (d) tra chuyến theo `trip_id`. AI đề xuất `HASH(city_id)`. Bạn chọn gì?

::::deep[Lời giải Bài 1]
- `city_id` ít giá trị, thành phố lớn là điểm nóng: loại.
- Bảng chính **`HASH(rider_id)`**: nhiều khách, chia đều, lịch sử khách là truy vấn nhiều nhất. Khoá chính `(rider_id, trip_id)`.
- `trip_id` là Snowflake nhúng logical shard của rider → (d) đi thẳng tới shard.
- (a) Bảng phụ `trip_by_driver` shard theo `driver_id`, cập nhật qua outbox; chuyến **hiện tại** ở Redis.
- (c) Dữ liệu nóng, nhỏ: Redis/stream theo `city_id`, không scatter-gather DB.
- 1.024 logical shard trên 8 DB lúc đầu: 500 TPS ghi mỗi DB, dư 2–3 lần cho tăng trưởng.
::::

### Bài 2: Duyệt đề xuất "shard từ đầu cho chắc"

Startup 50.000 user, bảng lớn nhất 3 triệu dòng, 40 TPS ghi. AI đề xuất "shard 8 PostgreSQL theo `user_id % 8` ngay để sau này khỏi đau". Đánh giá.

::::deep[Lời giải Bài 2]
- Không có nút thắt: 3 triệu dòng và 40 TPS là việc của một PostgreSQL nhỏ. Shard sớm mang đủ cái giá (mất transaction, join, unique toàn cục; mọi truy vấn mang key) mà không có lợi ích.
- `user_id % 8` còn là cách resharding đau nhất: lên 9 DB là dời gần hết dữ liệu.
- Đề xuất: một DB, index đúng, replica khi đọc tăng, partition khi bảng tới hàng chục triệu dòng. Chuẩn bị rẻ cho sau này: mọi bảng của user có `user_id`, ID không phụ thuộc auto-increment của một DB. Khi buộc shard thì làm một lần với logical shard.
::::

## Tóm tắt

- Shard vì tải ghi hoặc dung lượng; đọc nhiều thì replica và cache trước.
- Hash là mặc định; range tạo điểm nóng; hash vẫn có key nóng.
- Shard key: entity gốc, nhỏ, nhiều giá trị, không đổi.
- `hash % N` làm resharding đau; dùng logical shard.
- Truy vấn thiếu key thì bảng phụ qua CDC; unique toàn cục cần bảng tra.

Đọc thêm: [Replication primary-replica và tách đọc ghi](/posts/replication-primary-replica-va-tach-doc-ghi).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| shard key | /ʃɑːrd kiː/ | khoá chia shard | "The shard key must appear in every hot query." |
| hot spot | /hɑːt spɑːt/ | điểm nóng | "Range sharding by date creates a hot spot on the newest shard." |
| scatter-gather | /ˈskæt.ɚ ˈɡæð.ɚ/ | hỏi mọi shard rồi gộp | "Without the shard key, the query becomes a scatter-gather." |
| consistent hashing | /kənˈsɪs.tənt ˈhæʃ.ɪŋ/ | băm nhất quán | "Consistent hashing moves only about one N-th of the keys." |
| logical shard | /ˈlɑː.dʒɪ.kəl ʃɑːrd/ | shard logic | "We pre-split into 1,024 logical shards and move them as a whole." |
| resharding | /riːˈʃɑːr.dɪŋ/ | chia lại shard | "Resharding is a cutover, not a rehash of every row." |
| cardinality | /ˌkɑːr.dəˈnæl.ə.ti/ | số giá trị khác nhau | "Country code has too low cardinality to be a shard key." |
| co-locate | /ˌkoʊˈloʊ.keɪt/ | đặt cùng chỗ | "Orders and order items are co-located by user id." |
| cutover | /ˈkʌt.oʊ.vɚ/ | thời điểm chuyển sang hệ mới | "The cutover blocks writes for a few seconds." |
| double-entry | /ˈdʌb.əl ˈen.tri/ | bút toán kép | "Double-entry rows let us shard the ledger by account." |
