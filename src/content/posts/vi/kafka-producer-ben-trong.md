---
title: "Kafka producer bên trong: send(), batching, partitioner và transaction"
description: "Đường đi của record từ send() tới broker (RecordAccumulator, sender thread, buffer.memory, max.block.ms), số đo linger.ms và nén trên Kafka 4.3, uniform sticky partitioner, retry đúng cách, và transaction bên trong: coordinator, control marker, LSO, fencing."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [kafka-producer, batching, sticky-partitioner, kafka-transactions, zombie-fencing, spring-kafka]
---

> Cụm bài **Kafka bên trong**: **1. Producer bên trong** · [2. Consumer group, rebalance và liveness](/posts/kafka-consumer-group-rebalance-va-liveness)

Bài [vì sao Kafka nhanh và bền](/posts/kafka-vi-sao-nhanh-va-ben) đã nói `acks`, ISR, batching và idempotent producer ở mức ý tưởng. Bài này mở nắp producer Java để giải thích vì sao `send()` treo được 60 giây và vì sao một transaction mở làm consumer `read_committed` đứng yên.

:::summary
- `send()` chỉ bỏ record vào **RecordAccumulator**; **sender thread** riêng gửi theo batch.
- `send()` **chặn được** tới `max.block.ms` (60 s) khi thiếu metadata hoặc `buffer.memory` (32 MB) đầy.
- Ở 5.000 msg/s: `linger.ms=0` tốn 14.333 request, `linger.ms=5` còn 554 (+~3 ms), `linger.ms=20` còn 147 (+~11 ms).
- Không key: dính một partition khoảng `batch.size` byte rồi chuyển (uniform sticky, Kafka 3.3).
- Retry: giữ `retries` mặc định, giới hạn bằng `delivery.timeout.ms`, không đặt `retries=30`.
- Transaction: epoch để **fencing**, **control marker** từng partition; `read_committed` chỉ đọc tới **LSO**.
- Bẫy số 1: transaction mở lâu chặn mọi consumer `read_committed` tới khi xong hoặc hết `transaction.timeout.ms`.

**Hình dung:** producer là bưu cục: thư vào ngăn theo tuyến (accumulator), xe thư (sender thread) chạy khi ngăn đầy hoặc tới giờ (`linger.ms`).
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

## 1. Đường đi của `send()`

**Ý chính:** `send()` đưa record vào hàng đợi trong RAM và trả về `Future`; sender thread gửi sau, theo batch của từng partition.

```mermaid
flowchart LR
  A["send(record)"] --> B["Serializer key/value"]
  B --> C["Partitioner"]
  C --> D["RecordAccumulator<br/>batch theo partition"]
  D --> E["Sender thread<br/>gom batch theo broker"]
  E --> F["Broker leader"]
  F -- "ack" --> E
  E -- "callback / Future" --> A
```

Trên thread của bạn: chờ metadata → serialize → partitioner → thêm vào batch; sender thread gom batch **theo broker**.

:::pitfall[`send()` có thể chặn thread gọi nó tới 60 giây]{level=senior}
Chặn khi chưa có metadata hoặc `buffer.memory` (mặc định 32 MB) đầy, tối đa `max.block.ms` (mặc định 60.000 ms) rồi ném `TimeoutException`. Gọi trong thread HTTP thì broker trục trặc làm cạn thread pool của web server.

Chữa: `max.block.ms` 1–2 s cho luồng có SLA, theo dõi `buffer-available-bytes`, có outbox hoặc trả 503.
:::

:::pitfall[Làm việc nặng trong callback của producer]{level=mid}
Callback (và `whenComplete` của Spring `KafkaTemplate`) chạy trên **sender thread**: ghi DB hay gọi HTTP trong đó làm mọi batch khác chờ. Chỉ log, tăng metric, hoặc đẩy sang executor khác.
:::

