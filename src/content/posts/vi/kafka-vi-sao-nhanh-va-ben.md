---
title: "Vì sao Kafka nhanh và bền: log, zero-copy, batching, replication"
description: "Kafka không 'nhanh' theo nghĩa latency thấp mà tối ưu cho throughput: log append-only và I/O tuần tự, zero-copy, ghi vào page cache không fsync, consumer rẻ nhờ offset, batching và nén ở client, partition và consumer group. Phần bền: replication, ISR, high watermark, acks, min.insync.replicas, unclean leader election và ELR trên Kafka 4.x (chỉ còn KRaft); kèm cách duyệt cấu hình producer do AI viết."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [kafka, zero-copy, replication, in-sync-replicas, partitioning, consumer-group]
---

> Cụm bài **Kafka và message broker**: [1. Message broker: 4 bài toán của request-response và cách chọn broker](/posts/message-broker-va-cach-chon) · **2. Vì sao Kafka nhanh và bền: log, zero-copy, batching, replication** · [3. Cấu hình Kafka theo mục tiêu: throughput, latency, durability, availability](/posts/cau-hinh-kafka-theo-muc-tieu)

:::summary
```mermaid
flowchart LR
  P["Producer: batch, nén, key"] --> L["Leader: append vào page cache"]
  L --> F["Follower kéo về: ISR"]
  F --> HW["High watermark tăng, ACK"]
  L -->|"sendfile"| C["Consumer đọc theo offset"]
```

- Kafka đổi vài ms latency lấy throughput: gom batch, chờ `linger.ms`, nén cả batch.
- Broker nhanh nhờ log append-only, zero-copy `sendfile`, ghi page cache không fsync, chỉ lưu offset.
- Partition là đơn vị song song; thứ tự chỉ đảm bảo **trong một partition**; tăng partition làm key đổi partition, không giảm được.
- Bền nhờ replication: `replication.factor=3` + `min.insync.replicas=2` + `acks=all` ở **mọi** producer.
- Bẫy số 1: `acks=1` bỏ qua `min.insync.replicas`; thiếu ISR thì app chỉ thấy `TimeoutException`.

**Đọc tiếp nếu:** bạn phải giải thích "không fsync sao vẫn bền", chọn số partition, hoặc duyệt cấu hình producer do AI viết cho luồng tiền.
:::

::::sheet
### Kafka trong một hình
Topic chia thành **partition**; mỗi partition là một **log chỉ ghi thêm**, sao sang nhiều broker. "Nhanh" nghĩa là throughput cao, không phải latency thấp nhất.

- Mỗi record có **offset**, không sửa, không xoá khi đọc
- Một replica là leader, các bản khác là follower
- Consumer group chỉ lưu offset cho mỗi partition
- Metadata do KRaft quản lý; Kafka 4.0 bỏ ZooKeeper

### Vì sao broker nhanh
Broker làm **ít việc nhất có thể**: append tuần tự, gửi byte thẳng ra mạng, không fsync, không xoá khi đọc.

| Kỹ thuật | Vì sao nhanh |
| --- | --- |
| Log append-only | I/O tuần tự, không B-tree |
| Zero-copy `sendfile` | Không copy qua user space |
| Ghi page cache, không fsync | ACK không chờ đĩa |
| Chỉ lưu offset | Thêm consumer group gần như miễn phí |

### Zero-copy
Kafka lưu batch trên đĩa **đúng định dạng gửi qua mạng**, nên dữ liệu đi thẳng page cache sang card mạng. Bật TLS hoặc broker phải nén lại là mất zero-copy.

```mermaid
flowchart TD
  D["Đĩa"] --> PC["Page cache"]
  PC -->|"cách thường"| U["Buffer ứng dụng"]
  U --> S["Socket buffer"]
  S --> N["Card mạng"]
  PC -->|"sendfile"| N
```

### Phía client: batch, nén, key
Nút thắt thường là **số request**, không phải đĩa. Producer gom batch, nén cả batch (JSON thường 3–10 lần), và băm **key** để chọn partition.

```java
props.put("acks", "all");
props.put("enable.idempotence", "true");
props.put("linger.ms", "5");
props.put("compression.type", "lz4");
// cùng key → cùng partition → giữ thứ tự
producer.send(new ProducerRecord<>(
    "payments", accountId, json), callback);
```

### Partition và consumer group
**Partition là đơn vị song song.** Trong một group, mỗi partition chỉ thuộc một consumer; thứ tự chỉ đảm bảo **trong một partition**.

```mermaid
flowchart TD
  P0["P0"] --> C1["Consumer 1"]
  P1["P1"] --> C1
  P2["P2"] --> C2["Consumer 2"]
  P3["P3"] --> C2
  P4["P4"] --> C3["Consumer 3"]
```

### Vì sao Kafka bền
Bền nhờ **replication**, không nhờ fsync. Record chỉ ACK khi nằm trên đủ replica trong **ISR** (các replica bắt kịp leader). Bộ ba: RF 3, `min.insync.replicas=2`, `acks=all`.

| `acks` | Leader ACK khi | Mất dữ liệu khi |
| --- | --- | --- |
| `0` | Không chờ gì | Bất kỳ lỗi nào |
| `1` | Leader đã ghi | Leader chết trước follower |
| `all` | Mọi replica trong ISR có | Cả ISR cùng mất |

### Ghi nhớ
- Kafka đổi vài ms latency lấy throughput.
- Consumer chỉ đọc tới high watermark, không thấy record có thể mất.
- Tăng partition làm key đổi partition; không giảm được.
- Idempotent producer chặn trùng và đảo thứ tự khi retry.
### Điểm phỏng vấn
- Không fsync sao vẫn bền? → Record nằm trong RAM nhiều broker, khác rack.
- Kafka đảm bảo thứ tự thế nào? → Chỉ trong partition; cùng key vào cùng partition.
- Unclean leader election là gì? → Replica ngoài ISR lên leader: sống nhanh, mất dữ liệu.
### Lỗi thường gặp
- Đặt `min.insync.replicas=2` nhưng một service còn `acks=1`: không được bảo vệ.
- Thiếu ISR, ứng dụng chỉ thấy `TimeoutException`, đổ nhầm cho mạng.
- Ép `log.flush.interval.messages=1` để "bền hơn": throughput sụp, vẫn không cứu hỏng đĩa.
::::

