---
title: "Kafka consumer group bên trong: rebalance, assignor, static membership và liveness"
description: "Mỗi lần deploy 20 pod là lag tăng vọt mười phút, và có một consumer chiều nào cũng xử lý lại đúng 5 record. Hai sự cố dẫn tới cách một consumer group chia partition, và cách Kafka quyết định một consumer còn làm việc hay không."
date: 2026-11-18
area: messaging
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [consumer-group, rebalance, cooperative-sticky, static-membership, kip-848, consumer-liveness]
---

> Cụm bài **Kafka bên trong**: [1. Producer bên trong](/posts/kafka-producer-ben-trong) · **2. Consumer group, rebalance và liveness**

:::summary
Mỗi lần một pod rời hoặc vào group, Kafka chia lại partition, và kiểu chia mặc định bắt cả group dừng. Chuyển sang giao thức mới của Kafka 4 hoặc `CooperativeStickyAssignor`, thêm `group.instance.id` cố định thì deploy êm hơn nhiều. Riêng chuyện xử lý lại mãi một batch thì do batch chạy lâu hơn `max.poll.interval.ms`, tăng `session.timeout.ms` không chữa được.
:::

::::sheet
### Rebalance trong giao thức classic
Mỗi group có một broker làm **coordinator**, và một consumer làm group leader để tính cách chia partition. Ở chế độ eager, cả group dừng đọc cho tới khi chia xong.

```mermaid
sequenceDiagram
  participant C0 as Consumer 0 (leader)
  participant C1 as Consumer 1
  participant GC as Coordinator
  C0->>GC: JoinGroup
  C1->>GC: JoinGroup
  C0->>C0: chạy assignor
  C0->>GC: SyncGroup(phân chia)
  GC-->>C1: phần của C1
```

### So sánh bốn partition assignor
Assignor tốt chia đều và ít phải chuyển partition. Bảng này đo với hai topic, mỗi topic 3 partition, lần lượt thêm consumer c2 và c3.

| Assignor | Số lần thu hồi ở c1 / c2 | Partition đổi consumer khi thêm c3 |
| --- | --- | --- |
| Range (eager) | 10 / 2 | 4 |
| RoundRobin (eager) | 9 / 3 | 4 |
| CooperativeSticky | 4 / 1 | 2 |
| KIP-848 `uniform` | 4 / 1 | 2 |

### Static membership với group.instance.id
**Static membership** là đặt `group.instance.id` cố định cho mỗi pod. Pod restart trong `session.timeout.ms` thì nhận lại partition cũ và group không rebalance.

- Rolling deploy 20 pod không còn gây 40 lần rebalance
- Pod chết thật thì partition của nó chờ hết session timeout
- Đặt session timeout dài hơn p99 thời gian restart pod
- Hai instance trùng id thì giao thức classic chặn instance cũ

### Giao thức consumer group mới KIP-848
Từ Kafka 4.0, đặt `group.protocol=consumer` thì broker tính cách chia và báo qua heartbeat. Cả group không còn phải dừng để chờ nhau.

| | Classic | KIP-848 |
| --- | --- | --- |
| Ai tính phân chia | Group leader (client) | Coordinator (broker) |
| Một consumer chậm | Chậm cả group | Chỉ chậm phần của nó |
| Session, heartbeat | Client đặt | Broker đặt |

### Heartbeat và max.poll.interval.ms
**Heartbeat** từ thread nền cho biết process còn chạy, im 45 giây là bị loại. **`max.poll.interval.ms`** giới hạn khoảng cách giữa hai lần `poll()`, mặc định 5 phút.

```mermaid
flowchart TD
  A["poll 5 record, xử lý 6 s"] --> B["Quá max.poll.interval.ms 4 s"]
  B --> C["Bị đá, commitSync thất bại"]
  C --> D["Nhận lại partition từ offset cũ"]
  D --> A
```

### Bỏ qua record không deserialize được
Record hỏng làm `poll()` ném `RecordDeserializationException` mãi ở cùng một offset. Hãy ghi record đó lại rồi `seek` sang offset kế tiếp.

```java
try {
  for (var r : consumer.poll(Duration.ofMillis(500)))
    handle(r);
  consumer.commitSync();
} catch (RecordDeserializationException e) {
  deadLetter.send(e.topicPartition(), e.offset(), e);
  consumer.seek(e.topicPartition(), e.offset() + 1);
}
```

### Ghi nhớ
- Trong một group, mỗi partition chỉ giao cho một consumer.
- Client Java mặc định vẫn chia theo range.
- `max.poll.records` × p99 mỗi record nên dưới nửa `max.poll.interval.ms`.
- Gọi `subscribe()` mà thiếu `group.id` thì `KafkaConsumer` báo lỗi.
### Điểm phỏng vấn
- Eager khác cooperative? → Eager trả hết partition, cooperative chỉ thu hồi phần phải chuyển.
- Heartbeat khác `max.poll.interval.ms`? → Heartbeat báo process còn chạy, poll interval kiểm việc xử lý còn tiến triển.
- Làm sao rolling deploy 50 pod mà không tăng lag? → Dùng static membership cùng cooperative-sticky hoặc KIP-848.
### Lỗi thường gặp
- Tăng `session.timeout.ms` khi batch xử lý chậm, việc này không có tác dụng.
- Commit trong `onPartitionsLost`, lúc partition có thể đã thuộc consumer khác.
- Bật KIP-848 mà vẫn đặt `session.timeout.ms` ở client, consumer không khởi động.
::::

