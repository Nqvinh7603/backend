---
title: "Kafka producer bên trong: send(), batching, partitioner và transaction"
description: "Kafka bảo trì hai phút và cả API đặt hàng treo theo, dù ai cũng nói send() là bất đồng bộ. Đi theo một record từ lúc gọi send() tới broker để biết nó chờ ở đâu, đặt số nào cho đúng, và vì sao một transaction treo làm consumer đứng yên."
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
`send()` của Kafka bỏ record vào một bộ đệm trong RAM, một thread khác mới gửi nó đi. Nhưng khi broker không trả lời, `send()` có thể giữ thread của bạn tới 60 giây, nên ở chỗ có người đang chờ thì hạ `max.block.ms`. Số lần retry để mặc định và giới hạn bằng `delivery.timeout.ms`. Transaction thì giữ thật ngắn, một cái treo là mọi consumer `read_committed` của partition đó đứng theo.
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
"Bất đồng bộ" chỉ đúng khi mọi thứ ổn. `send()` chặn tới **`max.block.ms`** (60 s) rồi báo `TimeoutException` qua `Future` và callback.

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

Kafka được báo trước là bảo trì 2 phút. Service đặt hàng gọi `kafkaTemplate.send()` trong controller, và vì `send()` bất đồng bộ nên không ai lo. Đúng hai phút đó, toàn bộ API trả timeout, kể cả những endpoint không đụng tới Kafka. Thread dump cho thấy cả 200 thread Tomcat đang đứng trong `send()`.

## Trước khi send() trả về

```mermaid
flowchart TB
  A["send(record)"] --> B["Serializer"]
  B --> C["Partitioner"]
  C --> D["RecordAccumulator<br/>batch theo partition"]
  D --> E["Sender thread"]
  E --> F["Broker leader"]
  F -- "ack" --> E
```

Ba bước đầu trong hình chạy ngay trên thread của bạn: đổi key và value thành byte, chọn partition, bỏ record vào bộ đệm tên là `RecordAccumulator`. Từ đó một thread riêng, sender thread, gom record thành từng batch rồi gửi. Chữ "bất đồng bộ" là nói về nửa sau này.

Nửa đầu thì có hai chỗ phải chờ. Producer cần biết topic có mấy partition và leader là ai (metadata), chưa có thì nó hỏi broker và đợi. Bộ đệm cũng chỉ có 32 MB, broker chậm làm nó đầy thì phải đợi có chỗ trống. Cả hai lần đợi dùng chung giới hạn `max.block.ms`, mặc định 60 giây. Với 200 thread, một phút là đủ để không còn ai trả lời khách.

## Giữ thread 1,5 giây thay vì 60

```java
Properties p = new Properties();
p.put(ProducerConfig.BOOTSTRAP_SERVERS_CONFIG, "kafka:9092");
p.put(ProducerConfig.ACKS_CONFIG, "all");
p.put(ProducerConfig.ENABLE_IDEMPOTENCE_CONFIG, true);
p.put(ProducerConfig.MAX_BLOCK_MS_CONFIG, 1_500);           // không treo thread 60 s
p.put(ProducerConfig.DELIVERY_TIMEOUT_MS_CONFIG, 30_000);   // thay cho retries=30
p.put(ProducerConfig.REQUEST_TIMEOUT_MS_CONFIG, 10_000);    // mặc định 30 s thì producer không khởi động
p.put(ProducerConfig.LINGER_MS_CONFIG, 10);
p.put(ProducerConfig.COMPRESSION_TYPE_CONFIG, "lz4");

producer.send(record, (meta, ex) -> {
    if (ex != null) metrics.increment("kafka.send.failed");   // chỉ việc nhẹ trên sender thread
});
// Kafka bảo trì: sau 1,5 s, callback nhận
// TimeoutException: Topic orders not present in metadata after 1500 ms.
```