::::lab
**Nhiệm vụ:** Hai chương trình Java thuần dùng `kafka-clients` (Phase 3): đo throughput producer theo `linger.ms`, `batch.size`, nén; giết leader giữa lúc gửi, đếm message mất và trùng.

**Tự viết:** `ProducerBench`, `DurabilityCheck` · **Được nhờ agent:** compose 3 node KRaft (khoảng 1 GB RAM), script kill/pause broker.

1. Dựng cụm 3 broker; tạo topic `bench` 3 partition, RF 3, `min.insync.replicas=2`.
2. Gửi 200.000 event JSON với bốn cấu hình; in records/s, `batch-size-avg`, `request-total`, tỉ lệ nén.
3. Tạo topic 1 partition; gửi 300.000 message đánh số, 20.000/s, sau 4 giây `docker kill` leader.
4. Đọc lại từ đầu, đếm: đã ACK mà không có là mất, có hai lần là trùng.
5. Lặp lại, `docker pause` hai follower 3 giây trước khi kill; so `acks=1` với `acks=all` + idempotence.

### Kết quả phải thấy
```text
variant                         records/s     MB/s  batch avg  requests    ratio
linger=0 batch=16KB none            54895      9.5      16308      2281     1.00
linger=10 batch=64KB none          197032     34.0      65300       575     1.00
linger=10 batch=64KB lz4           242834     41.9      26814       339     0.24
linger=10 batch=64KB zstd          585043    101.0      23809       214     0.14
== acks=1, followers stalled 3s: 300000 messages at 20000/s, kill the leader after 4 s
in topic=239360  LOST(acked, missing)=60640  DUPLICATES=0  unacked-but-stored=0
== acks=all, followers stalled 3s: 300000 messages at 20000/s, kill the leader after 4 s
in topic=300000  LOST(acked, missing)=0  DUPLICATES=0  unacked-but-stored=0
```

### Thử phá
Chỉ kill (bước 3) thì cả hai `acks` đều 0 mất: follower cùng máy theo kịp quá nhanh, nên bước 5 làm chúng tụt lại. Giữ `acks=all`, tắt `enable.idempotence` rồi kill: 0 mất, 115 bản trùng.

### Agent hỏi lại bạn
- `acks=1` mất 60.640 message mà producer không báo lỗi: vì sao?
- Vì sao follower bị pause 3 giây vẫn được bầu làm leader?
- Lần chạy khác ra 23.618 records/s cho dòng đầu: đo sao cho tin được?
::::

## 1. Vấn đề thật

Producer `acks=1` gửi 300.000 message, 20.000/giây; hai follower tụt lại 3 giây rồi leader bị kill. Đọc lại topic: **60.640 message đã ACK biến mất**, producer không báo lỗi nào. Cùng kịch bản với `acks=all`: mất 0.

## 2. Vì sao Kafka nhanh mà vẫn bền

**Ý chính:** broker làm ít việc nhất có thể (append, gửi byte thẳng ra mạng, không fsync); độ bền không đến từ đĩa mà từ việc chép record sang nhiều máy trước khi ACK.

```mermaid
flowchart LR
  subgraph T["Topic payments, 3 partition, replication factor 3"]
    P0["P0: leader B1, follower B2 B3"]
    P1["P1: leader B2, follower B3 B1"]
    P2["P2: leader B3, follower B1 B2"]
  end
  Prod[Producer] -->|key hash| P0
  Prod --> P1
  Prod --> P2
  P0 --> C1[Consumer 1, group G]
  P1 --> C1
  P2 --> C2[Consumer 2, group G]
```

| Quyết định thiết kế | Được gì | Trả giá gì |
| --- | --- | --- |
| Log append-only, I/O tuần tự | Đĩa không còn là nút thắt | Không sửa, không xoá từng record |
| Zero-copy `sendfile` | Không copy qua user space | Mất khi bật TLS hoặc broker phải nén lại |
| Ghi page cache, không fsync | ACK không chờ đĩa | Một broker mất điện là mất dữ liệu |
| Batch, nén ở client | Ít request, ít băng thông | Thêm vài ms latency |
| Replication, ISR, `acks=all` | Mất một máy không mất record | Thiếu replica thì ngừng ghi |

"Nhanh" nghĩa là **throughput rất cao** (hàng trăm MB/giây mỗi broker), không phải latency thấp nhất. Ý tưởng không riêng Kafka: Pulsar, Redpanda, NATS JetStream đều dựng trên log chỉ ghi thêm và chép sang nhiều node. Nên đọc trước [bài 1 về message broker](/posts/message-broker-va-cach-chon).

::::deep[Kafka trong một hình: partition, replication, KRaft, cách record bị dọn]
| Khái niệm | Là gì |
| --- | --- |
| **Partition** | **Log append-only** của một **topic**; mỗi record có **offset** tăng dần |
| **Replication** | **Leader** nhận ghi, phục vụ đọc; **follower** kéo dữ liệu từ leader |
| **Producer** / **consumer group** | Producer chọn partition; consumer cùng group chia nhau partition và tự giữ offset |
| **KRaft** | **Controller quorum** quản lý metadata bằng Raft; Kafka 4.0 bỏ hẳn ZooKeeper |

- Topic là luồng event có tên; offset là số thứ tự tăng dần trong partition. Mỗi partition có bản sao trên nhiều **broker**.
- Record không bị sửa, không bị xoá khi đọc; chỉ bị dọn theo retention (thời gian, dung lượng) hoặc compaction (giữ bản mới nhất của mỗi key).
- Metadata do controller quản lý gồm topic, partition, leader, ISR.
- Từ Kafka 4.0 chỉ còn KRaft: không có chế độ ZooKeeper, cluster cũ phải chuyển sang KRaft ở 3.x trước khi nâng. Quorum controller có thể thêm, bớt node khi đang chạy (quorum động, KIP-853, có từ 3.9).
- Kafka tối ưu throughput, không phải latency: cần p99 dưới 1 ms cho từng message thì Kafka không phải lựa chọn tự nhiên. Latency đầu-cuối điển hình vài ms đến vài chục ms, đủ cho hầu hết hệ thống.
::::

