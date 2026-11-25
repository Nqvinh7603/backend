---
title: "Kafka consumer group bên trong: rebalance, assignor, static membership và liveness"
description: "Coordinator và group leader, JoinGroup/SyncGroup, đo bốn cách gán partition trên Kafka 4.3, static membership khi rolling deploy, heartbeat với max.poll.interval.ms, vòng lặp xử lý lại vô tận và poison pill."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [consumer-group, rebalance, cooperative-sticky, static-membership, kip-848, consumer-liveness]
---

> Cụm bài **Kafka bên trong**: [1. Producer bên trong](/posts/kafka-producer-ben-trong) · **2. Consumer group, rebalance và liveness**

Consumer group chia partition cho nhiều consumer và chia lại khi có người vào, ra hay chết. Bài này đi vào giao thức bên dưới, đo cái giá của từng cách chia, và trả lời hai câu: "consumer còn sống không?", "nó còn làm việc không?". Bảng tham số nằm ở bài [cấu hình Kafka theo mục tiêu](/posts/cau-hinh-kafka-theo-muc-tieu).

:::summary
- Coordinator là broker giữ partition `hash(group.id) % 50` của `__consumer_offsets`.
- Eager rebalance: mọi consumer trả hết partition; đo được 10 lần thu hồi dù chỉ cần 4.
- Cooperative-sticky chỉ thu hồi phần phải chuyển; KIP-848 (Kafka 4.0+) đưa việc chia về broker.
- Static membership (`group.instance.id`): restart trong `session.timeout.ms` thì không rebalance.
- Hai kiểm tra: heartbeat (45 s) là còn sống, `max.poll.interval.ms` (5 phút) là còn làm việc.
- Bẫy số 1: batch lâu hơn `max.poll.interval.ms` thành vòng lặp xử lý lại mãi.
- Poison pill: `poll()` ném `RecordDeserializationException` ở cùng offset tới khi bạn `seek` qua.

**Hình dung:** ca bếp: có người vào ca, kiểu cũ cả bếp dừng tay trả hết bàn; kiểu cooperative chỉ chuyển vài bàn.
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

## 1. Coordinator và group leader

**Ý chính:** coordinator (broker) quản lý thành viên, offset và liveness; ở classic, việc chia partition lại do một consumer làm: group leader.

- **Coordinator**: broker leader của partition `hash(group.id) % 50` trong `__consumer_offsets`.
- **Group leader**: thường là consumer vào đầu tiên; chạy assignor rồi gửi kết quả cho coordinator.

Tính ở client để đổi assignor không cần nâng cấp broker; KIP-848 đảo lại (mục 5).

:::pitfall[Consumer Java không tự tạo group ngẫu nhiên khi thiếu `group.id`]{level=junior}
Group ngẫu nhiên `console-consumer-xxxxx` là của **`kafka-console-consumer`**. `KafkaConsumer` gọi `subscribe()` thiếu `group.id` thì ném `InvalidGroupIdException`.
:::

::::deep[Tìm coordinator và consumer không có group]
- Consumer hỏi `FindCoordinator(group.id)`; 50 là `offsets.topic.num.partitions`. Mọi broker đều làm coordinator cho một phần các group.
- Group leader nhận danh sách thành viên và đăng ký của họ; assignor tự viết cũng chạy ở client.
- Không có group vẫn đọc được bằng `assign()` (tự chọn partition), nhưng không commit offset được và không có rebalance.
- Câu "mọi consumer phải thuộc một group" chỉ đúng khi dùng `subscribe()`.
::::

## 2. Giao thức classic: JoinGroup, SyncGroup và eager rebalance

**Ý chính:** hai pha, JoinGroup rồi SyncGroup; ở eager, giữa hai pha không ai giữ partition nào.