::::deep[Từng bước của send() trên thread gọi]
| Bước trên thread của bạn | Việc |
| --- | --- |
| 1 | Chờ **metadata** của topic (partition nào, leader ở đâu) nếu chưa có |
| 2 | Serialize key và value (bài 2 của cụm) |
| 3 | Partitioner chọn partition (mục 3) |
| 4 | Thêm vào batch đang mở trong **RecordAccumulator**; đầy `batch.size` hoặc đủ `linger.ms` thì sẵn sàng gửi |

Một request mang batch của nhiều partition cùng leader; mỗi connection tối đa `max.in.flight.requests.per.connection` (mặc định 5) request chưa ack. Callback là `whenComplete` trên `CompletableFuture` của `KafkaTemplate`. `send()` chặn vì metadata khi broker không với tới được hoặc topic chưa tồn tại; `buffer.memory` đầy khi broker chậm hơn tốc độ ghi.
::::

::::deep[Các tham số quanh accumulator và timeout của một lần gửi]
| Tham số | Mặc định | Ý nghĩa |
| --- | --- | --- |
| `buffer.memory` | 32 MB | Tổng RAM cho các batch chưa gửi, chung cho mọi partition |
| `max.block.ms` | 60.000 | Thời gian tối đa `send()` (và `partitionsFor`, `initTransactions`…) được chặn |
| `batch.size` | 16.384 byte | Kích thước tối đa của một batch cho một partition |
| `linger.ms` | 5 (từ Kafka 4.0, trước đó 0) | Chờ thêm để batch đầy hơn |
| `max.request.size` | 1 MB | Request (và record) lớn nhất; record lớn hơn bị từ chối ngay ở client |
| `request.timeout.ms` | 30.000 | Chờ phản hồi một request |
| `delivery.timeout.ms` | 120.000 | Tổng thời gian từ `send()` tới khi báo thành công hay thất bại, gồm cả chờ trong accumulator và mọi lần retry |

Một record lớn hơn `batch.size` vẫn gửi được (nằm một mình trong batch riêng) miễn là nhỏ hơn `max.request.size` và `message.max.bytes` của broker.

Metric nên theo dõi (`producer-metrics`): `record-queue-time-avg` (record nằm chờ trong accumulator bao lâu), `batch-size-avg`, `records-per-request-avg`, `compression-rate-avg`, `buffer-available-bytes`, `record-error-rate`, `request-latency-avg`.
::::

## 2. Batching và nén: số đo thật

**Ý chính:** `linger.ms` chỉ có tác dụng khi tải **thấp** hơn sức gửi; nén tính trên cả batch, batch càng đầy nén càng tốt.

Kafka 4.3.2, JSON 179 byte, đều 5.000 record/giây trong 3 giây, 3 partition, `acks=all`:

| `linger.ms` | Số request | Record mỗi request | Batch trung bình | Thời gian tới ack (trung bình) |
| --- | --- | --- | --- | --- |
| 0 | 14.333 | 1,0 | 263 B | 0,3 ms |
| 5 | 554 | 27,3 | 1.828 B | 3,0 ms |
| 20 | 147 | 104,9 | 6.856 B | 10,8 ms |
| 20 + `lz4` | 147 | 104,9 | 1.698 B | 10,7 ms |

`linger.ms=0` gần như **mỗi record một request**; thêm 5 ms giảm 26 lần số request, đổi lại chờ thêm ~3 ms. Vì vậy Kafka 4.0 đổi mặc định từ 0 sang 5 (KIP-1030).

Ghi dồn hết tốc độ thì batch tự đầy, codec quyết định: zstd, gzip nén JSON còn ~1/10, lz4, snappy ~1/5.

:::tradeoff[Chọn codec nén cho producer]{level=senior}
| Codec | Khi nào |
| --- | --- |
| **lz4** | Cần latency: nhanh nhất, tỉ lệ vừa |
| **zstd** | Topic lớn (log, CDC, analytics): tỉ lệ gần gzip, nhanh hơn nhiều |
| **snappy**, **gzip** | Hệ thống cũ; gzip tốn CPU nhất |

