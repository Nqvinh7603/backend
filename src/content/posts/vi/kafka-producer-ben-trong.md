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
### send() đưa record vào RecordAccumulator
`send()` serialize record, chọn partition rồi bỏ record vào bộ đệm **RecordAccumulator**. Một thread riêng tên là **sender thread** gom record thành batch và gửi đi.

```mermaid
flowchart TD
  A["send(record)"] --> B["Serializer key, value"]
  B --> C["Partitioner"]
  C --> D["RecordAccumulator: batch theo partition"]
  D --> E["Sender thread: gom theo broker"]
  E --> F["Broker leader"]
```

### send() có thể chặn thread tới 60 giây
Khi broker không trả lời, `send()` giữ thread tới hết `max.block.ms`, mặc định 60 giây. Sau đó nó báo `TimeoutException` qua `Future` và callback.

- Phải chờ khi chưa có metadata của topic
- Phải chờ khi `buffer.memory` (32 MB) đầy
- Trong request HTTP, giảm `max.block.ms` còn 1–2 giây
- Callback chạy trên sender thread nên chỉ ghi log, metric

### linger.ms giảm số request
Sender thread chờ vài mili giây cho batch đầy hơn nên gửi ít request hơn. Bảng này đo ở 5.000 message mỗi giây, record 179 byte, `acks=all`.

| `linger.ms` | Số request | Thời gian chờ ack |
| --- | --- | --- |
| 0 | 14.333 | 0,3 ms |
| 5 (mặc định từ 4.0) | 554 | 3,0 ms |
| 20 | 147 | 10,8 ms |

### Cách partitioner chọn partition
Record có key thì partition tính từ hash của key. Record không key thì producer gửi khoảng một batch vào một partition rồi mới đổi.

```mermaid
flowchart TD
  A{"Record chỉ định partition?"} -- có --> P["Dùng partition đó"]
  A -- không --> B{"Có key?"}
  B -- có --> K["murmur2(key) % số partition"]
  B -- không --> S["Uniform sticky"]
```

### Giới hạn retry bằng delivery.timeout.ms
Để `retries` mặc định và giới hạn bằng `delivery.timeout.ms`, mặc định 120 giây. Thời gian này gồm cả lúc record chờ trong bộ đệm và mọi lần retry.

| Loại lỗi | Ví dụ | Producer làm gì |
| --- | --- | --- |
| Retriable | `NOT_LEADER_OR_FOLLOWER`, timeout | Tự retry có backoff |
| Không retriable | `RecordTooLargeException` | Báo callback ngay |

### Kafka transaction và consumer read_committed
Producer mới cùng `transactional.id` nhận **epoch** mới, và broker từ chối producer cũ. Consumer `read_committed` chỉ đọc tới **LSO**, ngay trước transaction đang mở.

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
- `send()` đưa record vào RAM, sender thread gửi theo batch.
- Nén tính trên cả batch, `zstd` đưa JSON về khoảng 1/10.
- Không cần đặt `partitioner.class`, dùng cách mặc định.
- Offset không liên tục vì control marker của transaction chiếm offset.
### Điểm phỏng vấn
- `send()` có đồng bộ không? → Không, nhưng nó có thể giữ thread tới `max.block.ms`.
- Đặt `retries` bao nhiêu? → Để mặc định và giới hạn bằng `delivery.timeout.ms`.
- Zombie producer bị chặn thế nào? → Producer mới có epoch mới, broker từ chối epoch cũ.
### Lỗi thường gặp
- Ghi DB hay gọi HTTP trong callback làm mọi batch khác phải chờ.
- Để transaction mở lâu làm consumer `read_committed` không đọc tiếp được.
- Đặt kiểu nén ở topic khác producer làm broker tốn CPU để nén lại.
::::

Kafka được báo trước là bảo trì 2 phút. Service đặt hàng gọi `kafkaTemplate.send()` trong controller, và vì `send()` bất đồng bộ nên không ai lo. Đúng hai phút đó, toàn bộ API trả timeout, kể cả những endpoint không đụng tới Kafka. Thread dump cho thấy cả 200 thread Tomcat đang đứng trong `send()`.

## send() chặn thread khi thiếu metadata hoặc đầy bộ đệm

```mermaid
flowchart TB
  A["send(record)"] --> B["Serializer"]
  B --> C["Partitioner"]
  C --> D["RecordAccumulator<br/>batch theo partition"]
  D --> E["Sender thread"]
  E --> F["Broker leader"]
  F -- "ack" --> E
```

Ba bước đầu trong hình chạy ngay trên thread của bạn: đổi key và value thành byte, chọn partition, bỏ record vào bộ đệm tên là `RecordAccumulator`. Từ đó một thread riêng, sender thread, gom record thành từng batch rồi gửi. Chỉ phần gửi trên sender thread này là bất đồng bộ.

Ba bước đầu có hai chỗ có thể phải chờ. Producer cần biết topic có mấy partition và leader là ai (metadata), chưa có thì nó hỏi broker và đợi. Bộ đệm cũng chỉ có 32 MB, broker chậm làm nó đầy thì phải đợi có chỗ trống. Cả hai lần đợi dùng chung giới hạn `max.block.ms`, mặc định 60 giây. Khi cả 200 thread cùng chờ như vậy, Tomcat không còn thread nào để xử lý request khác.