```mermaid
sequenceDiagram
  participant C0 as Consumer 0 (leader)
  participant C1 as Consumer 1
  participant GC as Coordinator
  C0->>GC: JoinGroup(topics, assignors)
  C1->>GC: JoinGroup(topics, assignors)
  GC-->>C0: bạn là leader, danh sách thành viên
  GC-->>C1: leader là C0
  C0->>C0: chạy assignor
  C0->>GC: SyncGroup(phân chia cho mọi người)
  C1->>GC: SyncGroup()
  GC-->>C0: phần của C0
  GC-->>C1: phần của C1
```

- Mỗi rebalance tạo **generation** mới; commit mang generation cũ bị từ chối.
- **Eager**: mọi consumer gọi `onPartitionsRevoked` cho **toàn bộ** partition; cả group dừng.
- Kích hoạt: consumer vào/ra/bị đá, đổi subscription, topic thêm partition.

## 3. Assignor: đo bốn cách chia

**Ý chính:** cooperative-sticky (hoặc KIP-848) tốt nhất cho hầu hết trường hợp; range chỉ cần khi phải co-partitioning.

Lab: Kafka 4.3.2, client Java 4.1.1, topic A và B mỗi topic 3 partition. Chạy c1, sau 4 giây thêm c2, sau 6 giây thêm c3.

| Assignor | c1 + c2 | c1 + c2 + c3 | Lần thu hồi (c1 / c2) | Partition đổi chủ khi thêm c3 |
| --- | --- | --- | --- | --- |
| Range (eager) | c1: A0 A1 B0 B1, c2: A2 B2 (**4/2**) | 2/2/2 | 10 / 2 | 4 |
| RoundRobin (eager) | 3/3 | 2/2/2 | 9 / 3 | 4 |
| CooperativeSticky | 3/3 | 2/2/2 | **4 / 1** | **2** |
| KIP-848 (`uniform`) | c1: A0–A2, c2: B0–B2 | 2/2/2 | 4 / 1 | 2 |

- **Range** chia từng topic riêng, phần dư dồn vào consumer đứng đầu: 4/2 thay vì 3/3.
- **Cooperative-sticky**: khi c3 vào chỉ A1 và B2 đổi chủ, qua hai vòng cách nhau khoảng 3 giây.

:::tradeoff[Range hay cooperative-sticky]{level=senior}
| | Range | Cooperative-sticky |
| --- | --- | --- |
| Được | Đoán trước, co-partitioning (Kafka Streams, join tự viết) | Ít di chuyển, consumer khác không dừng, giữ cache theo partition |
| Mất | Lệch tải khi nhiều topic, eager dừng cả group | Hai vòng rebalance, không đảm bảo co-partitioning |

Mặc định client Java từ 3.0 là `[RangeAssignor, CooperativeStickyAssignor]`, tức **vẫn dùng range**. Muốn cooperative phải khai báo rõ (hai lượt rolling deploy, xem [bài cấu hình](/posts/cau-hinh-kafka-theo-muc-tieu)).
:::

::::deep[ConsumerRebalanceListener: commit ở đâu, và revoked khác lost thế nào]
```java
consumer.subscribe(List.of("orders"), new ConsumerRebalanceListener() {
  public void onPartitionsRevoked(Collection<TopicPartition> parts) {
    // còn là thành viên hợp lệ: commit phần đã xử lý xong của các partition sắp mất
    consumer.commitSync(currentOffsets(parts));
  }
  public void onPartitionsAssigned(Collection<TopicPartition> parts) {
    // nạp state cục bộ, hoặc seek tới offset lưu ngoài Kafka (ví dụ trong DB cùng transaction)
  }
  public void onPartitionsLost(Collection<TopicPartition> parts) {
    // đã bị đá: partition có thể đang ở người khác, KHÔNG commit, chỉ dọn tài nguyên
  }
});
```

- Với eager, `onPartitionsRevoked` nhận mọi partition; với cooperative, chỉ nhận partition thật sự phải chuyển (lab: c1 chỉ nhận `[A1]`).
- `onPartitionsLost` được gọi khi consumer phát hiện mình không còn trong group (hết session, quá `max.poll.interval.ms`). Commit ở đây sẽ thất bại, hoặc tệ hơn là đè offset của chủ mới nếu có lỗi logic.
- Các callback chạy trên thread gọi `poll()`, nên giữ chúng ngắn: rebalance của cả group chờ callback chậm nhất.
- Spring Kafka: container tự commit offset đang chờ khi bị thu hồi (với `AckMode` mặc định `BATCH`); muốn can thiệp thì cấu hình `ConsumerAwareRebalanceListener`.
::::

