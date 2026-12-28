---
title: "Sharding trong system design: chọn shard key và resharding"
description: "Bảng đơn hàng đã chia ra 4 database, trang của khách nhanh còn trang của shop thì phải hỏi cả bốn. Lúc nào mới nên chia, chọn khoá theo truy vấn nào, và chia sao để lần sau thêm máy không phải dời hết dữ liệu."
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
Chỉ chia shard khi một database đã có index, cache, replica và partition mà vẫn không chịu nổi lượng ghi hoặc dung lượng. Chọn khoá mà truy vấn chạy nhiều nhất luôn có sẵn. Chia thành nhiều ngăn cố định, chẳng hạn 1.024, rồi xếp ngăn lên máy, để sau này thêm máy chỉ phải chuyển vài ngăn.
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

Bảng `order` được chia ra 4 database theo `hash(user_id) % 4`. Trang "đơn hàng của tôi" chạy tốt, vì có `user_id` là biết ngay phải hỏi database nào. Trang "đơn của shop" thì chỉ có `shop_id`, nên phải hỏi cả bốn rồi gộp lại, và chậm bằng database chậm nhất.

Vài tuần sau, hai tài khoản đăng ký cùng một email mà đều thành công. Ràng buộc `UNIQUE` vẫn còn, nhưng mỗi database chỉ kiểm trong phần của mình. Rồi dữ liệu đầy, cần database thứ năm, và đổi `% 4` thành `% 5` thì khoảng 80% số dòng phải chuyển nhà.

Ba chuyện này đều đến từ những quyết định của ngày đầu, nên đáng nghĩ kỹ trước khi chia.

## Còn cách nào khác thì khoan chia