::::deep[Broker 1: I/O tuần tự, segment, index và tiered storage]
"Đĩa chậm" chỉ đúng với **truy cập ngẫu nhiên**. Kafka chỉ append và đọc tuần tự từ một offset: không B-tree, không cập nhật tại chỗ.

Đọc ghi tuần tự nhanh hơn nhiều, và hệ điều hành còn tối ưu thêm (read-ahead: đọc trước phần kế tiếp; gom nhiều lần ghi thành một). Hay gặp con số nhanh hơn 3–4 lần; thực tế HDD có thể chênh hàng trăm lần (không phải dịch đầu đọc), SSD ít hơn nhưng vẫn đáng kể.

Mỗi partition là một thư mục gồm các **segment**. Segment đang hoạt động chỉ được append; khi đủ lớn (`segment.bytes`, mặc định 1 GB) hoặc đủ lâu thì đóng lại và mở segment mới. Mỗi segment có ba file (đã xem trong container lab):

```text
/var/lib/kafka/data/payments-3/
  00000000000000000000.log        # dữ liệu record, chỉ append
  00000000000000000000.index      # offset -> vị trí byte (index thưa)
  00000000000000000000.timeindex  # timestamp -> offset
```

- Ghi: append vào cuối `.log`.
- Đọc: tìm vị trí byte trong `.index` (index thưa, tìm nhị phân) rồi đọc tuần tự.
- Retention: xoá cả file segment cũ, không xoá từng record.
- **Tiered storage** (KIP-405, sẵn sàng cho production từ Kafka 3.9): segment đã đóng được đẩy lên object storage như S3, đĩa broker chỉ giữ phần đuôi. Retention dài rẻ hơn, nhưng đọc lại dữ liệu cũ chậm hơn đọc từ page cache.
::::

::::deep[Broker 2: zero-copy và vì sao broker cần page cache lớn]
Kafka dùng `sendfile` (Java: `FileChannel.transferTo`): dữ liệu đi thẳng page cache sang card mạng, không copy qua user space. Làm được vì batch trên đĩa **đúng định dạng** gửi qua mạng.

```mermaid
flowchart LR
  subgraph Thường
    D1[Đĩa] --> K1[Page cache] --> U1[Buffer ứng dụng] --> S1[Socket buffer] --> N1[NIC]
  end
  subgraph Zero-copy
    D2[Đĩa] --> K2[Page cache] --> N2[NIC]
  end
```

:::pitfall[Zero-copy bị tắt khi dùng TLS hoặc khi broker phải nén lại]{level=senior}
`sendfile` chỉ chuyển byte nguyên vẹn. Kết nối **TLS** (mã hoá trong JVM) hoặc broker phải **giải nén rồi nén lại** đều mất zero-copy.

Bật TLS thì tính thêm CPU broker vào capacity; để topic `compression.type=producer`.
:::

- Cách thường: bốn lần copy và bốn lần chuyển ngữ cảnh: đĩa → page cache (kernel) → buffer của ứng dụng (user space) → socket buffer (kernel) → card mạng. Với zero-copy, broker không phải giải mã hay dựng lại record.
- Nén lại xảy ra khi topic đặt `compression.type` khác codec của producer (ví dụ producer gửi lz4, topic ép zstd). Trên Kafka 3.x còn một trường hợp nữa: chuyển định dạng message cho client cũ (down-conversion). Kafka 4.0 bỏ message format v0/v1 và down-conversion (KIP-724, KIP-896), nên trường hợp này không còn. Bật TLS thì CPU broker tăng rõ.

:::til[Java có zero-copy sẵn qua `FileChannel.transferTo`]{level=mid}
Trên Linux, JDK cài `FileChannel.transferTo(position, count, socketChannel)` bằng syscall `sendfile`, nên ứng dụng Java bình thường cũng gửi file mà không copy qua heap. Kafka dùng đúng API này khi phục vụ fetch request trên kết nối không mã hoá. Đây cũng là lý do Kafka cần **page cache** lớn (RAM ngoài heap JVM), còn heap của broker thường chỉ cần khoảng 6 GB.
:::
::::

::::deep[Broker 3: ghi vào page cache, không fsync]
Broker **trả ACK khi record đã nằm trong page cache, không gọi `fsync`**; hệ điều hành tự flush sau. `log.flush.interval.messages` và `log.flush.interval.ms` mặc định là không chủ động flush.

```mermaid
sequenceDiagram
  participant P as Producer
  participant B as Broker (leader)
  participant OS as Page cache
  participant D as Đĩa
  P->>B: produce batch
  B->>OS: write() vào page cache
  B-->>P: ACK
  OS--)D: flush sau (do hệ điều hành)
```

Một broker thì cách này **không an toàn**: mất điện trước khi flush là mất dữ liệu đã ACK. Kafka lấy độ bền từ **replication** (mục 3).

Page cache là vùng RAM hệ điều hành dùng để đệm file; `fsync` là lệnh ép đẩy nó xuống đĩa ngay. Record chỉ được coi là đã commit khi nằm trong bộ nhớ của **nhiều broker**; ba máy ở ba rack cùng mất điện hiếm hơn nhiều.

:::pitfall[Đặt `log.flush.interval.messages=1` để "bền hơn" thường là sai chỗ]{level=senior}
Fsync sau mỗi message biến I/O thành đồng bộ, throughput sụp mạnh, mà vẫn không cứu được khi broker hỏng đĩa. Độ bền nên đến từ replication: `replication.factor=3`, `min.insync.replicas=2`, producer `acks=all`, replica ở các rack/AZ khác nhau (`broker.rack`). Chỉ cân nhắc flush chủ động khi chỉ có một broker, hoặc khi quy định bắt buộc dữ liệu nằm trên đĩa trước khi ACK; nhớ đo throughput trước/sau.
:::

