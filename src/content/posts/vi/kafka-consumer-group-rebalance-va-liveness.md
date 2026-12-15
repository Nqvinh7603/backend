---
title: "Kafka consumer group bên trong: rebalance, assignor, static membership và liveness"
description: "Coordinator và group leader, JoinGroup/SyncGroup, đo bốn cách gán partition trên Kafka 4.3, static membership khi rolling deploy, heartbeat với max.poll.interval.ms, vòng lặp xử lý lại vô tận và poison pill."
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

- **Eager rebalance**: mọi consumer trả hết partition; đo được 10 lần thu hồi dù chỉ cần 4.
- **Cooperative-sticky** chỉ thu hồi phần phải chuyển; KIP-848 (Kafka 4.0+) đưa việc chia về broker.
- **Static membership** (`group.instance.id`): restart trong `session.timeout.ms` thì không rebalance.
- Hai kiểm tra: heartbeat (45 s) là còn sống, `max.poll.interval.ms` (5 phút) là còn làm việc.
- Batch lâu hơn `max.poll.interval.ms` thành vòng lặp xử lý lại mãi.

**Đọc tiếp nếu:** lag tăng vọt mỗi lần deploy, hoặc consumer xử lý lại cùng batch mà không có lỗi nào làm nó dừng.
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

## 1. Vấn đề

Service có 20 pod, mỗi pod một consumer, đọc topic 60 partition. Mỗi lần rolling deploy, lag tăng vọt trong **10 phút**: khoảng 40 lần rebalance, mỗi lần cả group dừng. Cùng tháng, một consumer xử lý lại đúng 5 record từ offset 0 suốt cả buổi chiều, dù heartbeat vẫn đều.

## 2. Ý chính

**Coordinator** là broker làm leader của partition `hash(group.id) % 50` của `__consumer_offsets`, quản lý thành viên, offset, liveness. Ở giao thức classic, việc chia partition do một consumer làm: **group leader**. Mỗi rebalance tạo **generation** mới; commit mang generation cũ bị từ chối.

| Assignor | Khi thêm c3 vào group 2 consumer | Dùng khi | Không dùng khi |
| --- | --- | --- | --- |
| Range (eager) | thu hồi 10 lần (c1), 4 partition đổi chủ | cần co-partitioning (join hai topic) | nhiều topic: phần dư dồn vào một consumer |
| CooperativeSticky | thu hồi 4 lần, 2 partition đổi chủ | mặc định cho classic | cần co-partitioning |
| KIP-848 (`group.protocol=consumer`) | 4 lần, 2 đổi chủ, không rào chắn | broker và client đều 4.x | client cũ |

Đo trên Kafka 4.3, hai topic mỗi topic 3 partition. Mặc định client Java là `[RangeAssignor, CooperativeStickyAssignor]`, tức **vẫn dùng range**: muốn cooperative phải khai báo rõ, qua hai lượt rolling deploy.

### 2.1 Còn sống hay còn làm việc?

| Kiểm tra | Ai làm | Mặc định | Hỏng khi |
| --- | --- | --- | --- |
| Còn sống | heartbeat thread | `session.timeout.ms` 45 s | process chết, mạng đứt, GC dừng lâu |
| Còn làm việc | client đo giữa hai `poll()` | `max.poll.interval.ms` 300 s | batch quá lâu, thread treo |

Quá hạn poll → rời group → commit bị từ chối (`CommitFailedException`) → `poll` kế nhận lại từ offset cũ → lại quá hạn. Tăng `session.timeout.ms` **không** giúp. Tính trước: `max.poll.records × p99 một record < max.poll.interval.ms`, dư gấp 2.

**Static membership**: member động gửi LeaveGroup khi đóng và gây rebalance ngay; member tĩnh không gửi, coordinator chờ hết session timeout. Lợi: rolling deploy không rebalance. Giá: pod chết thật thì partition không ai đọc tới hết timeout.

## 3. Trong Java

Cấu hình cho 20 pod và bỏ qua **poison pill**.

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

Không `seek`, `poll()` ném lại đúng lỗi đó mãi, cả partition đứng. Với `group.protocol=consumer`, bỏ `partition.assignment.strategy` và `session.timeout.ms` khỏi client: đặt cùng nhau thì `ConfigException`. Spring Kafka: `ErrorHandlingDeserializer` + `DefaultErrorHandler` + `DeadLetterPublishingRecoverer`.