Để `compression.type=producer` ở topic (mặc định), kẻo broker nén lại và mất zero-copy.
:::

::::deep[Bảng ghi dồn 200.000 record và codec]
Ghi dồn hết tốc độ (200.000 record) thì batch tự đầy trước khi hết `linger.ms`; lúc đó codec quyết định:

| Codec | Tỉ lệ nén (`compression-rate-avg`) | Record mỗi request |
| --- | --- | --- |
| none | 1,00 | 240 |
| lz4 | 0,21 | 264 |
| snappy | 0,19 | 725 |
| zstd | 0,09 | 840 |
| gzip | 0,10 | 1.342 |

`batch.size` tính trên dữ liệu **đã nén** (ước lượng), nên codec nén mạnh nhét được nhiều record hơn vào một batch 16 KB. Với JSON lặp cấu trúc, zstd và gzip nén còn khoảng 1/10; lz4 và snappy khoảng 1/5. snappy tương tự lz4; gzip có tỉ lệ tốt nhưng ít lý do chọn khi đã có zstd. Codec ở topic khác producer thì broker giải nén rồi nén lại, mất CPU. Môi trường đo: một broker KRaft, client Java 4.1.1, JDK 21; mỗi record là một JSON đơn hàng.
::::

::::deep[Vì sao bảng "ghi dồn" không dùng để so latency, và cách tự đo]
Số "thời gian tới ack" khi ghi dồn phụ thuộc vào hàng đợi trong accumulator chứ không phải codec: 200.000 record được `send()` gần như cùng lúc, record cuối phải chờ cả trăm batch trước nó. Mình chỉ dùng bảng đó để so tỉ lệ nén và số record mỗi request. Muốn so latency phải gửi theo nhịp cố định (như bảng 5.000 msg/s) và đo phân vị (p99), không đo trung bình.

Công cụ có sẵn: `kafka-producer-perf-test.sh --topic t --num-records 1000000 --record-size 200 --throughput 5000 --producer-props linger.ms=5 compression.type=lz4` in ra throughput và latency p50/p95/p99. Dùng payload thật của bạn (`--payload-file`), vì dữ liệu ngẫu nhiên gần như không nén được và làm mọi codec trông giống nhau.

Mọi số trong bài đo trên một broker chạy trên laptop, mạng loopback. Trên cluster thật với RTT 1–2 ms giữa máy, lợi ích của batching còn lớn hơn vì mỗi request tiết kiệm được là một lượt đi-về mạng.
::::

## 3. Partitioner: chọn partition thế nào

**Ý chính:** partition chỉ định → băm key (murmur2) → không key thì dính một partition tới khi đủ một batch; từ Kafka 3.3 còn né broker chậm.

Phần có key xem [bài vì sao Kafka nhanh](/posts/kafka-vi-sao-nhanh-va-ben). Không key: round-robin (trước 2.4) → sticky (2.4) → uniform sticky (3.3).

Đo 30.000 record không key vào 3 partition: `[11.666, 8.969, 9.365]`, trung bình 316 record liên tiếp mỗi lần đổi. Đều **dần theo thời gian**, không phải từng record.

:::pitfall[Lớp `DefaultPartitioner` và `UniformStickyPartitioner` đã bị deprecate]{level=mid}
Từ Kafka 3.3, đặt `partitioner.class=...DefaultPartitioner` hay `UniformStickyPartitioner` là tắt phần né broker chậm. **Không đặt** `partitioner.class`; rải record có key như không key thì dùng `partitioner.ignore.keys=true`.
:::

::::deep[Ba thế hệ partitioner khi không có key]
| Thời kỳ | Cách chọn khi không có key | Hệ quả |
| --- | --- | --- |
| Trước 2.4 | Round-robin từng record | Mỗi partition một batch nhỏ, nhiều request, latency cao |
| 2.4 (KIP-480) | Sticky: dính một partition tới khi batch đầy, rồi chọn ngẫu nhiên partition khác | Batch to, ít request |
| 3.3 (KIP-794) | Uniform sticky: chuyển sau khi gửi khoảng `batch.size` byte vào partition; nghiêng về broker có hàng đợi ngắn | Phân bố đều hơn, né broker chậm |

