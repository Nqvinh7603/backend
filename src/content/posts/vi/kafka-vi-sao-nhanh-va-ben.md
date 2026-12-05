---
title: "Vì sao Kafka nhanh và bền: log, zero-copy, batching, replication"
description: "Kafka không 'nhanh' theo nghĩa latency thấp mà tối ưu cho throughput: log append-only và I/O tuần tự, zero-copy, ghi vào page cache không fsync, consumer rẻ nhờ offset, batching và nén ở client, partition và consumer group. Phần bền: replication, ISR, high watermark, acks, min.insync.replicas, unclean leader election và ELR trên Kafka 4.x (chỉ còn KRaft); kèm cách duyệt cấu hình producer do AI viết."
date: 2026-11-18
area: system-design
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [kafka, zero-copy, replication, in-sync-replicas, partitioning, consumer-group]
---

> Cụm bài **Kafka và message broker**: [1. Message broker: 4 bài toán của request-response và cách chọn broker](/posts/message-broker-va-cach-chon) · **2. Vì sao Kafka nhanh và bền: log, zero-copy, batching, replication** · [3. Cấu hình Kafka theo mục tiêu: throughput, latency, durability, availability](/posts/cau-hinh-kafka-theo-muc-tieu)

:::summary
```mermaid
flowchart TB
  P["Producer: batch, nén, key"] --> L["Leader: append vào page cache"]
  L --> F["Follower kéo về: ISR"]
  F --> HW["High watermark tăng, ACK"]
  L -->|"sendfile"| C["Consumer đọc theo offset"]
```

- Kafka đổi vài ms latency lấy throughput: gom batch, chờ `linger.ms`, nén cả batch.
- Broker nhanh nhờ log append-only, **zero-copy** `sendfile`, ghi page cache không fsync, chỉ lưu offset.
- Partition là đơn vị song song; thứ tự chỉ đảm bảo **trong một partition**; tăng partition làm key đổi partition.
- Bền nhờ replication: `replication.factor=3` + `min.insync.replicas=2` + `acks=all` ở **mọi** producer.
- `acks=1` bỏ qua `min.insync.replicas`; thiếu ISR thì app chỉ thấy `TimeoutException`.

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

## 1. Vấn đề

Producer `acks=1` gửi 300.000 message, 20.000/giây; hai follower tụt lại 3 giây rồi leader bị kill. Đọc lại topic: **60.640 message đã ACK biến mất**, producer không báo lỗi nào. Cùng kịch bản với `acks=all`: mất 0.

## 2. Ý chính

Broker làm ít việc nhất có thể. Độ bền không đến từ đĩa mà từ việc **chép record sang nhiều máy trước khi ACK**. Như cuốn sổ chỉ ghi thêm, có ba bản chép ở ba phòng; người đọc chỉ nhớ mình ở trang nào.

| Quyết định thiết kế | Được gì | Trả giá gì |
| --- | --- | --- |
| Log append-only, I/O tuần tự | đĩa không còn là nút thắt | không sửa, không xoá từng record |
| Zero-copy `sendfile` | không copy qua user space | mất khi bật TLS hoặc broker phải nén lại |
| Ghi page cache, không fsync | ACK không chờ đĩa | một broker mất điện là mất dữ liệu |
| Batch, nén ở client | ít request, ít băng thông | thêm vài ms latency |
| Replication, ISR, `acks=all` | mất một máy không mất record | thiếu replica thì ngừng ghi |

"Nhanh" nghĩa là **throughput cao**, không phải latency thấp nhất.

### 2.1 Chọn gì cho topic của bạn?

Hỏi: record đã ACK nằm trên mấy máy, và mất mấy broker thì ngừng ghi.

| Lựa chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `acks=all` + RF 3 + `min.insync.replicas=2` | tiền, đơn hàng, sổ cái | chỉ một service đặt, service khác vẫn `acks=1` |
| `acks=1` | log, metric chấp nhận mất | dữ liệu đã báo "thành công" cho người dùng |
| Bật unclean leader election | clickstream, metric | thanh toán: replica ngoài ISR lên leader, record nó thiếu mất vĩnh viễn |
| Thêm partition sau khi chạy | topic không key | cần thứ tự theo key |

**ISR** là replica bắt kịp leader trong `replica.lag.time.max.ms` (30 s).

## 3. Trong Java

Producer cho sự kiện thanh toán: key là account id để giữ thứ tự theo tài khoản.

```java
var props = new Properties();
props.put(ProducerConfig.BOOTSTRAP_SERVERS_CONFIG, "kafka-1:9092,kafka-2:9092");
props.put(ProducerConfig.ACKS_CONFIG, "all");                 // chờ mọi replica trong ISR
props.put(ProducerConfig.ENABLE_IDEMPOTENCE_CONFIG, true);    // retry không trùng, không đảo thứ tự
props.put(ProducerConfig.LINGER_MS_CONFIG, 10);
props.put(ProducerConfig.COMPRESSION_TYPE_CONFIG, "lz4");
props.put(ProducerConfig.DELIVERY_TIMEOUT_MS_CONFIG, 60_000);

try (var producer = new KafkaProducer<String, String>(props, new StringSerializer(), new StringSerializer())) {
    var record = new ProducerRecord<>("payments", "acc-42", "{\"type\":\"TOPUP\",\"amount\":200000}");
    producer.send(record, (meta, ex) -> {
        if (ex != null) log.error("publish failed", ex);   // báo động, hoặc để outbox gửi lại
        else log.info("partition={} offset={}", meta.partition(), meta.offset());
    });
}
// 3 record cùng key acc-42: cùng partition, offset tăng dần
```