::::deep[Đọc kỹ bảng assignor]
- Generation cũ bị từ chối là cách Kafka chặn consumer đã bị đá commit đè lên người mới. Eager dừng cả group tới khi SyncGroup xong ("stop-the-world").
- Rebalance còn xảy ra khi topic mới khớp regex subscription xuất hiện; "ra" gồm cả đóng consumer.
- Range xếp consumer theo thứ tự member id; nhiều topic thì phần dư cộng dồn vào cùng một consumer.
- Ở eager, c1 thu hồi 6 rồi 4 partition (tổng 10), dù lần thêm c3 chỉ cần chuyển 2. Range còn xáo trộn: c2 mất A2, B2 nhưng lại nhận A1, B1.
- Cooperative-sticky: A1 là của c1, B2 là của c2; vòng 1 thu hồi, vòng 2 giao cho c3.
- Range: với hai topic cùng số partition, partition `i` của cả hai luôn về cùng consumer.
- Cooperative-sticky có logic phức tạp hơn range.
- Phần cooperative trong mặc định của client Java chỉ để chuẩn bị nâng cấp.
::::

## 4. Static membership: restart không gây rebalance

**Ý chính:** `group.instance.id` cố định thì instance quay lại trong `session.timeout.ms` nhận đúng phần cũ, không ai bị ảnh hưởng.

Lab (classic, cooperative-sticky, `session.timeout.ms=20000`, `pod-1` và `pod-2`):

| Bước | Kết quả |
| --- | --- |
| pod-2 tắt 5 giây rồi bật lại | pod-2 nhận lại đúng `[A1, B0, B2]`; pod-1 bị thu hồi **0** partition |
| pod-2 tắt 25 giây (quá session timeout) | Sau khoảng 22,8 giây pod-1 nhận thêm `[A1, B0, B2]` |

Member động gửi LeaveGroup khi đóng và gây rebalance ngay; member tĩnh **không** gửi, coordinator chờ hết session timeout.

:::tradeoff[Static membership: ít rebalance hay phát hiện chết chậm]{level=senior}
- **Lợi**: rolling deploy 20 pod không còn 40 lần rebalance; giữ state theo partition.
- **Giá**: pod chết thật thì partition **không ai đọc** tới hết `session.timeout.ms`.
- Session nhỉnh hơn p99 restart pod; trùng id thì instance cũ bị fence (`FencedInstanceIdException`).
:::

::::deep[Chi tiết static membership]
- 40 lần rebalance = mỗi pod một lần ra, một lần vào. Cache cục bộ gắn partition cũng được giữ.
- Đặt session 5 phút để chịu deploy chậm nghĩa là chịu lag 5 phút khi node chết.
- Spring Kafka với `concurrency > 1` tự thêm hậu tố `-1`, `-2`… vào `group.instance.id` cho từng consumer con.
::::

## 5. KIP-848: giao thức consumer mới

**Ý chính:** từ Kafka 4.0, `group.protocol=consumer` để broker tính phân chia và gửi qua heartbeat; không còn group leader, JoinGroup/SyncGroup hay rào chắn.

| | Classic | KIP-848 |
| --- | --- | --- |
| Ai chia | Group leader (client) | Coordinator, `group.remote.assignor` |
| Một consumer chậm | Chậm cả group | Chỉ chậm phần của nó |
| Session, heartbeat | Client đặt | Broker đặt |

Lab mục 3: KIP-848 thu hồi 4 / 1 như cooperative-sticky, không cần cấu hình assignor.