Phần có key dùng murmur2; đổi số partition làm đổi chỗ key. Bài đo thấy 94 lần đổi partition. Chỉ tự viết partitioner khi có quy tắc nghiệp vụ thật (ví dụ tách tenant lớn ra partition riêng).
::::

::::deep[Adaptive partitioning và partitioner tự viết cho hot key]
Uniform sticky đo độ dài hàng đợi của từng broker và chọn partition mới **nghiêng về broker ít việc** (`partitioner.adaptive.partitioning.enable=true`, mặc định). Thêm `partitioner.availability.timeout.ms > 0` thì partition có broker không nhận batch quá thời gian đó sẽ bị bỏ qua tạm thời. Điều này chỉ áp dụng cho record **không key**; record có key luôn phải về đúng partition của nó.

Hot key (một key chiếm phần lớn traffic, ví dụ một merchant lớn) làm một partition quá tải. Hai cách thường dùng:

- Thêm hậu tố vào key: `merchantId + "#" + (orderId % 4)`, rải một key thành 4 partition. Đổi lại mất thứ tự giữa các đơn của merchant đó; chỉ làm được khi nghiệp vụ chấp nhận.
- Partitioner riêng: dành sẵn vài partition cho tenant lớn, còn lại băm như thường.

```java
public class TenantPartitioner implements Partitioner {
  private static final Set<String> BIG = Set.of("merchant-42");
  public int partition(String topic, Object key, byte[] keyBytes, Object value, byte[] valueBytes, Cluster cluster) {
    int n = cluster.partitionCountForTopic(topic);
    String k = (String) key;
    if (BIG.contains(k)) return n - 1;                       // partition riêng cho tenant lớn
    return Utils.toPositive(Utils.murmur2(keyBytes)) % (n - 1); // phần còn lại
  }
  public void close() {}
  public void configure(Map<String, ?> configs) {}
}
```
Code này mình chưa chạy; nó minh hoạ hình dạng interface `Partitioner` của kafka-clients.
::::

## 4. Retry: lỗi nào thử lại, thử bao lâu

**Ý chính:** lỗi tạm thời tự retry trong giới hạn `delivery.timeout.ms`; lỗi còn lại về callback ngay.

| Loại | Ví dụ | Producer làm gì |
| --- | --- | --- |
| Retriable | `NOT_LEADER_OR_FOLLOWER`, `LEADER_NOT_AVAILABLE`, `NOT_ENOUGH_REPLICAS`, timeout mạng | Tự retry sau `retry.backoff.ms` (100 ms, tăng dần tới `retry.backoff.max.ms` 1 s) |
| Không retriable | `RecordTooLargeException`, `InvalidTopicException`, `TopicAuthorizationException`, `SerializationException` | Báo lỗi ngay, ứng dụng phải xử lý |

Đừng đặt `retries=30`: mặc định đã là `Integer.MAX_VALUE` từ Kafka 2.1. Hỏi "chịu mất leader bao lâu?" rồi đặt `delivery.timeout.ms`.

:::pitfall[Lỗi "hết hạn" đến từ `delivery.timeout.ms`, không phải từ `retries`]{level=senior}
`TimeoutException: Expiring N record(s) ... has passed since batch creation` nghĩa là record nằm quá `delivery.timeout.ms`, kể cả chưa retry lần nào; tăng `retries` vô ích. Chịu sự cố lâu hơn thì tăng nó (kèm `buffer.memory`), muốn báo lỗi sớm thì giảm.
:::

## 5. Transaction từ bên trong

**Ý chính:** ghi nhiều partition (và commit offset) **cùng thành công hoặc cùng huỷ**; **khi nào** dùng xem [dual write, exactly-once và thứ tự](/posts/kafka-dual-write-exactly-once-va-thu-tu).

