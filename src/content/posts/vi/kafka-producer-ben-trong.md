---
title: "Kafka producer bên trong: send(), batching, partitioner và transaction"
description: "Đường đi của record từ send() tới broker (RecordAccumulator, sender thread, buffer.memory, max.block.ms), số đo linger.ms và nén trên Kafka 4.3, uniform sticky partitioner, retry đúng cách, và transaction bên trong: coordinator, control marker, LSO, fencing."
date: 2026-11-18
area: messaging
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [kafka-producer, batching, sticky-partitioner, kafka-transactions, zombie-fencing, spring-kafka]
---

> Cụm bài **Kafka bên trong**: **1. Producer bên trong** · [2. Consumer group, rebalance và liveness](/posts/kafka-consumer-group-rebalance-va-liveness)

:::summary
```mermaid
flowchart TB
  A["send(record)"] --> B["Serializer"]
  B --> C["Partitioner"]
  C --> D["RecordAccumulator<br/>batch theo partition"]
  D --> E["Sender thread"]
  E --> F["Broker leader"]
  F -- "ack" --> E
```

- `send()` chỉ bỏ record vào **RecordAccumulator**; **sender thread** riêng gửi theo batch.
- `send()` **chặn được** tới `max.block.ms` (60 s) khi thiếu metadata hoặc `buffer.memory` (32 MB) đầy.
- Ở 5.000 msg/s: `linger.ms=0` tốn 14.333 request, `linger.ms=5` còn 554, đổi lại chờ thêm ~3 ms.
- Retry: giữ `retries` mặc định, giới hạn bằng `delivery.timeout.ms`, không đặt `retries=30`.
- Transaction mở lâu chặn mọi consumer `read_committed` ở **LSO** tới khi xong hoặc hết timeout.

**Đọc tiếp nếu:** API của bạn treo khi Kafka bảo trì, hoặc consumer `read_committed` đứng yên mà không có lỗi.
:::

::::sheet
### Đường đi của send()
`send()` không gửi gì cả: nó serialize, chọn partition rồi bỏ record vào **RecordAccumulator** (bộ đệm theo partition). Một **sender thread** riêng gom batch và gửi.

```mermaid
flowchart TD
  A["send(record)"] --> B["Serializer key, value"]
  B --> C["Partitioner"]
  C --> D["RecordAccumulator: batch theo partition"]
  D --> E["Sender thread: gom theo broker"]
  E --> F["Broker leader"]
```

### send() có thể chặn
"Bất đồng bộ" chỉ đúng khi mọi thứ ổn. `send()` chặn tới **`max.block.ms`** (60 s) rồi ném `TimeoutException`.

- Chưa có metadata: broker không tới được
- `buffer.memory` (32 MB) đầy vì broker chậm
- Luồng có SLA: giảm `max.block.ms` còn 1–2 s
- Callback chạy trên sender thread: chỉ log, metric

### linger.ms: số đo thật
Chờ thêm vài ms để batch đầy hơn giảm số request hàng chục lần. Đo ở 5.000 msg/s, record 179 byte, `acks=all`:

| `linger.ms` | Số request | Tới ack |
| --- | --- | --- |
| 0 | 14.333 | 0,3 ms |
| 5 (mặc định từ 4.0) | 554 | 3,0 ms |
| 20 | 147 | 10,8 ms |

### Partitioner chọn partition
Không key thì **uniform sticky** (Kafka 3.3): dính một partition tới khi đủ khoảng `batch.size` byte rồi mới chuyển, và né broker chậm.

```mermaid
flowchart TD
  A{"Record chỉ định partition?"} -- có --> P["Dùng partition đó"]
  A -- không --> B{"Có key?"}
  B -- có --> K["murmur2(key) % số partition"]
  B -- không --> S["Uniform sticky"]
```

### Retry đúng cách
Để `retries` mặc định (vô hạn), giới hạn bằng **thời gian**: `delivery.timeout.ms` (120 s) tính từ `send()`, gồm chờ trong accumulator và mọi lần retry.

| Loại lỗi | Ví dụ | Producer làm gì |
| --- | --- | --- |
| Retriable | `NOT_LEADER_OR_FOLLOWER`, timeout | Tự retry có backoff |
| Không retriable | `RecordTooLargeException` | Báo callback ngay |

### Transaction bên trong
`transactional.id` + **epoch** để fence instance cũ; coordinator ghi **control marker** vào từng partition. Consumer `read_committed` chỉ đọc tới **LSO**.

