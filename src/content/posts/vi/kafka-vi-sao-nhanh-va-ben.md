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

Thử trên một cụm ba broker. Producer gửi 300.000 message với `acks=1`, 20.000 cái mỗi giây. Tạm dừng hai follower 3 giây rồi kill leader. Đọc lại topic từ đầu thì thiếu 60.640 message. Cái nào cũng đã được ack, producer không báo một lỗi nào.

Đổi sang `acks=all`, làm lại y như vậy, không thiếu cái nào. Muốn hiểu vì sao thì phải biết lúc broker nói "đã nhận", record đang nằm ở đâu.

## Broker trả ack khi record còn trong page cache

Mỗi partition là một file log chỉ ghi thêm vào cuối. Broker ghi record vào page cache, vùng RAM mà hệ điều hành dùng để đệm file, rồi trả lời luôn. Nó không gọi `fsync` để ép dữ liệu xuống đĩa; hệ điều hành sẽ tự làm việc đó sau.

Vậy một broker mất điện thì phần chưa xuống đĩa mất theo. Kafka chấp nhận điều này và bù lại bằng bản sao trên máy khác.

## Kafka nhanh nhờ ghi tuần tự, zero-copy và batching

Ghi thêm vào cuối file là kiểu ghi đĩa rẻ nhất. Lúc đọc cũng rẻ, vì dữ liệu trên đĩa đã đúng định dạng gửi qua mạng, nên broker nhờ hệ điều hành chuyển thẳng từ page cache ra card mạng bằng `sendfile`, khỏi chép qua bộ nhớ của mình. Cách này gọi là zero-copy, và nó mất tác dụng khi bật TLS vì broker phải tự mã hoá. Consumer đọc xong thì broker không xoá hay đánh dấu gì, chỉ nhớ một con số offset cho mỗi group ở từng partition. Thêm một group đọc nữa gần như không tốn thêm.

Phần còn lại nằm ở producer. Trong bài lab phía trên, gửi ngay từng batch 16 KB được 54.895 record mỗi giây. Cho nó chờ tối đa 10 ms để gom batch 64 KB rồi nén `zstd` thì được 585.043. Cái giá là mỗi record có thể nằm chờ thêm vài mili giây, nên khi ai đó nói Kafka nhanh, hãy hiểu là nó chở được nhiều. Từng message riêng lẻ thì có hệ thống khác tới sớm hơn.

## Kafka bền nhờ replication, ISR và acks=all

Mỗi partition có một leader nhận ghi và các follower chép theo. Những bản sao đang theo kịp gọi là ISR (in-sync replicas). Tụt lại quá 30 giây thì bị đưa ra khỏi danh sách.

```mermaid
flowchart TB
  P["Producer: batch, nén, key"] --> L["Leader: append vào page cache"]
  L --> F["Follower kéo về: ISR"]
  F --> HW["High watermark tăng, ACK"]
  L -->|"sendfile"| C["Consumer đọc theo offset"]
```

Với `acks=1`, leader ghi xong phần của mình là trả lời. Ở thử nghiệm đầu bài, hai follower mới dừng 3 giây nên vẫn được tính là theo kịp. Leader chết, một trong hai lên thay, và những record nó chưa kịp chép bị mất.

Với `acks=all`, leader đợi mọi bản sao trong ISR có record rồi mới trả lời. Vẫn còn một trường hợp mất dữ liệu: ISR có thể co lại chỉ còn mình leader, lúc đó "mọi bản sao" là một máy. `min.insync.replicas=2` ngăn trường hợp này, vì khi ISR còn dưới hai máy thì broker từ chối ghi. Ba bản sao với mức tối thiểu là hai cho phép mất một máy mà vẫn ghi được. Mất hai máy thì partition ngừng nhận ghi. Với dữ liệu về tiền, ngừng ghi vẫn tốt hơn ghi rồi mất.

Consumer cũng chỉ được đọc tới chỗ mọi bản sao trong ISR đã có, gọi là high watermark. Nhờ vậy nó không xử lý một record rồi record đó biến mất.

Cấu hình `unclean.leader.election.enable` làm mất những bảo đảm ở trên. Bật lên thì bản sao đã tụt lại cũng được làm leader, topic hoạt động lại sớm hơn và mất phần nó thiếu. Mặc định tắt. Mình chỉ bật cho loại dữ liệu như lượt click.

## Cấu hình producer acks=all và idempotence cho thanh toán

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

`send` chạy bất đồng bộ, nên lỗi chỉ hiện ở callback. Để callback trống thì mất message mà không ai biết. Chỗ hay sót nữa là `acks` nằm ở từng producer. Topic có đặt `min.insync.replicas=2` thì một service khác ghi vào đó bằng `acks=1` vẫn được nhận ngay và không được bảo vệ gì.

Key ở đây là mã tài khoản. Kafka chỉ giữ thứ tự trong một partition, và cùng key thì vào cùng partition. Partition được tính bằng hash của key chia lấy dư cho số partition, nên tăng từ 3 lên 6 là `acc-42` có thể sang chỗ khác. Event mới của nó có thể được xử lý trước event cũ còn nằm ở partition cũ. Topic có key thì cấp dư partition từ đầu, vì đã tăng thì không giảm lại được.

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