```mermaid
sequenceDiagram
  participant P as Producer
  participant TC as Transaction coordinator
  participant B as Partition leaders
  P->>TC: InitProducerId(transactional.id)
  TC-->>P: PID + epoch mới (instance cũ bị fence)
  P->>TC: AddPartitionsToTxn(orders-0, payments-1)
  P->>B: Produce batch (PID, epoch, sequence)
  P->>TC: EndTxn(COMMIT)
  TC->>TC: ghi PREPARE_COMMIT vào __transaction_state
  TC->>B: WriteTxnMarkers(COMMIT)
  TC->>TC: ghi COMPLETE_COMMIT
```

| Thành phần | Vai trò |
| --- | --- |
| **Coordinator** | Broker giữ partition `hash(transactional.id) % 50` của `__transaction_state`; sống sót khi broker chết |
| **Control marker** | Record COMMIT hoặc ABORT ghi vào mỗi partition tham gia; chiếm một offset, ứng dụng không thấy |
| **LSO** (last stable offset) | Offset đầu tiên của transaction đang mở; `read_committed` dừng ở đây, `read_uncommitted` (mặc định) đọc tới high watermark |

Lab trên `pl-tx` partition 0: commit A1, A2; abort B1, B2; commit C1; mở D1 và để đó.

| Consumer | Đọc được | Vị trí dừng |
| --- | --- | --- |
| `read_uncommitted` | 0:A1, 1:A2, 3:B1, 4:B2, 6:C1, 8:D1 | 9 |
| `read_committed` | 0:A1, 1:A2, 6:C1 | **8** (LSO, kẹt trước D1) |
| `read_committed` sau khi instance mới `initTransactions()` | 0:A1, 1:A2, 6:C1 | 10 (D1 đã bị abort) |

Offset 2, 5, 7, 9 là control marker nên offset có "lỗ". Instance mới gọi `initTransactions()` abort D1; instance cũ gửi tiếp nhận `InvalidProducerEpochException`: đã bị **fence**.

:::pitfall[Transaction mở lâu làm consumer `read_committed` đứng yên]{level=senior}
LSO kẹt ở transaction mở, nên consumer `read_committed` dừng **kể cả với record của producer khác** đã commit sau; lag tăng mà không lỗi gì.

Chữa: `transaction.timeout.ms` (mặc định 60 s), giữ transaction dưới 1 s, theo dõi `LastStableOffsetLag`, gỡ bằng `kafka-transactions.sh find-hanging` / `abort`.
:::

:::tradeoff[Đặt `transactional.id` cố định hay sinh ngẫu nhiên]{level=senior}
- **Cố định theo vai trò** (`payment-relay-0`, pod StatefulSet): fence được zombie, hoàn tất transaction dở của nó.
- **Ngẫu nhiên**: không xung đột tên khi scale, nhưng mất fencing; transaction dở chờ hết timeout.
:::

:::til[Kafka 4.0 tăng epoch sau mỗi transaction (KIP-890)]{level=senior}
Batch "lạc" (retry chậm) của transaction cũ từng rơi vào transaction kế tiếp. Từ Kafka 4.0, epoch tăng sau **mỗi** transaction nên batch lạc bị từ chối với `InvalidProducerEpochException`.
:::