```mermaid
sequenceDiagram
  participant P as Producer
  participant TC as Coordinator
  participant B as Partition leaders
  P->>TC: InitProducerId, epoch mới
  P->>B: Produce batch (PID, epoch)
  P->>TC: EndTxn(COMMIT)
  TC->>B: WriteTxnMarkers(COMMIT)
```

### Ghi nhớ
- `send()` chỉ đưa vào RAM, sender thread gửi theo batch.
- Nén tính trên cả batch: zstd, gzip còn khoảng 1/10.
- Đừng đặt `partitioner.class` cũ, dùng partitioner tích hợp.
- Offset có "lỗ" vì control marker chiếm offset.
### Điểm phỏng vấn
- `send()` có đồng bộ không? → Không, nhưng chặn được tới `max.block.ms`.
- Đặt `retries` bao nhiêu? → Mặc định; giới hạn bằng `delivery.timeout.ms`.
- Zombie producer bị chặn thế nào? → Cùng `transactional.id`, epoch mới, instance cũ bị fence.
### Lỗi thường gặp
- Ghi DB hay gọi HTTP trong callback, làm mọi batch khác chờ.
- Transaction mở lâu làm mọi consumer `read_committed` của partition đứng yên.
- Đặt codec ở topic khác producer: broker nén lại, mất zero-copy.
::::

## 1. Vấn đề

Service đặt hàng gọi `kafkaTemplate.send()` trong controller. Kafka bảo trì **2 phút**, và toàn bộ API đặt hàng trả timeout, kể cả endpoint không dùng Kafka: 200 thread Tomcat bị giữ ở `send()`, mỗi thread tới 60 giây.

## 2. Ý chính

Trên thread của bạn, `send()` làm bốn việc: chờ **metadata** của topic, serialize, chọn partition, thêm vào batch trong accumulator. Sender thread gom batch theo broker và gửi khi batch đầy (`batch.size`, 16 KB) hoặc đủ `linger.ms`. Thiếu metadata hoặc buffer đầy thì `send()` chặn tới `max.block.ms`.

| `linger.ms` (5.000 msg/s, 179 B) | Số request | Record mỗi request | Thêm trễ |
| --- | --- | --- | --- |
| 0 | 14.333 | 1,0 | 0,3 ms |
| 5 (mặc định từ Kafka 4.0) | 554 | 27,3 | ~3 ms |
| 20 | 147 | 104,9 | ~11 ms |

Nén tính trên cả batch: zstd, gzip nén JSON còn khoảng 1/10, lz4 và snappy khoảng 1/5. Không key thì producer dính một partition khoảng `batch.size` byte rồi chuyển (**uniform sticky**, Kafka 3.3), nghiêng về broker ít việc.

### 2.1 Chọn cấu hình nào?

| Lựa chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `max.block.ms` 1–2 s | `send()` trên đường có SLA (request HTTP) | job nền chịu được chờ |
| `linger.ms` 5–20 + `lz4` | throughput cao, chịu vài ms trễ | cần latency từng record thấp nhất |
| `zstd` | topic lớn: log, CDC, analytics | latency là ưu tiên |
| `delivery.timeout.ms` lớn | chịu mất leader lâu | muốn báo lỗi sớm cho caller |
| Outbox thay vì `send()` trong request | không được mất event khi Kafka sập | event mất cũng không sao |

Callback của producer chạy trên **sender thread**: ghi DB hay gọi HTTP trong đó làm mọi batch khác chờ. Đừng đặt `partitioner.class` (lớp cũ bị deprecate tắt phần né broker chậm).

## 3. Trong Java

Producer cho đường có SLA: không treo thread HTTP.

```java
Properties p = new Properties();
p.put(ProducerConfig.BOOTSTRAP_SERVERS_CONFIG, "kafka:9092");
p.put(ProducerConfig.ACKS_CONFIG, "all");
p.put(ProducerConfig.ENABLE_IDEMPOTENCE_CONFIG, true);
p.put(ProducerConfig.MAX_BLOCK_MS_CONFIG, 1_500);           // không treo thread 60 s
p.put(ProducerConfig.DELIVERY_TIMEOUT_MS_CONFIG, 30_000);   // thay cho retries=30
p.put(ProducerConfig.LINGER_MS_CONFIG, 10);
p.put(ProducerConfig.COMPRESSION_TYPE_CONFIG, "lz4");

producer.send(record, (meta, ex) -> {
    if (ex != null) metrics.increment("kafka.send.failed");   // chỉ việc nhẹ trên sender thread
});
// Kafka bảo trì: send() ném TimeoutException sau 1,5 s, controller trả 503 thay vì treo
```