Đọc nhiều thì thêm cache và replica. Bảng to mà dữ liệu cũ ít ai đụng tới thì chuyển đi hoặc [partition](https://steelreed.com/interview/data-modeling/partition-vs-sharding/) trong cùng một máy. Chia shard chỉ đáng khi lượng ghi hoặc dung lượng đã vượt sức một máy, mà replica không giúp được vì replica nào cũng phải ghi lại đủ mọi thứ.

Để có mốc mà nghĩ: tới khoảng 50 triệu dòng thì tính chuyện partition, tới 200 triệu dòng hoặc 3.000 lượt ghi mỗi giây thì bắt đầu bàn shard. Đây là mốc kinh nghiệm, số đo trên máy của bạn mới quyết định.

## Khoá chia phải có mặt trong truy vấn hay chạy nhất

Viết ra vài truy vấn chạy nhiều nhất rồi tìm cột mà truy vấn nào cũng có. Với shop online đó là `user_id`, với chat là `channel_id`. Khoá tốt còn phải có nhiều giá trị khác nhau và không đổi theo thời gian. Chia theo mã nước thì cả thế giới chỉ có khoảng 200 giá trị, riêng một nước lớn đã đủ làm đầy một máy.

Băm khoá rồi chia là lựa chọn mặc định của mình. Chia theo khoảng ngày thì lấy dữ liệu một tháng rất tiện, nhưng đơn mới luôn rơi vào máy cuối cùng, một máy làm việc còn mấy máy kia ngồi xem.

Băm cũng chỉ chia đều số khoá. Một tài khoản 100 triệu người theo dõi vẫn dồn hết về một máy, và phải tách riêng thành nhiều khoá con như `celeb:42#0` tới `celeb:42#15`.

Có bảng thì chọn khoá nào cũng dở. Một giao dịch chuyển tiền thuộc về hai tài khoản, chia theo bên nào thì bên kia cũng nằm máy khác, mất luôn transaction. Mình để bảng đó trên một database lâu nhất có thể.

## Chia thành 1.024 ngăn trước, xếp lên máy sau

Muốn thêm máy mà không dời hết dữ liệu thì đừng chia lấy dư theo số máy. Lấy dư theo một số cố định, đủ lớn cho nhiều năm, rồi giữ một bảng nhỏ ghi ngăn nào ở máy nào.

```mermaid
flowchart LR
  K["order user_id=42"] --> H["hash(42) % 1024 = 517"]
  H --> M{"Bản đồ logical → vật lý"}
  M -->|"0–255"| D0[("DB 0")]
  M -->|"256–511"| D1[("DB 1")]
  M -->|"512–767"| D2[("DB 2")]
  M -->|"768–1023"| D3[("DB 3")]
```

Phép `% 1024` không bao giờ đổi. Khi DB 2 đầy, chuyển một nửa số ngăn của nó sang máy mới, các ngăn khác nằm yên. Chuyển cũng không phải tắt hệ thống: chép dữ liệu nền rồi bám theo thay đổi bằng CDC, so số dòng và checksum, chặn ghi vào mấy ngăn đó vài giây cho phần còn lại chạy hết, sửa bảng ánh xạ, mở lại. Giữ bản cũ ít hôm rồi mới xoá.

Có Vitess hoặc Citus thì dùng công cụ sẵn của chúng. Cho ứng dụng ghi song song hai nơi nghe dễ hơn, nhưng chỉ cần sót một chỗ ghi là hai bên lệch nhau.

## Trả lời những truy vấn không có khoá

Trang của shop thì thêm một bảng `order_by_shop` chia theo `shop_id`, cập nhật qua outbox hoặc CDC. Nó trễ hơn bảng chính một chút, trang quản lý đơn chịu được. Email không trùng thì có bảng `email → user_id` chia theo chính email, đăng ký phải ghi vào đó trước. Hỏi tất cả các máy rồi gộp chỉ nên dành cho mấy trang quản trị ít người mở.

Tra đơn theo `order_id` cũng thiếu `user_id`. Có thể nhét luôn số ngăn vào mã đơn:

```java
// 41 bit mili giây | 10 bit logical shard | 12 bit thứ tự
// mỗi logical shard chỉ được có một nơi cấp ID
synchronized long nextId(long logicalShard) {   // 0..1023
  long now = System.currentTimeMillis() - EPOCH;        // đọc đồng hồ bên trong lock
  if (now < lastMs) throw new IllegalStateException("clock moved backwards");
  if (now == lastMs) {
    seq = (seq + 1) & 0xFFF;
    if (seq == 0) now = waitNextMs(lastMs);             // hết 4.096 ID trong ms này
  } else {
    seq = 0;
  }
  lastMs = now;
  return (now << 22) | (logicalShard << 12) | seq;
}
long shardOf(long orderId) { return (orderId >> 12) & 0x3FF; }
```

Nhìn mã đơn là biết hỏi máy nào. Có một bẫy: trong mã không có số hiệu của máy đã cấp. Hai instance cùng cấp mã cho một ngăn trong cùng mili giây sẽ ra hai mã giống hệt nhau. Hoặc để chính database giữ ngăn đó cấp mã bằng sequence của nó, hoặc bớt vài bit thứ tự để ghi số hiệu instance.

## Bài tập

### Bài 1: Bảng chuyến đi của app gọi xe

`trip` có 2 tỷ dòng, giờ cao điểm 4.000 chuyến mới mỗi giây. Cần: (a) tài xế xem chuyến hiện tại và lịch sử, (b) khách xem lịch sử, (c) vận hành xem mọi chuyến đang chạy trong một thành phố, (d) tra theo `trip_id`. AI đề xuất `HASH(city_id)`. Bạn chọn gì?

::::deep[Lời giải Bài 1]
Loại `city_id`: ít giá trị, thành phố lớn dồn hết vào một máy.

Bảng chính chia theo `HASH(rider_id)`, vì khách rất đông và lịch sử của khách là truy vấn nhiều nhất. `trip_id` chứa sẵn số ngăn của khách nên (d) đi thẳng tới đúng máy. Với (a), thêm bảng `trip_by_driver` chia theo `driver_id`, cập nhật qua outbox, còn chuyến đang chạy để trong Redis. (c) là dữ liệu nóng nhưng ít, để trong Redis theo `city_id`.

Bắt đầu với 1.024 ngăn trên 8 database, mỗi máy khoảng 500 lượt ghi mỗi giây, còn dư để lớn gấp hai ba lần.
::::

### Bài 2: "Chia sẵn cho chắc"

Startup có 50.000 người dùng, bảng lớn nhất 3 triệu dòng, 40 lượt ghi mỗi giây. AI đề xuất chia ra 8 PostgreSQL theo `user_id % 8` ngay từ bây giờ để sau này khỏi khổ. Bạn trả lời sao?

::::deep[Lời giải Bài 2]
Một PostgreSQL nhỏ lo được chừng đó. Chia bây giờ là mất transaction, join và ràng buộc unique chung ngay từ hôm nay mà chưa được lợi gì. `user_id % 8` còn là kiểu chia khó mở rộng nhất: lên 9 máy là dời gần hết dữ liệu.

Giữ một database, index cho đúng, thêm replica khi đọc tăng, partition khi bảng tới hàng chục triệu dòng. Việc chuẩn bị rẻ mà có ích là bảng nào của người dùng cũng có `user_id`, và mã không phụ thuộc cột tự tăng của một database. Tới lúc buộc phải chia thì chia một lần, với logical shard.
::::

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