::::deep[Chi tiết transaction: coordinator, fencing, KIP-447]
- Coordinator lưu trạng thái transaction như một máy trạng thái trong `__transaction_state`.
- `read_uncommitted` thấy cả record bị abort.
- Lab chạy trên Kafka 4.3.2. Instance mới cùng `transactional.id` gọi `initTransactions()` mất 216 ms và abort transaction dở của instance cũ.
- Transaction treo hay do producer treo giữa chừng (GC dài, chờ DB) hoặc chết mà không ai dùng lại `transactional.id`. Nên giữ transaction vài trăm ms tới 1 s.
- Hoàn tất transaction dở của instance cũ là mục đích chính của `transactional.id` cố định; ngẫu nhiên mỗi lần khởi động thì transaction dở của instance chết phải chờ hết timeout.
- Từ Kafka 2.5 (KIP-447), fencing ở luồng consume-transform-produce dựa vào **consumer group metadata** gửi kèm `sendOffsetsToTransaction`, nên không còn cần một `transactional.id` cho mỗi partition đầu vào. Spring Kafka dùng `transactionIdPrefix` cộng hậu tố cho mỗi producer.
- KIP-890 (Kafka 4.0): trước đây batch lạc gây transaction treo hoặc dữ liệu lẫn; giờ broker còn tự kiểm tra partition đã thuộc transaction chưa.
::::

::::deep[Code Java thuần của lab và cách làm tương đương trong Spring Kafka]
Phần chính của lab (toàn bộ ở `StickyTxLab.java`):

```java
Properties p = new Properties();
p.put("bootstrap.servers", "localhost:39092");
p.put("key.serializer", StringSerializer.class.getName());
p.put("value.serializer", StringSerializer.class.getName());
p.put("transactional.id", "lab-tx-1");          // tự bật idempotence, acks=all

var prod = new KafkaProducer<String, String>(p);
prod.initTransactions();                        // lấy PID + epoch, fence instance cũ
prod.beginTransaction();
prod.send(new ProducerRecord<>("pl-tx", 0, "k", "A1"));
prod.send(new ProducerRecord<>("pl-tx", 0, "k", "A2"));
prod.commitTransaction();

prod.beginTransaction();
prod.send(new ProducerRecord<>("pl-tx", 0, "k", "B1-aborted"));
prod.flush();
prod.abortTransaction();
```

Xử lý lỗi theo tài liệu của `KafkaProducer`: `ProducerFencedException`, `OutOfOrderSequenceException`, `AuthorizationException` là lỗi **không cứu được**, phải `close()` producer. Các `KafkaException` khác thì `abortTransaction()` rồi thử lại cả transaction.

Spring Boot 3 (chưa chạy trong bài này):

```yaml
spring:
  kafka:
    producer:
      transaction-id-prefix: payment-tx-   # bật transaction cho KafkaTemplate
    consumer:
      isolation-level: read_committed
      enable-auto-commit: false
```

```java
@Transactional("kafkaTransactionManager")   // hoặc kafkaTemplate.executeInTransaction(t -> ...)
public void publish(OrderPaid e) {
  kafkaTemplate.send("orders", e.orderId(), e);
  kafkaTemplate.send("ledger", e.accountId(), toLedger(e));
}
```

Với `transaction-id-prefix`, Spring Boot tạo `KafkaTransactionManager`; listener container dùng nó thì offset của record đang xử lý được gửi vào cùng transaction (consume-transform-produce). Lưu ý: `@Transactional` của JPA và của Kafka là **hai transaction khác nhau**; lồng chúng không làm DB và Kafka nguyên tử (xem bài dual write ở trên).
::::

## Bài tập

### Bài 1: `send()` làm treo API

Service đặt hàng gọi `kafkaTemplate.send()` trong controller. Khi cluster Kafka bảo trì 2 phút, toàn bộ API đặt hàng trả timeout, kể cả endpoint không dùng Kafka. Giải thích vì sao và đề xuất cấu hình cùng thiết kế.

::::deep[Lời giải Bài 1]
**Vì sao:** `send()` chặn khi không lấy được metadata hoặc khi `buffer.memory` đầy, tối đa `max.block.ms` = 60 s. Thread của Tomcat (mặc định 200) bị giữ ở `send()`, hết thread thì mọi endpoint đều chờ, kể cả endpoint không liên quan.

