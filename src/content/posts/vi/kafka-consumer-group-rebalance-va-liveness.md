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
### Rebalance kiểu classic
Mỗi group có một **coordinator** (một broker). Giao thức classic chọn một consumer làm **group leader** để tính phân chia; ở chế độ eager, cả group dừng giữa hai pha.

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

### Đo bốn cách chia
Chọn assignor là cân giữa **chia đều**, **ít di chuyển** và **ít dừng**. Lab: hai topic 3 partition, lần lượt thêm c2, c3.

| Assignor | Thu hồi c1 / c2 | Đổi chủ khi thêm c3 |
| --- | --- | --- |
| Range (eager) | 10 / 2 | 4 |
| RoundRobin (eager) | 9 / 3 | 4 |
| CooperativeSticky | 4 / 1 | 2 |
| KIP-848 `uniform` | 4 / 1 | 2 |

### Static membership
Đặt **`group.instance.id`** cố định (ví dụ tên pod): restart trong `session.timeout.ms` thì nhận lại đúng phần cũ, không ai bị thu hồi.

- Rolling deploy 20 pod: không còn 40 lần rebalance
- Pod chết thật: partition không ai đọc tới hết session
- Session timeout nhỉnh hơn p99 thời gian restart pod
- Hai instance trùng id: instance cũ bị fence

### KIP-848: giao thức mới
Từ Kafka 4.0, `group.protocol=consumer` đưa việc chia về **broker**, gửi qua heartbeat. Không còn group leader, không còn rào chắn toàn group.

| | Classic | KIP-848 |
| --- | --- | --- |
| Ai tính phân chia | Group leader (client) | Coordinator (broker) |
| Một consumer chậm | Chậm cả group | Chỉ chậm phần của nó |
| Session, heartbeat | Client đặt | Broker đặt |

### Liveness: sống và làm việc
**Heartbeat** (thread nền, 45 s) kiểm "còn sống"; khoảng giữa hai lần `poll()` (**`max.poll.interval.ms`**, 5 phút) kiểm "còn làm việc". Hỏng một trong hai là bị đá.

```mermaid
flowchart TD
  A["poll 5 record, xử lý 6 s"] --> B["Quá max.poll.interval.ms 4 s"]
  B --> C["Bị đá, commitSync thất bại"]
  C --> D["Nhận lại partition từ offset cũ"]
  D --> A
```

### Poison pill ở client
Record không deserialize được làm `poll()` ném **`RecordDeserializationException`** ở cùng offset mãi. Ghi lại rồi `seek` qua để partition chạy tiếp.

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
- Trong một group, mỗi partition chỉ có một consumer giữ.
- Mặc định client Java từ 3.0 vẫn dùng range.
- `max.poll.records` × p99 mỗi record < `max.poll.interval.ms`, dư gấp 2.
- `KafkaConsumer` thiếu `group.id` mà `subscribe()` thì ném lỗi.
### Điểm phỏng vấn
- Eager khác cooperative? → Eager trả hết partition; cooperative chỉ thu hồi phần phải chuyển.
- Heartbeat khác `max.poll.interval.ms`? → Heartbeat: còn sống; poll interval: còn tiến lên.
- Rolling deploy 50 pod không tăng lag? → Static membership, cooperative-sticky hoặc KIP-848.
### Lỗi thường gặp
- Tăng `session.timeout.ms` để chữa batch xử lý chậm; không giúp gì.
- Commit trong `onPartitionsLost`: thất bại hoặc đè offset của chủ mới.
- Bật KIP-848 mà giữ `session.timeout.ms` phía client: consumer không khởi động.
::::

Service có 20 pod, mỗi pod một consumer, cùng đọc một topic 60 partition. Cứ deploy là lag tăng vọt, khoảng mười phút sau mới hạ. Đếm trong log thì mỗi lần deploy có chừng 40 lần rebalance: mỗi pod tắt một lần, bật một lần.

Cùng tháng đó, một consumer khác xử lý đi xử lý lại đúng 5 record từ offset 0 suốt cả buổi chiều. Nó không chết, heartbeat vẫn đều, dashboard vẫn xanh.

## Vì sao một pod tắt mà 19 pod kia dừng theo

Trong một group, mỗi partition chỉ giao cho một consumer. Có người vào hay ra thì phải chia lại, và việc đó gọi là rebalance. Một broker đứng ra điều phối, gọi là coordinator, còn người ngồi tính ai lấy phần nào lại là một consumer trong group.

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

Kiểu chia mặc định của client Java là range, và range là kiểu eager: mọi consumer trả hết partition đang giữ, đợi chia xong rồi nhận lại. Mình đo trên Kafka 4.3 với hai topic, mỗi topic 3 partition, thêm dần consumer thứ hai rồi thứ ba. Consumer đầu tiên bị thu hồi 10 lần, trong khi `CooperativeStickyAssignor` làm cùng việc đó chỉ thu 4, vì nó chỉ lấy lại phần phải chuyển đi.