::::deep[Rebalance listener, poison pill và thứ tự]
- `onPartitionsRevoked`: consumer còn là thành viên hợp lệ, commit phần đã xử lý xong của partition sắp mất. `onPartitionsLost` (bị đá, hết session): **không** commit được nữa; dọn state cục bộ và chấp nhận phần đó sẽ được xử lý lại.
- Bỏ poison pill sang DLT thì các event sau của **cùng key** được xử lý trước event hỏng: phá thứ tự theo key. Luồng cần thứ tự tuyệt đối (sổ cái) thì dừng partition và báo người trực, hoặc chặn key đó và đưa event sau của nó vào DLT theo.
- Retry vài lần cho lỗi tạm thời (DB timeout), DLT ngay cho lỗi vĩnh viễn (deserialize, validation).
- Metric `time-between-poll-max` chạm gần `max.poll.interval.ms` là cảnh báo sớm trước khi vòng lặp bắt đầu.
- `KafkaConsumer` thiếu `group.id` mà gọi `subscribe()` thì ném `InvalidGroupIdException`; group ngẫu nhiên `console-consumer-xxxxx` là của công cụ dòng lệnh.
::::

## 4. Làm việc với AI

**Giao cho AI:** tính `max.poll.records` từ p99, test giết consumer giữa batch.

**Tự kiểm trong code AI viết:**

- [ ] Assignor ghi rõ (cooperative) hoặc dùng `group.protocol=consumer`; không để mặc định range.
- [ ] `max.poll.records × p99 < max.poll.interval.ms / 2`.
- [ ] Có xử lý `RecordDeserializationException` (seek qua, DLT).
- [ ] Commit trong `onPartitionsRevoked`, không trong `onPartitionsLost`.
- [ ] Static membership: `session.timeout.ms` > p99 thời gian restart.

## 5. Bài tập

### Bài 1: Đọc sự cố vòng lặp xử lý lại

Log consumer: `poll -> 5 records from offset 0`, 6 giây sau `commitSync FAILED: CommitFailedException ... kicked out of the group`, rồi `LOST [orders-0]`, `assigned [orders-0]`, lại `poll -> 5 records from offset 0`. Lặp 3 vòng. Cấu hình: `max.poll.interval.ms=4000`, `max.poll.records=5`, mỗi record xử lý 1,2 s. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 1]
- **Chẩn đoán:** 5 × 1,2 s = 6 s > 4 s. Consumer bị đá vì quá hạn poll, commit bị từ chối, partition quay về offset 0. Heartbeat vẫn đều nên consumer trông khoẻ; side effect bị lặp mỗi vòng.
- **15 phút:** hạ `max.poll.records` xuống 1 hoặc tăng `max.poll.interval.ms`, deploy lại.
- **Sửa gốc:** tính `max.poll.records` theo công thức có dư gấp 2; nếu một record vốn chạy lâu, tách ra hàng đợi việc riêng và commit offset sau khi giao việc; xử lý phải idempotent vì vòng lặp đã làm trùng.
::::

### Bài 2: Chọn cách giảm lag khi deploy

20 pod, 60 partition, assignor mặc định, mỗi pod restart khoảng 40 giây. AI đề xuất tăng `session.timeout.ms` lên 5 phút. Đánh giá, đề xuất theo thứ tự.

::::deep[Lời giải Bài 2]
Tăng session timeout một mình không giúp: member động vẫn gửi LeaveGroup khi đóng, gây rebalance ngay; và pod chết thật thì 5 phút không ai đọc partition của nó.

Theo thứ tự:
1. Broker và client đều 4.x: `group.protocol=consumer`, không rào chắn, mỗi pod chỉ ảnh hưởng phần của nó.
2. Còn classic: `CooperativeStickyAssignor`, qua hai lượt rolling deploy.
3. Static membership: `group.instance.id=${POD_NAME}` (StatefulSet để tên ổn định), `session.timeout.ms` khoảng 60 s.
4. Kiểm `max.poll.interval.ms` đủ ngắn để rebalance không phải chờ batch dài.
::::

## Tóm tắt

- Eager rebalance dừng cả group; cooperative chỉ chuyển phần cần chuyển.
- Mặc định client Java vẫn là range: khai báo cooperative hoặc dùng KIP-848.
- Static membership tránh rebalance khi restart, đổi lại phát hiện chết chậm.
- Batch lâu hơn `max.poll.interval.ms` thành vòng lặp xử lý lại.
- Poison pill: `seek` qua và đưa vào DLT, biết cái giá về thứ tự.

Đọc thêm: [Phần 1: Producer bên trong](/posts/kafka-producer-ben-trong).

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