:::pitfall[Chuyển sang `group.protocol=consumer` mà giữ cấu hình cũ]{level=senior}
Đặt `partition.assignment.strategy`, `session.timeout.ms` hoặc `heartbeat.interval.ms` cùng `group.protocol=consumer` thì consumer **không khởi động được** (`ConfigException: session.timeout.ms cannot be set when group.protocol=CONSUMER`). Gỡ chúng khỏi client, chỉnh ở broker hoặc theo group bằng `kafka-configs --entity-type groups`.
:::

::::deep[Chuyển sang KIP-848 an toàn]
| | Classic | KIP-848 (`group.protocol=consumer`) |
| --- | --- | --- |
| Ai tính phân chia | Group leader (client) | Coordinator (broker), `group.remote.assignor` = `uniform` (mặc định) hoặc `range` |
| Cơ chế | JoinGroup + SyncGroup, mọi người chờ nhau | Heartbeat mang "phần đích"; mỗi consumer tự thả rồi nhận dần |
| Một consumer chậm | Làm chậm rebalance của cả group | Chỉ chậm phần của nó |
| Heartbeat, session | Client đặt `heartbeat.interval.ms`, `session.timeout.ms` | Broker đặt `group.consumer.heartbeat.interval.ms` (5 s), `group.consumer.session.timeout.ms` (45 s) |

- `max.poll.interval.ms` vẫn là cấu hình phía client.
- Mình kiểm với client 4.1.1.
- Bật cờ mới bằng một dòng trong file cấu hình chung là làm sập mọi service đang đặt các giá trị cũ.
- Chỉnh ở broker là giá trị chung cho cluster.
- Assignor tự viết phía client không chạy nữa.
::::

## 6. Liveness: còn sống và còn làm việc

**Ý chính:** heartbeat trả lời "process còn sống không", khoảng giữa hai lần `poll()` trả lời "nó còn tiến lên không"; hỏng một là bị đá.

| Kiểm tra | Ai làm | Tham số (mặc định) | Hỏng khi |
| --- | --- | --- | --- |
| Còn sống | Heartbeat thread | `heartbeat.interval.ms` 3 s, `session.timeout.ms` 45 s | Process chết, mạng đứt, GC dừng lâu |
| Còn làm việc | Client đo giữa hai `poll()` | `max.poll.interval.ms` 300 s, `max.poll.records` 500 | Batch quá lâu, thread treo |

Quy tắc: `session.timeout.ms ≥ 3 × heartbeat.interval.ms`; đặt cả hai quá nhỏ gây báo động giả.

Lab vòng lặp (`max.poll.interval.ms=4000`, `max.poll.records=5`, 1,2 s mỗi record, tức 6 s mỗi lần poll):

```text
[  287 ms] poll -> 5 records from offset 0; processing 1.2 s each
[ 6295 ms] commitSync FAILED: CommitFailedException ... consumer was kicked out of the group
[ 6296 ms] LOST [lv-slow-0]
[ 6303 ms] assigned [lv-slow-0]
[ 6309 ms] poll -> 5 records from offset 0; processing 1.2 s each
[12315 ms] commitSync FAILED: CommitFailedException ...
```

Ba vòng liền xử lý lại **đúng 5 record từ offset 0**; heartbeat vẫn đều nên consumer trông "khỏe".

:::pitfall[Batch xử lý lâu hơn `max.poll.interval.ms` tạo vòng lặp xử lý lại]{level=senior}
Quá hạn → rời group → commit bị từ chối (`CommitFailedException`) → `poll` kế nhận lại từ offset cũ → lại quá hạn.

Tính trước: `max.poll.records × thời gian xử lý p99 một record < max.poll.interval.ms`, dư gấp 2. Ví dụ p99 800 ms, interval 300 s: 300 / 0,8 / 2 ≈ 187 record. Tăng `session.timeout.ms` **không** giúp.
:::

::::deep[Cùng kịch bản với KIP-848, và static member khi quá hạn poll]
Chạy lại lab với `group.protocol=consumer` (hai lần, cùng kết quả): commit sau 6 giây **thành công**, rồi partition bị báo `LOST`, consumer tham gia lại và đọc tiếp **từ offset 5**, không xử lý lại. Mình đoán lý do là trong lab group chỉ có một thành viên: khi nó rời, group rỗng và broker chấp nhận commit. Với group có thành viên khác đã nhận partition, commit này nhiều khả năng bị từ chối. Mình **không** dựa vào hành vi này; công thức ở pitfall trên vẫn là cách đúng.

