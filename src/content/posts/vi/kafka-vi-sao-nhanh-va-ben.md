---
title: "Vì sao Kafka nhanh và bền: log, zero-copy, batching, replication"
description: "Giết leader giữa lúc đang gửi, 60.640 message đã được ack biến mất mà producer không báo lỗi gì. Từ đó xem Kafka giữ dữ liệu ở đâu, vì sao không chờ đĩa mà vẫn bền, và nhờ đâu nó nhanh."
date: 2026-11-18
area: messaging
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [kafka, zero-copy, replication, in-sync-replicas, partitioning, consumer-group]
---

> Cụm bài **Kafka và message broker**: [1. Message broker: 4 bài toán của request-response và cách chọn broker](/posts/message-broker-va-cach-chon) · **2. Vì sao Kafka nhanh và bền: log, zero-copy, batching, replication** · [3. Cấu hình Kafka theo mục tiêu: throughput, latency, durability, availability](/posts/cau-hinh-kafka-theo-muc-tieu)

:::summary
Kafka trả lời "đã nhận" khi record còn nằm trong RAM. Nó bền nhờ record đã có mặt trên máy khác trước câu trả lời đó, với điều kiện producer gửi bằng `acks=all` và topic đặt `min.insync.replicas=2` trên ba bản sao. Nó nhanh vì broker làm rất ít việc cho mỗi record, còn producer gom hàng trăm record vào một request.
:::

::::sheet
### Topic, partition, offset và consumer group
Topic chia thành nhiều partition, mỗi partition là một **log chỉ ghi thêm** được sao sang nhiều broker. Kafka mạnh về throughput, còn latency thì không thấp nhất.

- Record có offset, không sửa được, không bị xoá khi đọc
- Một replica làm leader, các replica khác là follower
- Consumer group chỉ lưu offset cho mỗi partition
- KRaft quản lý metadata, Kafka 4.0 đã bỏ ZooKeeper

### Broker nhanh nhờ ghi tuần tự và page cache
Broker chỉ ghi thêm vào cuối file, rồi trả lời khi dữ liệu còn trong page cache.

| Kỹ thuật | Vì sao nhanh |
| --- | --- |
| Log chỉ ghi thêm | Ghi đĩa tuần tự, không cập nhật B-tree |
| Zero-copy `sendfile` | Không chép qua bộ nhớ của ứng dụng |
| Ghi page cache, không fsync | ACK không phải chờ đĩa |
| Chỉ lưu offset | Thêm consumer group gần như không tốn thêm |

### Zero-copy gửi dữ liệu bằng sendfile
Batch trên đĩa đã đúng định dạng gửi qua mạng nên đi thẳng từ page cache ra card mạng. Bật TLS hoặc broker phải nén lại thì mất **zero-copy**.

```mermaid
flowchart TD
  D["Đĩa"] --> PC["Page cache"]
  PC -->|"cách thường"| U["Buffer ứng dụng"]
  U --> S["Socket buffer"]
  S --> N["Card mạng"]
  PC -->|"sendfile"| N
```

### Producer gom batch, nén và chọn partition theo key
Ít request hơn thì throughput cao hơn. Producer gom batch, nén cả batch (JSON thường nhỏ đi 3–10 lần) và băm key để chọn partition.

```java
props.put("acks", "all");
props.put("enable.idempotence", "true");
props.put("linger.ms", "5");
props.put("compression.type", "lz4");
// cùng key → cùng partition → giữ thứ tự
producer.send(new ProducerRecord<>(
    "payments", accountId, json), callback);
```

### Số partition giới hạn số consumer chạy song song
Trong một group, mỗi partition chỉ giao cho một consumer. Kafka chỉ giữ thứ tự bên trong một partition.

```mermaid
flowchart TD
  P0["P0"] --> C1["Consumer 1"]
  P1["P1"] --> C1
  P2["P2"] --> C2["Consumer 2"]
  P3["P3"] --> C2
  P4["P4"] --> C3["Consumer 3"]
```