Service có 20 pod, mỗi pod một consumer, cùng đọc một topic 60 partition. Mỗi lần deploy có chừng 40 lần rebalance, lag tăng vọt và khoảng mười phút sau mới hạ. Cùng tháng đó, một consumer khác xử lý đi xử lý lại đúng 5 record suốt cả buổi chiều, trong khi heartbeat vẫn đều và dashboard không báo lỗi.

## Rebalance kiểu eager làm cả consumer group dừng

**Với kiểu chia mặc định của client Java, mỗi lần có consumer vào hay rời, cả group dừng đọc để chia lại partition.**

```mermaid
sequenceDiagram
  participant C0 as Consumer 0 (leader)
  participant C1 as Consumer 1
  participant GC as Coordinator
  C0->>GC: JoinGroup
  C1->>GC: JoinGroup
  GC-->>C0: bạn là leader
  C0->>GC: SyncGroup(phân chia)
  GC-->>C1: phần của C1
```

Việc chia lại gọi là rebalance. Coordinator là broker điều phối, còn group leader là consumer tính ai nhận partition nào.

| Kiểu chia | Cách làm | Số lần thu hồi ở consumer đầu |
| --- | --- | --- |
| Range (mặc định, eager) | Trả hết partition, đợi chia xong rồi nhận lại | 10 |
| `CooperativeStickyAssignor` | Chỉ thu phần phải chuyển đi | 4 |

Đo trên Kafka 4.3, hai topic mỗi topic 3 partition, thêm dần consumer thứ hai rồi thứ ba.

- Broker và client đều 4.x: đặt `group.protocol=consumer` (KIP-848). Broker tự tính và báo riêng từng consumer, cả group không phải chờ nhau.
- Chưa nâng cấp được: khai rõ `CooperativeStickyAssignor`. Danh sách mặc định có sẵn nó sau range, nên một lượt rolling deploy là bỏ được range.
- Join hai topic, cần partition cùng số trên cùng consumer: giữ range.

## Static membership tránh rebalance khi pod restart

**Đặt `group.instance.id` cố định thì pod restart nhận lại partition cũ, và deploy không gây rebalance.**

Đây là static membership. Pod tắt không báo rời group, coordinator giữ partition cho nó tới hết `session.timeout.ms`.

- `session.timeout.ms` dài hơn thời gian restart một chút: pod tắt chừng 40 giây thì đặt khoảng 60 giây.
- Id phải giữ nguyên qua các lần restart, trên Kubernetes thì dùng StatefulSet.

Đổi lại, pod chết thật thì partition của nó không ai đọc trong 60 giây ấy.

## Quá max.poll.interval.ms thì consumer bị loại khỏi group

**Heartbeat đều chưa chắc consumer ổn. Xử lý một batch quá `max.poll.interval.ms` là bị loại khỏi group.**

| Kiểm tra | Giới hạn mặc định | Phát hiện điều gì |
| --- | --- | --- |
| Heartbeat, do thread nền gửi | 45 giây | Process đã chết |
| Khoảng cách giữa hai lần `poll()` | 5 phút | Xử lý quá lâu |

Sự cố thứ hai diễn ra như sau:

1. Consumer lấy 5 record, xử lý 6 giây trong khi giới hạn là 4 giây, nên bị loại.
2. Commit bị từ chối bằng `CommitFailedException`.
3. `poll()` lần sau vào lại group, nhận đúng 5 record đó từ offset cũ.

Tăng `session.timeout.ms` ở đây vô ích. Hãy giữ `max.poll.records` nhân p99 của một record dưới một nửa `max.poll.interval.ms`, và theo dõi `time-between-poll-max`.

## Record không deserialize được làm partition bị kẹt

**`poll()` ném mãi cùng một lỗi ở cùng một offset, nên code phải tự `seek` qua record hỏng.**

```java
props.put(ConsumerConfig.GROUP_INSTANCE_ID_CONFIG, System.getenv("POD_NAME"));   // static member
props.put(ConsumerConfig.SESSION_TIMEOUT_MS_CONFIG, 60_000);                     // > thời gian restart
props.put(ConsumerConfig.PARTITION_ASSIGNMENT_STRATEGY_CONFIG,
          CooperativeStickyAssignor.class.getName());
props.put(ConsumerConfig.MAX_POLL_RECORDS_CONFIG, 100);   // 100 × p99 1,2 s = 120 s < 300 s

while (running) {
    try {
        for (var r : consumer.poll(Duration.ofMillis(500))) handle(r);
        consumer.commitSync();
    } catch (RecordDeserializationException e) {
        deadLetter.send(e.topicPartition(), e.offset(), e);   // ghi lại để điều tra
        consumer.seek(e.topicPartition(), e.offset() + 1);    // bỏ qua record hỏng
    }
}
```