Page cache vận hành thế nào (RAM "trống" không bị bỏ phí; page cache tính vào memory của container nên `container_memory_usage_bytes` của broker tăng dần mà không phải leak): xem [Bộ nhớ ảo, page cache và JVM](/posts/bo-nho-ao-page-cache-va-jvm). Đường đi của `write()` xuống đĩa, I/O tuần tự và ngẫu nhiên chênh bao nhiêu, fsync tốn cỡ nào: xem [I/O model: blocking, epoll và file descriptor](/posts/io-model-epoll-va-file-descriptor).
::::

::::deep[Broker 4: consumer rẻ, giữ message, chỉ lưu offset]
Kafka không xoá khi đọc: mỗi group chỉ lưu **offset kế tiếp cho mỗi partition** trong `__consumer_offsets`. Nên thêm group gần như miễn phí, **tua lại** được, và consumer chậm không làm broker chậm.

- Queue truyền thống xoá message khi consumer ack: I/O nhảy lung tung (random I/O) và broker phải theo dõi trạng thái từng message.
- `__consumer_offsets` là topic nội bộ có compaction.
- Mười group đọc cùng topic vẫn là đọc tuần tự, thường trúng page cache.
- Tua lại bằng `seek`, hoặc `kafka-consumer-groups --reset-offsets`, để xử lý lại.
- Consumer chậm không ảnh hưởng broker vì dữ liệu vẫn nằm đó tới khi hết retention.
::::

::::deep[Phía client: batching, nén, chọn partition]
Nút thắt thường là **mạng và số request**, không phải đĩa; client gom batch, nén và tự chọn partition.

10.000 record gửi lẻ là 10.000 lượt đi-về; batch 500 record chỉ còn 20 request. Producer gom theo partition (`batch.size`, mặc định 16 KB) và chờ tối đa `linger.ms`; Kafka 4.0 đổi mặc định `linger.ms` từ 0 thành 5 ms (KIP-1030).

:::tradeoff[`linger.ms` lớn hơn: throughput tăng, latency tăng]{level=senior}
- `linger.ms=0`: latency thấp nhất, batch nhỏ, nhiều request.
- `linger.ms` 5–20 ms: batch đầy, nén tốt, throughput tăng rõ; mỗi record chờ thêm vài ms. Batch đầy `batch.size` thì gửi ngay, nên dưới tải cao gần như không tốn latency.
:::

- `linger.ms=0` gửi ngay khi I/O thread rảnh, tốn CPU và mạng hơn trên mỗi record. Linger chỉ có tác dụng khi tải thấp; chờ vài ms cho throughput tốt hơn mà latency gần như không đổi.
- Ingestion ưu tiên throughput: linger lớn, `batch.size` 32–64 KB. Luồng tương tác cần latency: linger nhỏ. Bài 3 có bảng giá trị theo từng mục tiêu.
- Consumer cũng kéo theo batch (`fetch.min.bytes`, `max.poll.records`).
- Số đo thật của `linger.ms` và nén trên Kafka 4.3 có ở [bài producer bên trong](/posts/kafka-producer-ben-trong).

Nén **cả batch** JSON cùng cấu trúc thường được 3–10 lần; batch nén ở producer, giữ nguyên trên broker, giải nén ở consumer. Codec hay dùng: `lz4` (cân bằng) hoặc `zstd` (tỉ lệ tốt nhất, tốn CPU hơn).

- Nén từng record nhỏ thì tỉ lệ kém. Lợi ba lần: ít băng thông mạng, ít dung lượng đĩa, ít I/O đĩa.
- Ngoài `lz4`, `zstd` còn `snappy`, và `gzip` (chậm, ít dùng).

Client gom batch, nén, **băm key để chọn partition**, retry và gửi thẳng tới leader; broker chỉ việc append.

| Record | Java producer chọn partition |
| --- | --- |
| Có **key** | `partition = toPositive(murmur2(keyBytes)) % numPartitions`: cùng key luôn cùng partition |
| Không key | Sticky partitioning (KIP-480, uniform sticky ở KIP-794 từ Kafka 3.3): dính một partition tới khi batch đầy |

Client còn tính checksum và tự lấy metadata để biết leader; broker chỉ append và đọc tuần tự nên phục vụ được rất nhiều client. Cùng key cùng partition nên sự kiện của một tài khoản giữ đúng thứ tự. Sticky partitioning cho batch to hơn so với rải round-robin từng record.

Mình tự cài lại murmur2 và so với partition thật do broker trả về cho 6 key trên topic 6 partition: khớp cả 6, và gửi lại cùng key luôn vào cùng partition. Key `acc-1` vào partition 3 khi topic có 6 partition, nhưng tính lại với 8 partition thì ra 5.

:::pitfall[Tăng số partition làm đổi partition của key, mất thứ tự theo key]{level=senior}
Partition = `hash(key) % số partition`, nên tăng từ 6 lên 8 làm phần lớn key đổi partition (thí nghiệm: `acc-1` từ 3 sang 5). Record cũ của `acc-1` ở partition 3, record mới ở partition 5; consumer có thể xử lý record mới trước record cũ, và state store theo key (Kafka Streams) bị lệch. Kafka cũng không cho giảm số partition.

Cách tránh: chọn số partition dư cho tải 1–2 năm tới. Buộc phải tăng thì làm lúc không có traffic và chờ consumer xử lý hết record cũ, hoặc tạo topic mới và chuyển dần.
:::
::::

## 3. Mô hình tư duy

**Ý chính:** với mỗi topic, hỏi "record đã ACK nằm trên mấy máy" và "mất mấy broker thì ngừng ghi"; rồi chọn `acks`, min ISR, unclean election và số partition theo câu trả lời.