Static member (`group.instance.id`) quá `max.poll.interval.ms` thì **không** gửi LeaveGroup như member động. Coordinator chỉ phát hiện khi hết `session.timeout.ms`. Trong khoảng đó, partition không được ai xử lý tiến lên.

Đo nhanh trong production: metric `time-between-poll-avg` / `time-between-poll-max` và `last-poll-seconds-ago` của consumer (nhóm `consumer-metrics`). `time-between-poll-max` chạm gần `max.poll.interval.ms` là cảnh báo sớm trước khi vòng lặp bắt đầu.
::::

::::deep[Liveness và safety]
- Liveness: điều tốt rồi sẽ xảy ra (record rồi sẽ được xử lý). Safety: điều xấu không bao giờ xảy ra.
- Hay gặp định nghĩa safety là "ít nhất một consumer cho mỗi partition"; đúng phải là **nhiều nhất một** consumer trong group giữ một partition, cộng thứ tự trong partition được giữ.
- `session.timeout.ms ≥ 3 × heartbeat.interval.ms` để mất hai heartbeat liên tiếp chưa bị coi là chết; đặt quá nhỏ còn làm broker bận.
- Lab vòng lặp chạy giao thức classic. Tăng `session.timeout.ms` không giúp vì đây là kiểm tra tiến độ, không phải heartbeat.
- Lag không giảm và mọi side effect bị lặp lại.
- Không lỗi nào làm process dừng.
- Cách xử lý tác vụ dài (pause partition, xử lý bất đồng bộ, tách pipeline): [số partition, lag và tác vụ chạy lâu](/posts/kafka-so-partition-lag-va-tac-vu-dai).
::::

## 7. Poison pill ở mức client

**Ý chính:** record không bao giờ xử lý được; không có cách bỏ qua thì cả partition đứng ở offset đó.

Lỗi deserialize: `poll()` ném `RecordDeserializationException` (có `topicPartition()`, `offset()`) và lần sau ném lại đúng lỗi đó. Lỗi xử lý: deserialize được nhưng logic nghiệp vụ ném exception.

```java
try {
  for (var r : consumer.poll(Duration.ofMillis(500))) handle(r);
  consumer.commitSync();
} catch (RecordDeserializationException e) {
  deadLetter.send(e.topicPartition(), e.offset(), e);   // ghi lại để điều tra
  consumer.seek(e.topicPartition(), e.offset() + 1);    // bỏ qua record hỏng
}
```

Spring Kafka: `ErrorHandlingDeserializer` + `DefaultErrorHandler` + `DeadLetterPublishingRecoverer` (xem [bài tác vụ chạy lâu](/posts/kafka-so-partition-lag-va-tac-vu-dai)).

:::tradeoff[Bỏ qua poison pill hay dừng cả partition]{level=senior}
| | Bỏ qua, đưa vào DLT | Dừng partition |
| --- | --- | --- |
| Được | Partition chạy tiếp, lag không tăng | Giữ thứ tự tuyệt đối (sổ cái, trạng thái tài khoản) |
| Mất | **Phá thứ tự theo key**; record hỏng xử lý sau hoặc không bao giờ | Một record xấu đứng cả partition |

Lối giữa: retry vài lần cho lỗi tạm thời (DB timeout), DLT ngay cho lỗi vĩnh viễn (deserialize, validation); luồng cần thứ tự thì chặn key đó và đưa event sau của **cùng key** vào DLT theo.
:::