Với producer thuần của Kafka, hết 1,5 giây `send()` vẫn trả về bình thường và lỗi nằm trong `Future`, ai không đọc thì không biết. `KafkaTemplate` kiểm giúp và ném exception ngay. Dù sao event cũng chưa đi. Nếu không được phép mất nó thì đừng gửi trong request, ghi vào [bảng outbox](https://steelreed.com/posts/kafka-dual-write-exactly-once-va-thu-tu/) cùng transaction với đơn hàng.

Để ý dòng `REQUEST_TIMEOUT_MS`. `delivery.timeout.ms` phải lớn hơn hoặc bằng `linger.ms` cộng `request.timeout.ms`, mà `request.timeout.ms` mặc định đã là 30 giây. Bỏ dòng đó đi thì producer không khởi động được, báo `delivery.timeout.ms should be equal to or larger than linger.ms + request.timeout.ms`.

Callback chạy trên sender thread, và mọi batch của producer đi qua thread này. Ghi database trong callback nghĩa là database chậm thì việc gửi cũng chậm. Đếm metric, ghi log rồi thôi.

## Chờ 5 ms, số request giảm 26 lần

`linger.ms` là thời gian sender thread chịu chờ cho batch đầy thêm. Đo trên Kafka 4.3 với 5.000 message mỗi giây, mỗi cái 179 byte: để 0 thì mất 14.333 request, để 5 thì còn 554, đổi lại ack tới chậm hơn khoảng 3 ms. Lên 20 thì còn 147 request và chậm hơn khoảng 11 ms. Từ Kafka 4.0 mặc định đã là 5, phần lớn trường hợp cứ để vậy.

Nén tính trên cả batch nên batch càng đầy nén càng tốt. Với JSON, `zstd` đưa về khoảng một phần mười, `lz4` khoảng một phần năm. Mình dùng `lz4` cho luồng bình thường và `zstd` cho topic lớn như log.

Record không có key thì producer dính vào một partition cho tới khi đủ khoảng một batch rồi mới đổi, và tự né broker đang chậm. Gặp bài hướng dẫn cũ bảo đặt `partitioner.class` thành `DefaultPartitioner` thì bỏ qua, lớp đó không còn trong Kafka 4.

## Để yên số lần retry

Nhiều cấu hình có `retries=30` với ý "thử nhiều cho chắc". Mặc định của Kafka còn nhiều hơn thế, gần như vô hạn, và cái dừng nó lại là `delivery.timeout.ms`, tính từ lúc gọi `send()`. Đặt 30 thì có khi hết lượt trước khi leader mới kịp lên. Log hiện `TimeoutException: Expiring N record(s)` là record đã nằm quá thời hạn này, tăng `retries` không thay đổi gì.

## Một transaction treo, cả partition đứng

Kafka cho gửi nhiều record vào nhiều partition trong một transaction. Consumer đặt `read_committed` chỉ đọc tới trước record đầu tiên của transaction đang mở. Vị trí đó gọi là LSO (last stable offset). Record của producer khác nằm phía sau, dù đã commit, cũng phải đợi. Nhìn từ ngoài thì lag tăng đều mà không có lỗi nào.

Vì vậy giữ transaction dưới một giây, đừng gọi API hay database chậm ở giữa. `transactional.id` thì đặt cố định cho từng pod. Pod mới lên với cùng id sẽ được cấp epoch mới, broker từ chối pod cũ nếu nó còn sống lại, và transaction dở được dọn. Đặt ngẫu nhiên là mất cả hai thứ này.

## Bài tập

### Bài 1: "Retry 30 lần nên không mất message"

AI đưa một cấu hình producer kèm câu trên: `retries=30`, `max.block.ms` để mặc định, `send()` gọi trong controller, callback ghi trạng thái gửi vào database. Tìm các vấn đề rồi sửa.

::::deep[Lời giải Bài 1]
1. `retries=30` không phải cái giới hạn thật. `delivery.timeout.ms` (mặc định 120 giây) mới là thứ dừng việc thử lại, và 30 lần có thể hết sớm hơn lúc leader mới lên.
2. `max.block.ms` 60 giây trong controller: broker trục trặc là thread HTTP bị giữ, hết thread thì cả API treo.
3. Callback ghi database trên sender thread, database chậm thì mọi batch phải chờ.

Sửa: bỏ `retries`, đặt `delivery.timeout.ms` theo thời gian bạn chịu chờ được, `max.block.ms` 1 tới 2 giây và trả 503. Callback chỉ đếm metric, muốn ghi database thì đẩy sang executor riêng. Còn câu "không mất message" thì chỉ outbox mới giữ được.
::::

### Bài 2: Consumer đứng yên từ 10:05

Consumer `read_committed` của topic `payments` không tiến từ 10:05, lag tăng đều, không có exception. Consumer `read_uncommitted` cùng topic vẫn chạy. Lúc 10:05 một pod relay bị treo vì GC dài trong khi đang mở transaction. Vì sao, 15 phút đầu làm gì, và sửa gốc thế nào?

::::deep[Lời giải Bài 2]
Transaction của pod relay còn mở nên LSO đứng ở đó. `read_committed` không đọc qua LSO, kể cả record của producer khác đã commit sau 10:05.

Trong 15 phút đầu, tìm nó bằng `kafka-transactions.sh find-hanging` rồi `abort`. Cách khác là khởi động một instance mới cùng `transactional.id`, nó sẽ chặn instance cũ và huỷ transaction dở.

Sửa gốc: `transaction.timeout.ms` còn vài chục giây, transaction dưới một giây, không gọi việc chậm ở giữa. Đặt cảnh báo theo `LastStableOffsetLag`.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| record accumulator | /ˈrek.ɚd əˈkjuː.mjə.leɪ.t̬ɚ/ | bộ đệm gom record theo batch | "send() only appends to the record accumulator; a sender thread does the network I/O." |
| block | /blɑːk/ | giữ thread phải chờ | "send() can still block for up to max.block.ms." |
| linger | /ˈlɪŋ.ɡɚ/ | nán lại, chờ thêm | "Five milliseconds of linger cut the request count from about fourteen thousand to five hundred." |
| sticky partitioner | /ˈstɪk.i pɑːrˈtɪʃ.ən.ɚ/ | bộ chọn partition dính theo batch | "Keyless records stick to one partition for about a batch." |
| delivery timeout | /dɪˈlɪv.ɚ.i ˈtaɪm.aʊt/ | hạn chót để gửi xong một record | "I bound retries with the delivery timeout, not the retry count." |
| last stable offset | /læst ˈsteɪ.bəl ˈɔːf.set/ | vị trí mà read_committed được đọc tới | "One hung transaction holds back the last stable offset." |
| fencing | /ˈfen.sɪŋ/ | chặn instance cũ | "A stable transactional id lets the new instance fence the old one." |