| Loại dữ liệu | Khi gặp record hỏng |
| --- | --- |
| Thông báo | Bỏ qua được, dù event sau của cùng key sẽ được xử lý trước nó |
| Kế toán | Dừng partition và báo người trực |

Spring Kafka có sẵn `ErrorHandlingDeserializer` với `DefaultErrorHandler`, xem [bài về Spring Kafka](https://steelreed.com/posts/spring-kafka-spring-amqp-thuc-chien/).

Dùng `group.protocol=consumer` thì bỏ hai dòng `SESSION_TIMEOUT_MS` và `PARTITION_ASSIGNMENT_STRATEGY`, giới hạn này giờ đặt ở broker. Để lại thì consumer không khởi động, báo `session.timeout.ms cannot be set when group.protocol=CONSUMER`.

## Bài tập

### Bài 1: Đọc log consumer xử lý lặp lại một batch

Log consumer: `poll -> 5 records from offset 0`, 6 giây sau `commitSync FAILED: CommitFailedException ... kicked out of the group`, rồi `LOST [orders-0]`, `assigned [orders-0]`, lại `poll -> 5 records from offset 0`. Lặp ba vòng. Cấu hình có `max.poll.interval.ms=4000`, `max.poll.records=5`, mỗi record xử lý 1,2 giây. Trong 15 phút đầu bạn đổi gì, và về lâu dài sửa ra sao?

::::deep[Lời giải Bài 1]
5 × 1,2 = 6 giây, quá giới hạn 4 giây, nên vòng nào cũng bị đưa ra trước khi kịp commit.

Trong 15 phút đầu, hạ `max.poll.records` xuống 1 hoặc tăng `max.poll.interval.ms`, rồi deploy lại.

Về lâu dài, tính `max.poll.records` theo p99 và chừa dư gấp đôi. Nếu một record vốn đã chạy lâu thì chuyển nó sang một bảng việc riêng và commit sau khi đã ghi việc vào đó. Kiểm lại dữ liệu nữa: mỗi vòng lặp đã xử lý thật 5 record ấy, chỗ nào không idempotent thì đã bị ghi trùng.
::::

### Bài 2: Tăng session.timeout.ms để giảm lag khi deploy

20 pod, 60 partition, kiểu chia mặc định, mỗi pod restart khoảng 40 giây. Để hết lag khi deploy, AI đề xuất tăng `session.timeout.ms` lên 5 phút. Cách này có giúp không, và bạn làm gì theo thứ tự nào?

::::deep[Lời giải Bài 2]
Một mình nó thì không. Consumer không có `group.instance.id` khi tắt sẽ báo rời group, rebalance xảy ra ngay, không đợi timeout. Còn khi pod chết thật thì partition của nó không ai đọc trong 5 phút.

Thứ tự mình làm:

1. Broker và client đều 4.x thì bật `group.protocol=consumer`.
2. Chưa được thì chuyển sang `CooperativeStickyAssignor`, một lượt rolling deploy để bỏ range khỏi danh sách.
3. Thêm `group.instance.id=${POD_NAME}` với StatefulSet, session timeout khoảng 60 giây.
4. Xem lại độ dài một batch, vì rebalance vẫn phải chờ consumer xử lý xong batch đang làm.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| group coordinator | /ɡruːp koʊˈɔːr.dən.eɪ.t̬ɚ/ | broker quản lý group | "The group coordinator is the leader of the group's offsets partition." |
| rebalance | /ˌriːˈbæl.əns/ | chia lại partition | "Every pod restart triggered a rebalance before we added static membership." |
| stop-the-world | /stɑːp ðə wɝːld/ | dừng toàn bộ | "Eager rebalancing is stop-the-world for the whole group." |
| incremental | /ˌɪŋ.krəˈmen.t̬əl/ | từng phần | "Cooperative rebalancing is incremental; only moved partitions are revoked." |
| assignor | /əˈsaɪ.nɚ/ | bộ chia partition | "The range assignor works per topic, so remainders pile up on one consumer." |
| static membership | /ˈstæt̬.ɪk ˈmem.bɚ.ʃɪp/ | thành viên tĩnh | "With static membership a quick restart keeps the same partitions." |
| liveness | /ˈlaɪv.nəs/ | tính sống, tiến triển | "Heartbeats prove the process is alive; polling proves it's making progress." |
| session timeout | /ˈseʃ.ən ˈtaɪm.aʊt/ | hạn mất heartbeat | "Raising the session timeout doesn't help a slow batch." |
| poison pill | /ˈpɔɪ.zən pɪl/ | record không xử lý được | "One poison pill blocked the partition until we seeked past it." |
| generation | /ˌdʒen.əˈreɪ.ʃən/ | thế hệ của group | "Commits with a stale generation are rejected." |