**Sửa ngắn hạn:**
- `max.block.ms=1000` cho producer phục vụ request đồng bộ. Hết hạn thì trả 503 có `Retry-After`, không giữ thread.
- `delivery.timeout.ms` vừa với SLA (ví dụ 30 s) và callback ghi lỗi ra metric.
- Bulkhead: giới hạn số request đồng thời vào luồng đặt hàng (semaphore hoặc thread pool riêng) để luồng khác không chết theo.

**Sửa đúng:** transactional outbox. Controller chỉ ghi đơn và một dòng outbox trong cùng transaction DB; relay đẩy lên Kafka sau. Kafka bảo trì thì outbox dồn lại, API vẫn chạy. Đây cũng là cách bỏ dual write.
::::

### Bài 2: Đọc offset có lỗ

Một partition chỉ có producer transactional ghi vào. Consumer `read_committed` thấy offset 0, 1, 3, 4, 8. Giải thích những offset bị thiếu, và vì sao `endOffset - committedOffset` (lag tính kiểu thông thường) không bao giờ về 0 dù consumer đã đọc hết.

::::deep[Lời giải Bài 2]
- Offset 2, 5, 6, 7 không phải record của ứng dụng đã commit. Một cách đọc khớp: 0, 1 thuộc T1, **2** = marker COMMIT của T1; 3, 4 thuộc T2, **5** = marker COMMIT của T2; **6** là record của T3 bị abort, **7** = marker ABORT của T3; 8 thuộc T4. Chỉ nhìn số thì không chắc chắn; `kafka-dump-log.sh --print-data-log` in ra `isControl: true` và loại marker.
- Lag không về 0: sau record cuối cùng luôn có một marker. Consumer đọc hết thì position = offset sau marker, nhưng có lúc consumer commit offset ngay sau record cuối (chưa qua marker), nên lag hiển thị 1. Hơn nữa nếu còn transaction mở, consumer `read_committed` chỉ tới LSO, lag theo high watermark sẽ treo ở mức > 0.
- Kết luận: với topic transactional, cảnh báo lag phải chịu được lệch nhỏ (1–2) và nên theo dõi thêm `LastStableOffsetLag`; đừng viết logic nghiệp vụ dựa trên "offset liên tục".
::::

### Bài 3: Chọn `linger.ms`

Hai producer: (a) ghi log truy cập 50.000 record/s, không ai đọc ngay; (b) gửi lệnh chuyển tiền 200 record/s, SLA end-to-end p99 50 ms. Chọn `linger.ms`, `batch.size`, codec và giải thích.

::::deep[Lời giải Bài 3]
- **(a) Log truy cập:** `linger.ms=20–50`, `batch.size=64–256 KB`, `compression.type=zstd`, `acks=1` hoặc `all` tuỳ mức chịu mất. Ở 50.000 record/s batch tự đầy nên linger ít tốn latency; zstd giảm 5–10 lần băng thông và đĩa.
- **(b) Chuyển tiền:** 200 record/s là tải thấp: với `linger.ms=5` một batch chỉ có khoảng 1 record mỗi partition, nên linger gần như chỉ cộng 5 ms mà không gom được gì. Giữ `linger.ms` 0–5 (mặc định 5 vẫn nằm trong SLA 50 ms), `batch.size` mặc định, `lz4` hoặc không nén (record nhỏ, ít lợi), `acks=all`, idempotence bật, key = `accountId`. Đo p99 thực tế trước khi tinh chỉnh.
::::

## Ghi nhớ

- [ ] Vẽ được `send()` → serializer → partitioner → accumulator → sender thread, chỉ ra hai chỗ `send()` chặn.
- [ ] `linger.ms` chỉ có tác dụng khi tải thấp: 14.333 → 554 request.
- [ ] Không key từ Kafka 3.3: uniform sticky; không đặt `partitioner.class` cũ.
- [ ] Giới hạn retry bằng `delivery.timeout.ms`, không bằng `retries`.
- [ ] Kể được InitProducerId, AddPartitions, EndTxn, marker của một transaction.
- [ ] Transaction mở giữ LSO, làm consumer `read_committed` đứng yên.