Ở mọi client (librdkafka cho Go, .NET, Python), `send` bất đồng bộ: lỗi chỉ thấy qua callback hoặc promise.

::::deep[Vì sao không fsync mà vẫn bền, và vì sao thêm partition làm mất thứ tự]
- Broker trả ACK khi record nằm trong **page cache**, không gọi `fsync`; hệ điều hành tự flush sau. Một broker mất điện có thể mất phần chưa flush, nhưng với `acks=all` record đã ở trên ít nhất `min.insync.replicas` máy: mất cả hai cùng lúc mới mất dữ liệu.
- Đọc ghi tuần tự nhanh hơn ngẫu nhiên hàng trăm lần trên HDD. Mỗi partition là các **segment** (mặc định 1 GB) chỉ append, kèm file index offset và index thời gian.
- **Zero-copy** làm được vì batch trên đĩa đúng định dạng gửi qua mạng; broker cần page cache lớn để consumer đọc đuôi log từ RAM.
- Consumer không xoá khi đọc: mỗi group chỉ lưu offset trong `__consumer_offsets`, nên thêm group gần như miễn phí và tua lại được.
- Partitioner lấy `murmur2(key) % số_partition`. Tăng từ 3 lên 6 là key `acc-42` có thể sang partition khác: event mới được xử lý trước event cũ còn trong partition cũ. Partition không giảm được.
- Kafka 4.0 bỏ hẳn ZooKeeper; metadata do controller quorum (KRaft) quản lý.
::::

## 4. Làm việc với AI

**Giao cho AI:** lab Docker 3 broker để kill leader và đếm record mất.

**Tự kiểm trong code AI viết:**

- [ ] Mọi producer ghi vào topic tiền đều `acks=all`, không chỉ service bạn đang xem.
- [ ] Topic có RF 3 và `min.insync.replicas=2`; unclean election tắt.
- [ ] Callback của `send` xử lý lỗi, không bỏ trống.
- [ ] Không tăng partition của topic có key khi đang chạy mà không có kế hoạch chuyển.

## 5. Bài tập

### Bài 1: Duyệt cấu hình "đã bền"

Topic `payments` có `replication.factor=3`, `min.insync.replicas=2`. AI báo "đã cấu hình bền". Service `billing` dùng `acks=all`; service `refund` (viết sau, do AI sinh) dùng mặc định cũ của template: `acks=1`. Dữ liệu của `refund` có bền không? Chứng minh, sửa.

::::deep[Lời giải Bài 1]
Không. `min.insync.replicas` chỉ có tác dụng với producer `acks=all`; producer `acks=1` được ACK ngay khi leader ghi page cache, bất kể follower. Leader chết trước khi follower kịp chép là mất record đã ACK.

Chứng minh: lab 3 broker, `refund` gửi 300.000 record, tạm dừng hai follower (`docker pause`), kill leader, đếm lại: thiếu hàng chục nghìn record, producer không báo lỗi.

Sửa: `acks=all` (và idempotence) cho **mọi** producer ghi vào topic đó; kiểm bằng script quét cấu hình các service, hoặc chặn ở broker bằng quota và review.
::::

### Bài 2: Đọc sự cố ngừng ghi

Rolling restart broker 2. Trong lúc đó, producer `acks=all` của `payments` báo `TimeoutException` hàng loạt; log broker có `NotEnoughReplicasException`. Topic có RF 3, `min.insync.replicas=3`. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- **Chẩn đoán:** min ISR bằng RF. Một broker restart là ISR còn 2 < 3, nên mọi ghi `acks=all` bị từ chối. Client chỉ thấy `TimeoutException` sau khi retry hết `delivery.timeout.ms`.
- **15 phút:** đợi broker 2 quay lại ISR, hoặc tạm hạ `min.insync.replicas` của topic xuống 2 bằng `kafka-configs --alter`.
- **Sửa gốc:** `min.insync.replicas=2` với RF 3: chịu được một broker xuống mà vẫn ghi, vẫn không mất record đã ACK. Thêm alert theo `UnderMinIsrPartitionCount`.
::::

## Tóm tắt

- Kafka đổi vài ms latency lấy throughput: batch, `linger.ms`, nén.
- Log append-only, zero-copy, page cache, chỉ lưu offset làm broker nhanh.
- Thứ tự chỉ trong một partition; tăng partition làm key đổi chỗ.
- Bền nhờ RF 3 + min ISR 2 + `acks=all` ở mọi producer.
- `acks=1` bỏ qua min ISR; min ISR bằng RF thì một broker xuống là ngừng ghi.

Đọc thêm: [Phần 3: Cấu hình Kafka theo mục tiêu](/posts/cau-hinh-kafka-theo-muc-tieu).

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