| Lựa chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `acks=all` + RF 3 + `min.insync.replicas=2` | tiền, đơn hàng, sổ cái | chỉ một service đặt, service khác vẫn `acks=1` |
| `acks=1` | log, metric chấp nhận mất | dữ liệu đã báo "thành công" cho người dùng |
| `min.insync.replicas=3` với RF 3 | gần như không bao giờ | cần rolling restart mà vẫn ghi |
| Bật unclean election | clickstream, metric | thanh toán, sổ cái |
| Ép fsync (`log.flush.interval.messages=1`) | một broker, quy định bắt buộc | cụm nhiều broker đã có replication |
| Thêm partition sau khi chạy | topic không key | cần thứ tự theo key |

Hình dung: cuốn sổ chỉ ghi thêm, có ba bản chép ở ba phòng; người đọc chỉ nhớ mình ở trang nào, cháy một phòng vẫn còn hai cuốn.

::::deep[Partition và consumer group: song song hoá và giá của nhiều partition]
Trong một group (cùng `group.id`), mỗi partition chỉ thuộc một consumer, nên số consumer hữu ích tối đa bằng số partition. Partition chia tải ghi cho nhiều broker, cho mở rộng ngang và là đơn vị replicate.

```mermaid
flowchart LR
  Pr1[Producer 1] --> P0 & P1 & P2
  Pr2[Producer 2] --> P3 & P4
  subgraph G[Consumer group G]
    C1[Consumer 1]
    C2[Consumer 2]
    C3[Consumer 3]
  end
  P0 --> C1
  P1 --> C1
  P2 --> C2
  P3 --> C2
  P4 --> C3
```

Consumer thứ 6 đọc topic 5 partition sẽ ngồi chơi. Muốn sự kiện một tài khoản đúng thứ tự thì dùng account id làm key.

:::tradeoff[Nhiều partition: throughput và song song cao hơn, nhưng có giá]{level=senior}
- **Lợi**: số partition ≥ max(throughput mục tiêu / throughput producer trên một partition, throughput mục tiêu / throughput mỗi consumer). Cần 1 GB/s, mỗi consumer 50 MB/s → ít nhất 20 partition.
- **Giá**: nhiều file mở, replicate chậm hơn, rebalance lâu hơn; và **không giảm được**. Thường vài chục partition cho topic quan trọng ([số partition và lag](/posts/kafka-so-partition-lag-va-tac-vu-dai)).
:::

- **Rebalance** là lúc group chia lại partition: khi consumer vào, ra hoặc chết (không gửi heartbeat trong `session.timeout.ms`, hoặc không gọi `poll` trong `max.poll.interval.ms`).
- Bầu leader khi broker chết cũng lâu hơn.
- Mỗi partition là file segment và index mở trên broker. Follower phải sao chép nhiều hơn, commit chậm hơn khi giữa một cặp broker có nhiều partition.
- Producer giữ một batch cho mỗi partition nên tốn RAM, batch nhỏ hơn.
- Tăng thì phá thứ tự theo key. Ước lượng cho tải tương lai: vài chục, không phải hàng nghìn. Bài liên kết có cách tính chi tiết và cách chuyển sang topic mới khi cần giảm.
- Một consumer có thể nhận nhiều partition. Không có thứ tự toàn cục. Ví dụ trong hình: consumer 1 nhận P0, P1; consumer 2 nhận P2, P3; consumer 3 nhận P4.
- Kafka 4.2 có thêm share group (KIP-932): nhiều consumer cùng đọc một partition, ack từng record, không còn giới hạn "một partition một consumer" nhưng cũng không giữ thứ tự. Chi tiết ở [bài 3](/posts/cau-hinh-kafka-theo-muc-tieu).
::::

::::deep[Replication: leader, follower, ISR, high watermark, acks]
Record chỉ được ACK khi đã nằm trên đủ replica; cần đủ ba: `replication.factor=3`, `min.insync.replicas=2`, `acks=all`. Producer chỉ ghi vào **leader**; **follower** kéo record mới bằng fetch request, giống consumer.

| Khái niệm | Nghĩa |
| --- | --- |
| **ISR** (in-sync replicas) | Replica (gồm leader) bắt kịp leader trong `replica.lag.time.max.ms` (mặc định 30 giây); tụt thì bị loại, bắt kịp thì vào lại |
| **High watermark** | Offset lớn nhất mọi replica trong ISR đều có; consumer chỉ đọc tới đây nên không thấy record có thể mất |

```mermaid
sequenceDiagram
  participant P as Producer (acks=all)
  participant L as Leader B1
  participant F1 as Follower B2
  participant F2 as Follower B3
  P->>L: produce offset 100
  L->>L: append vào page cache
  F1->>L: fetch từ 100
  F2->>L: fetch từ 100
  L-->>F1: record 100
  L-->>F2: record 100
  F1->>L: fetch từ 101 (xác nhận đã có 100)
  F2->>L: fetch từ 101
  L->>L: high watermark = 101
  L-->>P: ACK
```

| `acks` | Leader trả ACK khi | Mất dữ liệu khi |
| --- | --- | --- |
| `0` | Không chờ gì | Bất kỳ lỗi mạng hay broker nào |
| `1` | Leader đã ghi vào log của nó | Leader chết trước khi follower kịp sao chép |
| `all` (`-1`) | Mọi replica **trong ISR hiện tại** đã có record | Chỉ khi tất cả replica trong ISR cùng mất |

ISR co lại chỉ còn leader thì `acks=all` bền như `acks=1`. `min.insync.replicas` chặn lỗ này: ISR dưới ngưỡng thì leader **từ chối ghi** (`NotEnoughReplicasException`).

:::pitfall[`min.insync.replicas` chỉ có tác dụng với `acks=all`]{level=senior}
Broker chỉ kiểm tra số ISR với request `acks=all`. Một service còn `acks=1` là không được bảo vệ: cần `acks=all` ở **mọi** producer ghi vào topic.
:::

:::tradeoff[RF=3 với `min.insync.replicas` 2 hay 3]{level=senior}
- `min.insync.replicas=2`: chịu **một** broker chết mà vẫn ghi; record đã ACK nằm trên ít nhất 2 máy. Chuẩn cho dữ liệu quan trọng.
- `min.insync.replicas=3`: một broker chết hoặc chậm, kể cả khi rolling restart, là ngừng nhận ghi.
- `min.insync.replicas=1`: luôn ghi được, nhưng record có thể chỉ nằm trên một máy. Chịu hai node chết: RF 5, min ISR 3.
:::