### Kafka bền nhờ replication, ISR và acks=all
**ISR** là các replica đang theo kịp leader. Với ba replica, `min.insync.replicas=2` và `acks=all`, record có trên ít nhất hai máy rồi mới được ACK.

| `acks` | Leader ACK khi | Mất dữ liệu khi |
| --- | --- | --- |
| `0` | Không chờ gì | Gặp bất kỳ lỗi nào |
| `1` | Leader đã ghi | Leader chết trước khi follower chép |
| `all` | Mọi replica trong ISR đã có | Mọi replica trong ISR cùng mất |

### Ghi nhớ
- Producer chờ vài ms để gom batch, đổi lại throughput cao hơn.
- Consumer chỉ đọc tới **high watermark**, là chỗ mọi replica trong ISR đã có.
- Tăng partition làm key đổi chỗ, và không giảm lại được.
- Idempotent producer tránh trùng và đảo thứ tự khi retry.
### Điểm phỏng vấn
- Không fsync sao vẫn bền? → Record đã có trên nhiều broker trước khi ACK.
- Kafka giữ thứ tự thế nào? → Chỉ trong một partition; cùng key thì vào cùng partition.
- Unclean leader election là gì? → Replica ngoài ISR lên làm leader, có thể mất dữ liệu.
### Lỗi thường gặp
- Topic đặt `min.insync.replicas=2` nhưng một service gửi `acks=1` nên không được bảo vệ.
- Thiếu ISR, ứng dụng chỉ thấy `TimeoutException` nên đổ nhầm cho mạng.
- Đặt `log.flush.interval.messages=1` làm throughput giảm mạnh, mà hỏng đĩa vẫn mất dữ liệu.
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

Trên một cụm ba broker, producer gửi 300.000 message với `acks=1`. Tạm dừng hai follower 3 giây rồi kill leader, đọc lại topic thì thiếu 60.640 message, dù cái nào cũng đã được ack. Đổi sang `acks=all`, làm lại y như vậy, không thiếu cái nào.

## Broker trả ack khi record còn trong page cache

**Broker trả lời "đã nhận" khi record mới nằm trong RAM, nên một máy mất điện là mất phần chưa kịp xuống đĩa.**

Mỗi partition là một file log chỉ ghi thêm vào cuối. Broker ghi record vào page cache, vùng RAM hệ điều hành dùng để đệm file, rồi trả lời luôn. Nó không gọi `fsync` để ép dữ liệu xuống đĩa. Kafka bù lại bằng bản sao trên máy khác.

## Kafka nhanh nhờ ghi tuần tự, zero-copy và batching

**Kafka chở được nhiều vì ghi nối tiếp, chuyển thẳng dữ liệu ra mạng và gom record thành lô. Từng message riêng lẻ thì không phải nhanh nhất.**

| Kỹ thuật | Vì sao nhanh |
| --- | --- |
| Ghi vào cuối file | Kiểu ghi đĩa rẻ nhất |
| Zero-copy (`sendfile`) | Chuyển thẳng từ page cache ra card mạng. Mất tác dụng khi bật TLS |
| Offset cho mỗi group | Đọc xong không xoá hay đánh dấu gì, thêm group gần như không tốn |
| Batching và nén | Bài lab: 54.895 lên 585.043 record mỗi giây. Mỗi record có thể chờ thêm vài mili giây |

Hai con số của bài lab là gửi ngay từng batch 16 KB, so với chờ tối đa 10 ms để gom batch 64 KB rồi nén `zstd`.

## Kafka bền nhờ replication, ISR và acks=all

**Để không mất message khi một máy chết, dùng ba bản sao, `acks=all` và `min.insync.replicas=2`.**

```mermaid
flowchart TB
  P["Producer: batch, nén, key"] --> L["Leader: append vào page cache"]
  L --> F["Follower kéo về: ISR"]
  F --> HW["High watermark tăng, ACK"]
  L -->|"sendfile"| C["Consumer đọc theo offset"]
```

ISR (in-sync replicas) là các bản sao đang theo kịp leader. Tụt lại quá 30 giây thì bị đưa ra khỏi danh sách.