::::deep[Chi tiết poison pill]
- Lỗi deserialize lặp lại vì vị trí đọc không tiến.
- Lab: topic có 3 record, offset 1 là 5 byte rác thay vì số nguyên 4 byte. Consumer đọc được offset 0, rồi ba lần poll liền ném `RecordDeserializationException at lv-poison-0 offset 1`; sau `seek(partition, 2)` thì đọc tiếp offset 2.
- Lỗi xử lý thường do dữ liệu sai, vi phạm ràng buộc.
- Bỏ qua thì các event sau của cùng key được xử lý trước event hỏng.
- Dừng partition nghĩa là retry vô hạn và cảnh báo người trực.
::::

## Bài tập

### Bài 1: Rolling deploy làm lag tăng vọt

Service có 20 pod, mỗi pod một consumer, group đọc topic 60 partition, assignor mặc định, mỗi pod restart mất khoảng 40 giây. Mỗi lần deploy, lag tăng vọt trong 10 phút. Giải thích và đề xuất.

::::deep[Lời giải Bài 1]
**Vì sao:** assignor mặc định `[Range, CooperativeSticky]` nghĩa là range với eager rebalance. Mỗi pod tắt gây một rebalance (member động gửi LeaveGroup), bật lại gây thêm một: khoảng 40 lần stop-the-world, mỗi lần mọi consumer trả hết partition, có thể mất vài giây tới hàng chục giây nếu có consumer xử lý batch dài (rebalance phải chờ nó gọi `poll`).

**Đề xuất theo thứ tự:**
1. Nếu broker và client đều 4.x: `group.protocol=consumer`. Không rào chắn, mỗi pod chỉ ảnh hưởng phần của nó.
2. Nếu còn classic: chuyển sang `CooperativeStickyAssignor` (hai lượt rolling deploy).
3. Static membership: `group.instance.id=${POD_NAME}` (StatefulSet để tên ổn định), `session.timeout.ms` khoảng 60 s (lớn hơn 40 s restart). Pod restart trong 60 s thì không rebalance.
4. Giảm thời gian rebalance còn lại: `max.poll.records` nhỏ để consumer gọi `poll` thường xuyên, tắt gọn (`consumer.wakeup()` + `close()`) để commit trước khi rời.

Đo trước và sau bằng số lần rebalance (`rebalance-total` trong `consumer-coordinator-metrics`) và lag p99 trong lúc deploy.
::::

### Bài 2: Chọn `max.poll.records`

Consumer gọi API bên ngoài cho mỗi record: p50 120 ms, p99 1,5 s, timeout của API 5 s. `max.poll.interval.ms` mặc định. Chọn `max.poll.records` và giải thích vì sao không dùng p50.

::::deep[Lời giải Bài 2]
Trường hợp xấu là cả batch gặp record chậm, nên tính theo **timeout** của API (5 s, thời gian tối đa thật sự của một record), không theo p50:

- Theo timeout: 300 s / 5 s = 60 record; biên an toàn 2 lần → **30**.
- Theo p99: 300 / 1,5 / 2 = 100. Nhưng khi API bên ngoài gặp sự cố, mọi record đều chạm timeout 5 s, và 100 × 5 s = 500 s > 300 s: vòng lặp xử lý lại bắt đầu đúng lúc hệ thống đang yếu nhất.
- p50 cho 1.250 record, sai hoàn toàn.

Chọn 30. Nếu throughput không đủ, đừng tăng records: xử lý song song trong một batch (giữ thứ tự theo key), hoặc tách việc gọi API ra hàng đợi riêng.
::::

## Ghi nhớ

- [ ] Coordinator chọn theo `hash(group.id) % 50`; classic để group leader (client) tính phân chia.
- [ ] Eager rebalance tốn: 10 lần thu hồi so với 4 của cooperative.
- [ ] Range chia theo từng topic; chỉ cần khi co-partitioning.
- [ ] Static membership: ít rebalance, đổi lại phát hiện chết chậm; session > p99 restart.
- [ ] KIP-848: gỡ `session.timeout.ms`, `heartbeat.interval.ms` khỏi client.
- [ ] `max.poll.records × p99 < max.poll.interval.ms`, dư gấp 2.
- [ ] Poison pill: ghi lại, `seek` qua, hoặc dừng nếu cần thứ tự.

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