Kịch bản mất broker với topic RF=3 và producer `acks=all`:

| | `min.insync.replicas=1` | `min.insync.replicas=2` | `min.insync.replicas=3` |
| --- | --- | --- | --- |
| 1 broker chết | Ghi được | Ghi được | **Không ghi được** |
| 2 broker chết | Ghi được, nhưng record chỉ nằm trên một máy | Không ghi được | Không ghi được |

Record đã ACK với `acks=all` nằm trên mọi replica của ISR lúc đó, nên chỉ mất khi mọi replica đó cùng mất trước khi flush, hoặc khi bật unclean leader election. Với min ISR = 1 sau khi 2 broker chết, mất máy còn lại là mất dữ liệu. (Với KRaft chạy controller chung trên 3 node, mất 2 node còn làm mất quorum controller, nên không bầu được leader mới; production nên tách controller riêng.)
::::

::::deep[Unclean leader election và Eligible Leader Replicas (Kafka 4.x)]
Leader chết thì controller chọn leader mới **trong ISR**, nên không mất record đã commit. Mọi replica trong ISR đều chết thì phải chọn:

:::tradeoff[`unclean.leader.election.enable`: bền hay sẵn sàng]{level=senior}
- `false` (mặc định): chờ ISR quay lại, không mất dữ liệu nhưng partition **ngừng ghi và đọc**. Cho thanh toán, sổ cái.
- `true`: replica ngoài ISR lên ngay; record nó chưa có **mất vĩnh viễn**. Cho log, metric, clickstream.
:::

Unclean leader election: `false` hợp cả đơn hàng; với `true` consumer có thể thấy offset quay lui. Đặt ở broker làm mặc định, ghi đè được theo từng topic.

**Eligible Leader Replicas (ELR, KIP-966)**: có từ Kafka 4.0, bật mặc định trên cluster mới từ 4.1. Với min ISR "nghiêm", high watermark không tăng khi ISR nhỏ hơn min ISR. ELR ghi nhận những replica rời ISR lúc đó nhưng vẫn có đủ dữ liệu đã commit, nên an toàn để bầu. Controller chọn leader theo thứ tự ISR → ELR → leader cuối cùng còn sống, nhờ vậy ít phải tới mức bật unclean election hơn. Khi ELR bật, `min.insync.replicas` mức broker bị bỏ: đặt ở mức cluster hoặc theo topic.
::::

## 4. Trong Java

**Ý chính:** producer quyết định phần lớn độ bền; đặt tường minh `acks`, idempotence, timeout và luôn đọc kết quả trong callback.

Producer cho sự kiện thanh toán: key là account id để giữ thứ tự theo tài khoản, kết quả xử lý trong callback. Đã chạy với lab: ba record cùng key vào cùng partition 1, offset 2, 3, 4.

```java
var props = new Properties();
props.put(ProducerConfig.BOOTSTRAP_SERVERS_CONFIG, "localhost:19092,localhost:19093");
props.put(ProducerConfig.KEY_SERIALIZER_CLASS_CONFIG, StringSerializer.class);
props.put(ProducerConfig.VALUE_SERIALIZER_CLASS_CONFIG, StringSerializer.class);
props.put(ProducerConfig.ACKS_CONFIG, "all");                 // chờ mọi replica trong ISR
props.put(ProducerConfig.ENABLE_IDEMPOTENCE_CONFIG, true);    // retry không trùng, không đảo thứ tự
props.put(ProducerConfig.LINGER_MS_CONFIG, 10);
props.put(ProducerConfig.BATCH_SIZE_CONFIG, 32_768);
props.put(ProducerConfig.COMPRESSION_TYPE_CONFIG, "lz4");
props.put(ProducerConfig.DELIVERY_TIMEOUT_MS_CONFIG, 60_000); // phải >= linger.ms + request.timeout.ms

try (var producer = new KafkaProducer<String, String>(props)) {
    var record = new ProducerRecord<>("payments", "acc-42", "{\"type\":\"TOPUP\",\"amount\":200000}");
    producer.send(record, (meta, ex) -> {        // chạy trên I/O thread của producer, đừng làm việc nặng ở đây
        if (ex != null) log.error("publish failed", ex);   // báo động, hoặc để outbox gửi lại
        else log.info("partition={} offset={}", meta.partition(), meta.offset());
    });
}
```

Các thí nghiệm trong bài chạy trên cluster 3 broker KRaft (Confluent Platform 7.5, tức Kafka 3.5) với Java client `kafka-clients` 4.1. Cơ chế ISR, `acks`, idempotence không đổi trên 4.x.

Ngôn ngữ khác: client librdkafka (Go, .NET, Python) có cùng `acks`, `enable.idempotence`; KafkaJS (Node.js) bật `idempotent` khi tạo producer và đặt `acks` mỗi lần `send`. Ở mọi client, `send` đều bất đồng bộ: lỗi chỉ thấy qua callback hoặc promise.

::::deep[Producer idempotent: không trùng, không đảo thứ tự khi retry]
Retry gây **trùng** (leader đã ghi nhưng ACK mất) và **đảo thứ tự** (`max.in.flight.requests.per.connection` > 1, batch 1 lỗi rồi retry sau batch 2). `enable.idempotence=true` (mặc định từ Kafka 3.0, cùng với `acks=all`) giải cả hai: mỗi batch có **producer id** và **sequence number** theo partition, broker bỏ trùng và từ chối batch sai thứ tự.

Chỉ chống trùng **trong một phiên producer**; xuyên phiên cần `transactional.id`. `send` là bất đồng bộ: `try/catch` không bắt lỗi broker, chỉ callback hoặc `future.get()` mới thấy.

Giới hạn của idempotence: `max.in.flight.requests.per.connection` ≤ 5. `send` trả về `Future<RecordMetadata>`.