| Cấu hình | Leader trả lời khi | Mất dữ liệu khi |
| --- | --- | --- |
| `acks=1` | Ghi xong phần của mình | Leader chết trước khi follower kịp chép |
| `acks=all` | Mọi bản sao trong ISR có record | ISR co lại chỉ còn leader |
| Thêm `min.insync.replicas=2` | Như trên, và từ chối ghi khi ISR dưới hai máy | Trường hợp ISR co lại đã được chặn |

Với ba bản sao, mất một máy vẫn ghi được, mất hai máy thì partition ngừng nhận ghi. Với dữ liệu về tiền, ngừng ghi vẫn tốt hơn ghi rồi mất.

Consumer chỉ đọc tới chỗ mọi bản sao trong ISR đã có (high watermark). Đừng bật `unclean.leader.election.enable`, trừ dữ liệu như lượt click: bản sao tụt lại cũng được làm leader và phần nó thiếu bị mất.

## Cấu hình producer acks=all và idempotence cho thanh toán

**`acks` nằm ở từng producer và lỗi chỉ hiện ở callback, nên mỗi service ghi vào topic đều phải cấu hình đúng.**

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

- Để callback trống thì mất message mà không ai biết.
- Topic có `min.insync.replicas=2` mà service khác ghi bằng `acks=1` thì vẫn được nhận và không được bảo vệ.
- Kafka chỉ giữ thứ tự trong một partition. Cùng key, ở đây là mã tài khoản, thì vào cùng partition.

Partition tính bằng hash của key chia lấy dư cho số partition. Tăng từ 3 lên 6 thì `acc-42` có thể sang chỗ khác, event mới được xử lý trước event cũ. Topic có key thì cấp dư partition từ đầu, vì không giảm lại được.

## Bài tập

### Bài 1: Một service gửi `acks=1` vào topic `payments`

Topic `payments` có `replication.factor=3`, `min.insync.replicas=2`. AI báo "đã cấu hình bền". Service `billing` dùng `acks=all`. Service `refund` viết sau, chép từ một template cũ nên đang là `acks=1`. Dữ liệu của `refund` có bền không? Tìm cách chứng minh rồi sửa.

::::deep[Lời giải Bài 1]
Không. `min.insync.replicas` chỉ được kiểm khi producer gửi `acks=all`. `refund` được ack ngay khi leader ghi vào page cache, follower có hay chưa cũng vậy.

Chứng minh bằng cụm ba broker: cho `refund` gửi 300.000 record, tạm dừng hai follower bằng `docker pause`, kill leader rồi đếm lại. Sẽ thiếu hàng chục nghìn record trong khi producer không báo lỗi.

Sửa `refund` thành `acks=all` và bật idempotence. Sau đó quét cấu hình của mọi service ghi vào topic này, vì chỉ cần sót một service là dữ liệu của nó vẫn có thể mất.
::::

### Bài 2: `NotEnoughReplicasException` khi restart một broker

Đang restart lần lượt các broker, tới broker 2 thì producer `acks=all` của `payments` báo `TimeoutException` hàng loạt. Log broker có `NotEnoughReplicasException`. Topic có ba bản sao và `min.insync.replicas=3`. Vì sao, 15 phút đầu làm gì, và sửa gốc thế nào?

::::deep[Lời giải Bài 2]
Mức tối thiểu bằng đúng số bản sao, nên một broker vắng mặt là ISR còn 2, nhỏ hơn 3, và mọi lần ghi `acks=all` bị từ chối. Producer tự thử lại cho tới hết `delivery.timeout.ms`, vì vậy ứng dụng chỉ thấy timeout.

Trong 15 phút đầu, chờ broker 2 vào lại ISR. Nếu nó không lên được thì tạm hạ `min.insync.replicas` của topic xuống 2 bằng `kafka-configs --alter`.

Sửa gốc là để hẳn ở mức 2 với ba bản sao, một broker nghỉ thì vẫn ghi được và record đã ack vẫn an toàn. Đặt cảnh báo theo `UnderMinIsrPartitionCount`.
::::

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