## Giảm max.block.ms để send() không giữ thread 60 giây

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

Với producer thuần của Kafka, hết 1,5 giây `send()` vẫn trả về bình thường và lỗi nằm trong `Future`, nên code không kiểm tra `Future` hay callback sẽ không biết là gửi lỗi. `KafkaTemplate` kiểm tra giúp và ném exception ngay. Cả hai trường hợp event đều chưa được gửi. Nếu không được phép mất nó thì đừng gửi trong request, ghi vào [bảng outbox](https://steelreed.com/posts/kafka-dual-write-exactly-once-va-thu-tu/) cùng transaction với đơn hàng.

Để ý dòng `REQUEST_TIMEOUT_MS`. `delivery.timeout.ms` phải lớn hơn hoặc bằng `linger.ms` cộng `request.timeout.ms`, mà `request.timeout.ms` mặc định đã là 30 giây. Bỏ dòng đó đi thì producer không khởi động được, báo `delivery.timeout.ms should be equal to or larger than linger.ms + request.timeout.ms`.

Callback chạy trên sender thread, và mọi batch của producer đi qua thread này. Ghi database trong callback nghĩa là database chậm thì việc gửi cũng chậm. Trong callback chỉ nên đếm metric và ghi log.

## Tăng linger.ms để gửi ít request hơn và nén tốt hơn

`linger.ms` là thời gian tối đa sender thread chờ cho batch đầy thêm. Đo trên Kafka 4.3 với 5.000 message mỗi giây, mỗi cái 179 byte: để 0 thì producer gửi 14.333 request, để 5 thì còn 554, ít hơn khoảng 26 lần, đổi lại ack tới chậm hơn khoảng 3 ms. Lên 20 thì còn 147 request và chậm hơn khoảng 11 ms. Từ Kafka 4.0 mặc định đã là 5, phần lớn trường hợp cứ để vậy.

Nén tính trên cả batch nên batch càng đầy nén càng tốt. Với JSON, `zstd` đưa về khoảng một phần mười, `lz4` khoảng một phần năm. Mình dùng `lz4` cho luồng bình thường và `zstd` cho topic lớn như log.

Record không có key thì producer gửi vào một partition cho tới khi đủ khoảng một batch rồi mới đổi, và tự tránh broker đang chậm. Gặp bài hướng dẫn cũ bảo đặt `partitioner.class` thành `DefaultPartitioner` thì bỏ qua, lớp đó không còn trong Kafka 4.

## Giới hạn retry bằng delivery.timeout.ms

Nhiều cấu hình có `retries=30` với ý "thử nhiều cho chắc". Mặc định của Kafka còn nhiều hơn thế, gần như vô hạn, và việc retry chỉ dừng khi hết `delivery.timeout.ms`, tính từ lúc gọi `send()`. Đặt 30 thì producer có thể retry hết 30 lần trước khi partition có leader mới. Nếu log hiện `TimeoutException: Expiring N record(s)` thì record đã nằm quá thời hạn này, tăng `retries` không thay đổi gì.

## Transaction treo làm consumer read_committed ngừng đọc

Kafka cho gửi nhiều record vào nhiều partition trong một transaction. Consumer đặt `read_committed` chỉ đọc tới trước record đầu tiên của transaction đang mở. Vị trí đó gọi là LSO (last stable offset). Record của producer khác nằm phía sau, dù đã commit, cũng phải đợi. Nhìn từ ngoài thì lag tăng đều mà không có lỗi nào.

Vì vậy giữ transaction dưới một giây, đừng gọi API hay database chậm ở giữa. `transactional.id` thì đặt cố định cho từng pod. Pod mới lên với cùng id sẽ được cấp epoch mới, broker từ chối pod cũ nếu nó còn sống lại, và transaction dở được dọn. Nếu đặt id ngẫu nhiên thì pod mới không chặn được pod cũ và cũng không dọn được transaction dở.

## Bài tập

### Bài 1: Sửa cấu hình producer đặt retries=30

AI đưa một cấu hình producer kèm câu "Retry 30 lần nên không mất message": `retries=30`, `max.block.ms` để mặc định, `send()` gọi trong controller, callback ghi trạng thái gửi vào database. Tìm các vấn đề rồi sửa.

::::deep[Lời giải Bài 1]
1. `retries=30` có thể hết lượt trước khi partition có leader mới. Nên giới hạn việc thử lại bằng `delivery.timeout.ms` (mặc định 120 giây).
2. `max.block.ms` 60 giây trong controller: broker trục trặc là thread HTTP bị giữ, hết thread thì cả API treo.
3. Callback ghi database trên sender thread, database chậm thì mọi batch phải chờ.

Sửa: bỏ `retries`, đặt `delivery.timeout.ms` theo thời gian bạn chịu chờ được, `max.block.ms` 1 tới 2 giây và trả 503. Callback chỉ đếm metric, muốn ghi database thì đẩy sang executor riêng. Nếu thật sự không được mất message thì phải dùng outbox.
::::

### Bài 2: Consumer read_committed ngừng đọc từ 10:05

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