Idempotent: làm lại nhiều lần vẫn như một lần. Restart producer có id mới. `send` chỉ đưa record vào buffer. Transaction chạy bên trong thế nào (coordinator, control marker, LSO, fencing) có ở [bài producer bên trong](/posts/kafka-producer-ben-trong).

:::pitfall[Retry không có idempotence làm đảo thứ tự record]{level=senior}
Với `enable.idempotence=false`, `retries` > 0 và `max.in.flight.requests.per.connection` > 1: batch A gửi trước lỗi tạm thời, batch B gửi sau thành công, rồi A được retry và nằm **sau** B trong log. Với "nạp tiền" rồi "rút tiền" của cùng tài khoản, consumer thấy sai thứ tự. Đừng tắt idempotence (một số cấu hình cũ hay framework ghi đè `acks=1` sẽ ngầm tắt nó); buộc phải tắt thì đặt `max.in.flight.requests.per.connection=1`.
:::
::::

::::deep[Thí nghiệm thiếu ISR và lỗi app thật sự thấy]
Mỗi partition có `replication.factor` bản (thường 3). Follower liên tục gửi fetch request tới leader.

Thí nghiệm trên cluster 3 broker, dừng broker 3: topic `strict` (`min.insync.replicas=3`, ISR còn 2) vẫn nhận ghi từ producer `acks=1`.

| Topic | RF | `min.insync.replicas` | ISR còn | `acks=all` | `acks=1` |
| --- | --- | --- | --- | --- | --- |
| `payments` | 3 | 2 | 2 | Ghi được | Ghi được |
| `strict` | 3 | 3 | 2 | **Lỗi** sau `delivery.timeout.ms` | Ghi được |

Phần này theo tài liệu Kafka. Trong lúc chờ follower, request `acks=all` nằm trong "purgatory" của broker, được hẹn giờ bằng hierarchical timing wheel. Với `acks=0` producer không đợi phản hồi. `min.insync.replicas` đặt ở topic/broker.

:::pitfall[Ứng dụng không thấy `NotEnoughReplicasException` mà thấy `TimeoutException`]{level=senior}
`NotEnoughReplicasException` là lỗi retriable, nên Java producer tự retry tới khi hết `delivery.timeout.ms` (mặc định 2 phút). Trong thí nghiệm, callback nhận `TimeoutException: Expiring 1 record(s) ... ms has passed since batch creation`, không phải lỗi gốc, nên dashboard chỉ thấy "timeout" và dễ đổ cho mạng. Cách thấy lỗi gốc: theo dõi metric broker (`UnderMinIsrPartitionCount`, `UnderReplicatedPartitions`) và log producer mức WARN. Đặt `delivery.timeout.ms` theo SLA thay vì để mặc định.
:::
::::

## 5. Làm việc với AI

**Ý chính:** AI hay "tăng độ bền" bằng những chỗ sai (fsync, retry vô hạn) và quên rằng độ bền là thuộc tính của cả topic lẫn mọi producer.

**Giao cho AI:** viết `ProducerBench` đo nhiều cấu hình, script `docker pause`/`docker kill` broker, chương trình đọc lại topic để đếm message mất và trùng, tóm tắt `kafka-topics --describe` thành bảng leader/ISR.

**Tự kiểm trong code AI viết:**

- [ ] Mọi producer ghi vào topic quan trọng đều `acks=all`; không có service nào `acks=1` "cho nhanh".
- [ ] Topic có RF 3 và `min.insync.replicas=2` (kiểm bằng `kafka-topics --describe`, không tin mô tả).
- [ ] Không tắt `enable.idempotence`; nếu buộc tắt thì `max.in.flight.requests.per.connection=1`.
- [ ] Không có `log.flush.interval.messages=1` hay fsync ép buộc để "bền hơn".
- [ ] Lỗi gửi được xử lý trong callback, không bằng `try/catch` quanh `send`.
- [ ] Mọi sự kiện cần đúng thứ tự với nhau dùng cùng một key.
- [ ] Thêm partition cho topic có key thì có kế hoạch giữ thứ tự (chờ xả hết, hoặc topic mới).

**Prompt mẫu:**

```text
Topic payments: RF 3, 12 partition, cluster Kafka 4.3, 3 broker chạy controller chung. Đây là cấu hình producer của 3 service ghi vào topic.
1. Với từng service, record đã ACK nằm trên tối thiểu mấy máy? Mất 1 broker, 2 broker thì sao?
2. Chỉ ra mọi cấu hình làm min.insync.replicas mất tác dụng, hoặc làm idempotence bị tắt ngầm.
3. Sự kiện nào có thể bị xử lý sai thứ tự, vì sao?
4. Viết kịch bản docker pause/kill để chứng minh từng điểm, kèm số message mất và trùng mong đợi.
Chưa sửa cấu hình cho tới khi tôi đồng ý.
```

## 6. Bài tập thời AI

**Ý chính:** luyện phán đoán: duyệt cấu hình AI viết, chọn giữa hai đề xuất, đọc sự cố thứ tự.

### Bài 1: Duyệt PR "tăng độ bền" của AI

AI mở PR cho service ví với mô tả "bền tuyệt đối, vẫn nhanh": broker `log.flush.interval.messages=1`; producer `acks=1`, `retries=10`, `max.in.flight.requests.per.connection=5`; topic `min.insync.replicas=2`. Tìm lỗi và đề xuất cấu hình đúng.

::::deep[Lời giải Bài 1]
- `log.flush.interval.messages=1`: fsync mỗi message, throughput sụp mà không cứu được khi broker hỏng đĩa. Bỏ; độ bền đến từ replication.
- `acks=1`: `min.insync.replicas=2` không có tác dụng, leader chết trước khi follower kịp chép là mất (lab: 60.640 message). Đổi thành `acks=all`.
- `acks=1` để idempotence ở mặc định thì client tắt ngầm idempotence; cộng `retries` và 5 in-flight request là có thể đảo thứ tự "nạp tiền" và "rút tiền". Với `acks=all` và idempotence bật, giữ được tối đa 5 in-flight mà vẫn đúng thứ tự.
- `retries=10`: nên để `retries` mặc định và giới hạn bằng `delivery.timeout.ms` theo SLA.
::::