Nếu broker và client đều đã lên 4.x thì đặt `group.protocol=consumer`. Với giao thức này (KIP-848), broker tự tính và báo riêng cho từng consumer, không còn lúc nào cả group phải chờ nhau. Chưa lên được thì khai rõ `CooperativeStickyAssignor`. Danh sách mặc định có sẵn nó đứng sau range, nên bỏ range đi qua một lượt rolling deploy là xong. Giữ range khi bạn join hai topic và cần partition cùng số nằm trên cùng consumer.

## Tắt 40 giây rồi quay lại

Chia lại êm hơn vẫn là chia lại. Với deploy, pod chỉ vắng mặt chừng 40 giây rồi trở về, tốt nhất là để nguyên phần của nó ở đó.

`group.instance.id` làm việc này (static membership). Pod có tên cố định khi tắt sẽ không báo rời group, coordinator giữ chỗ cho tới hết `session.timeout.ms`. Đặt con số đó nhỉnh hơn thời gian restart, khoảng 60 giây, là deploy không sinh ra rebalance nào. Đổi lại, pod chết thật thì partition của nó không ai đọc trong đúng 60 giây ấy. Tên phải ổn định qua các lần restart, nên trên Kubernetes thì dùng StatefulSet.

## Còn sống nhưng không tiến lên

Kafka kiểm tra một consumer theo hai cách. Heartbeat do một thread nền gửi đi, im 45 giây là coi như chết. Riêng `poll()` thì khoảng cách giữa hai lần gọi không được quá `max.poll.interval.ms`, mặc định 5 phút.

Consumer trong chuyện thứ hai lấy 5 record, xử lý hết 6 giây, trong khi giới hạn của nó chỉ có 4 giây. Nó bị đưa ra khỏi group, commit bị từ chối bằng `CommitFailedException`, `poll()` lần sau vào lại group và nhận đúng 5 record đó từ offset cũ. Heartbeat vẫn đều vì thread nền không liên quan gì tới việc xử lý. Tăng `session.timeout.ms` ở đây cũng vô ích.

Muốn tránh thì tính trước. Lấy `max.poll.records` nhân với thời gian xử lý p99 của một record, kết quả nên dưới một nửa `max.poll.interval.ms`. Metric `time-between-poll-max` tiến gần giới hạn là dấu hiệu báo sớm.

## Record hỏng ở đầu hàng

Có một kiểu đứng yên khác: record không đọc nổi, chẳng hạn JSON hỏng. `poll()` ném lỗi, lần sau lại ném đúng lỗi đó ở đúng offset đó. Phải tự bước qua.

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

Bước qua một record thì những event sau của cùng key được xử lý trước nó. Với thông báo thì không sao. Với sổ cái thì nên dừng partition và gọi người trực. Dùng Spring Kafka thì có sẵn `ErrorHandlingDeserializer` với `DefaultErrorHandler`, xem [bài về Spring Kafka](https://steelreed.com/posts/spring-kafka-spring-amqp-thuc-chien/).

Nếu bạn chọn `group.protocol=consumer`, bỏ hai dòng `SESSION_TIMEOUT_MS` và `PARTITION_ASSIGNMENT_STRATEGY` khỏi đoạn trên. Để lại thì consumer không khởi động, báo `session.timeout.ms cannot be set when group.protocol=CONSUMER`. Giới hạn này giờ đặt ở broker.

## Bài tập

### Bài 1: Đọc log của vòng lặp

Log consumer: `poll -> 5 records from offset 0`, 6 giây sau `commitSync FAILED: CommitFailedException ... kicked out of the group`, rồi `LOST [orders-0]`, `assigned [orders-0]`, lại `poll -> 5 records from offset 0`. Lặp ba vòng. Cấu hình có `max.poll.interval.ms=4000`, `max.poll.records=5`, mỗi record xử lý 1,2 giây. Trong 15 phút đầu bạn đổi gì, và về lâu dài sửa ra sao?

::::deep[Lời giải Bài 1]
5 × 1,2 = 6 giây, quá giới hạn 4 giây, nên vòng nào cũng bị đưa ra trước khi kịp commit.

Trong 15 phút đầu, hạ `max.poll.records` xuống 1 hoặc tăng `max.poll.interval.ms`, rồi deploy lại.

Về lâu dài, tính `max.poll.records` theo p99 và chừa dư gấp đôi. Nếu một record vốn đã chạy lâu thì chuyển nó sang một bảng việc riêng và commit sau khi đã ghi việc vào đó. Kiểm lại dữ liệu nữa: mỗi vòng lặp đã xử lý thật 5 record ấy, chỗ nào không idempotent thì đã bị ghi trùng.
::::

### Bài 2: "Tăng session timeout lên 5 phút"

20 pod, 60 partition, kiểu chia mặc định, mỗi pod restart khoảng 40 giây. Để hết lag khi deploy, AI đề xuất tăng `session.timeout.ms` lên 5 phút. Cách này có giúp không, và bạn làm gì theo thứ tự nào?

::::deep[Lời giải Bài 2]
Một mình nó thì không. Consumer không có `group.instance.id` khi tắt sẽ báo rời group, rebalance xảy ra ngay, không đợi timeout. Còn khi pod chết thật thì partition của nó nằm không 5 phút.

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