`TimeoutException: Expiring N record(s)` nghĩa là record nằm quá `delivery.timeout.ms`: tăng `retries` vô ích. Ngôn ngữ khác: librdkafka (Go, Python, Node.js) có `linger.ms`, `queue.buffering.max.messages` tương tự.

::::deep[Transaction từ bên trong]
- **Coordinator** là broker làm leader của partition `hash(transactional.id) % 50` của `__transaction_state`. `initTransactions()` cấp PID và **epoch** mới; instance cũ cùng `transactional.id` gửi tiếp thì nhận `InvalidProducerEpochException`: đã bị **fence**.
- `EndTxn(COMMIT)` ghi **control marker** vào mỗi partition tham gia; marker chiếm một offset nên offset có "lỗ".
- **LSO** (last stable offset) là offset đầu tiên của transaction đang mở. Consumer `read_committed` dừng ở đây, **kể cả với record của producer khác** đã commit sau. Lag tăng mà không lỗi gì.
- Giữ transaction dưới 1 s; `transaction.timeout.ms` mặc định 60 s; theo dõi `LastStableOffsetLag`; gỡ transaction treo bằng `kafka-transactions.sh find-hanging` và `abort`.
- `transactional.id` cố định theo vai trò (pod StatefulSet) để fence được zombie và hoàn tất transaction dở; ngẫu nhiên thì mất fencing.
- Kafka 4.0 (KIP-890) tăng epoch sau mỗi transaction, nên batch retry chậm của transaction cũ không lạc vào transaction kế.
::::

## 4. Làm việc với AI

**Giao cho AI:** cấu hình producer theo mục tiêu, `kafka-producer-perf-test.sh` với payload thật, test giả lập broker chết.

**Tự kiểm trong code AI viết:**

- [ ] `max.block.ms` ngắn trên đường có SLA; không để mặc định 60 s trong controller.
- [ ] Không có `retries=30`; giới hạn bằng `delivery.timeout.ms`.
- [ ] Callback không ghi DB hay gọi HTTP.
- [ ] Không đặt `partitioner.class` cũ.
- [ ] Transaction ngắn, `transactional.id` ổn định theo instance.

## 5. Bài tập

### Bài 1: Duyệt cấu hình "chịu lỗi tốt"

AI cấu hình producer, mô tả "retry 30 lần nên không mất message": `retries=30`, `max.block.ms` mặc định, `send()` gọi trong controller, callback ghi trạng thái gửi vào DB. Tìm vấn đề, sửa.

::::deep[Lời giải Bài 1]
1. `retries=30` không phải giới hạn thật: retry bị chặn bởi `delivery.timeout.ms` (mặc định 120 s). Đặt `retries` thấp còn có thể làm hết lần thử trước khi leader mới lên.
2. `max.block.ms` mặc định 60 s: broker trục trặc thì thread HTTP bị giữ, hết pool là cả API treo.
3. Callback ghi DB chạy trên sender thread: DB chậm làm mọi batch chờ.

Sửa: bỏ `retries`, đặt `delivery.timeout.ms` theo SLA; `max.block.ms` 1–2 s và trả 503; callback chỉ tăng metric, việc ghi DB đẩy sang executor riêng. Event không được mất thì dùng outbox thay vì `send()` trong request.
::::

### Bài 2: Đọc sự cố consumer đứng yên

Consumer `read_committed` của topic `payments` không tiến từ 10:05, lag tăng đều, không exception. Consumer `read_uncommitted` cùng topic vẫn chạy. Lúc 10:05 một pod relay bị treo vì GC dài, đang giữ transaction mở. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- **Chẩn đoán:** transaction mở kẹt **LSO**. `read_committed` không đọc qua LSO, kể cả record của producer khác đã commit sau đó.
- **15 phút:** `kafka-transactions.sh find-hanging` tìm transaction treo, `abort` nó; hoặc khởi động instance mới cùng `transactional.id` để fence và abort transaction dở.
- **Sửa gốc:** `transaction.timeout.ms` ngắn (vài chục giây), transaction dưới 1 s, không gọi DB hay HTTP chậm trong transaction; alert theo `LastStableOffsetLag`.
::::

## Tóm tắt

- `send()` vào accumulator; sender thread gửi theo batch.
- `send()` chặn tới `max.block.ms`; đặt ngắn trên đường có SLA.
- `linger.ms` vài ms giảm số request hàng chục lần.
- Retry giới hạn bằng `delivery.timeout.ms`, không bằng `retries`.
- Transaction mở lâu kẹt LSO, chặn mọi consumer `read_committed`.

Đọc thêm: [Phần 2: Consumer group, rebalance và liveness](/posts/kafka-consumer-group-rebalance-va-liveness).