### Bài 2: Chọn giữa hai đề xuất số partition

Topic `clickstream` cần 600 MB/giây lúc cao điểm. Một producer ghi được khoảng 100 MB/giây vào một partition, một consumer xử lý được 30 MB/giây. Dự kiến tải tăng gấp đôi trong 2 năm. AI đề xuất 20 partition "vừa đủ, thêm sau cũng được"; đồng nghiệp đề xuất 48. Chọn và giải thích.

::::deep[Lời giải Bài 2]
Hiện tại: max(600/100, 600/30) = max(6, 20) = 20 partition, consumer là giới hạn. Sau 2 năm: 1.200/30 = 40. Vì không giảm được và tăng thì phá thứ tự theo key, chọn khoảng 40–48 partition ngay từ đầu (48 chia hết cho 2, 3, 4, 6, 8, 12 nên dễ cân consumer). Bắt đầu khoảng 20 consumer, tăng dần tới 48 khi cần. "Thêm sau cũng được" chỉ đúng khi topic không có key.
::::

### Bài 3: Đọc sự cố `REFUND` trước `PAYMENT`

Service ví gửi các sự kiện `TOPUP`, `PAYMENT`, `REFUND` vào topic `wallet-transactions` 12 partition. Consumer cập nhật số dư và đôi khi thấy `REFUND` trước `PAYMENT` của cùng giao dịch. Tìm nguyên nhân có thể và cách sửa.

::::deep[Lời giải Bài 3]
Nguyên nhân thường gặp:

1. Producer không đặt key, nên record rải đi nhiều partition và consumer khác nhau xử lý song song.
2. Key là `transaction_id` cho `PAYMENT` nhưng `refund_id` cho `REFUND`, nên vào hai partition khác nhau.
3. Idempotence bị tắt và có retry với nhiều in-flight request.
4. Consumer tự xử lý song song bằng thread pool trong một partition.

Sửa: dùng **cùng một key cho mọi sự kiện cần đúng thứ tự với nhau**, ở đây là `account_id` (thứ tự theo tài khoản là thứ số dư cần); giữ `enable.idempotence=true`; consumer muốn song song trong một partition thì phải song song theo key, không theo record.
::::

::::deep[Tham khảo]
- [Kafka: upgrade notes 4.0–4.4](https://kafka.apache.org/44/getting-started/upgrade/) (chỉ còn KRaft, bỏ `message.format.version`, KIP-896, ELR bật mặc định từ 4.1).
- [Apache Kafka 4.0.0 release announcement](https://kafka.apache.org/blog/2025/03/18/apache-kafka-4.0.0-release-announcement/) (bỏ ZooKeeper, bỏ message format v0/v1).
- [KIP-724: Drop support for message formats v0 and v1](https://cwiki.apache.org/confluence/display/KAFKA/KIP-724:+Drop+support+for+message+formats+v0+and+v1) (không còn down-conversion).
- [Kafka 4.4: Eligible Leader Replicas](https://kafka.apache.org/44/operations/eligible-leader-replicas/).
- [Kafka 4.4: producer configs](https://kafka.apache.org/44/configuration/producer-configs/) (`linger.ms` đổi từ 0 thành 5 ở 4.0).
- [Apache Kafka 3.9.0 release announcement](https://kafka.apache.org/blog/2024/11/06/apache-kafka-3.9.0-release-announcement/) (tiered storage sẵn sàng cho production, quorum KRaft động).
::::

## Ghi nhớ

- [ ] "Nhanh" là throughput; `linger.ms` đổi latency lấy throughput.
- [ ] Bốn lý do phía broker, và khi nào zero-copy bị tắt.
- [ ] Vì sao tăng partition phá thứ tự theo key; chọn số partition từ đầu.
- [ ] Ba cấu hình chống mất dữ liệu; `acks=1` vô hiệu hoá `min.insync.replicas`.
- [ ] Phân biệt ISR, high watermark, unclean leader election; biết ELR làm gì trên Kafka 4.x.
- [ ] Idempotent producer chặn trùng và đảo thứ tự bằng producer id + sequence.
- [ ] Duyệt cấu hình producer AI viết theo checklist ở mục 5, đòi kịch bản kill broker làm bằng chứng.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| append-only log | /əˈpend ˈəʊnli lɒɡ/ | log chỉ ghi thêm vào cuối | "Each partition is an append-only log, so writes are sequential." |
| sequential I/O | /sɪˈkwenʃl ˌaɪ ˈəʊ/ | đọc ghi tuần tự | "Sequential I/O is why disks aren't the bottleneck for Kafka." |
| page cache | /peɪdʒ kæʃ/ | bộ nhớ đệm file của hệ điều hành | "Consumers reading the tail are served from the page cache." |
| zero-copy | /ˈzɪərəʊ ˈkɒpi/ | gửi dữ liệu không copy qua user space | "TLS disables zero-copy because the broker has to encrypt in the JVM." |
| replication factor | /ˌreplɪˈkeɪʃn ˈfæktə/ | số bản sao của partition | "We run a replication factor of three across availability zones." |
| in-sync replica (ISR) | /ɪn sɪŋk ˈreplɪkə/ | replica đã bắt kịp leader | "With acks=all, the leader waits for every in-sync replica." |
| high watermark | /haɪ ˈwɔːtəmɑːk/ | offset lớn nhất đã có trên mọi ISR | "Consumers can only read up to the high watermark." |
| unclean leader election | /ʌnˈkliːn ˈliːdə ɪˈlekʃn/ | bầu leader từ replica chưa bắt kịp | "We keep unclean leader election off for payment topics." |
| idempotent producer | /ˌaɪdemˈpəʊtənt/ | producer retry không tạo trùng | "The idempotent producer uses sequence numbers to drop duplicates." |
| partition key | /pɑːˈtɪʃn kiː/ | key quyết định partition | "We use the account id as the partition key to keep per-account order." |
