---
title: "Kafka trong thực tế (1): số partition, message lớn, lag và tác vụ chạy lâu"
description: "Thấy lag tăng, một team nâng topic từ 8 lên 32 partition và chạy 32 pod, lag vẫn y nguyên. Cách tìm chỗ nghẽn trước khi thêm máy, tính số partition từ số đo, và xử lý ba thứ hay làm kẹt consumer: file lớn, việc chạy lâu, record hỏng."
date: 2026-11-18
area: messaging
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [kafka, partitioning, consumer-lag, claim-check, dead-letter-topic, long-running-task]
---

> Cụm bài **Kafka: bài toán và pattern**: **1. Số partition, message lớn, lag và tác vụ chạy lâu** · [2. Dual write, exactly-once và thứ tự message](/posts/kafka-dual-write-exactly-once-va-thu-tu)

:::summary
Lag tăng thì đo xem mỗi record mất bao lâu trước đã, vì thêm consumer chỉ có ích khi phía sau còn chịu được. Số partition tính từ thông lượng đo thật ở cả hai phía ghi và đọc, chừa dư ngay từ đầu, vì đã tăng thì không giảm được và key bị xáo. File lớn để ở kho lưu trữ, việc chạy lâu thì chia nhỏ, record hỏng thì thử lại vài lần rồi đưa sang topic riêng.
:::

::::sheet
### Tính số partition từ throughput đo được
Lấy throughput cần đạt chia cho throughput một partition, tính cho cả phía ghi và phía đọc. Lấy số lớn hơn rồi cộng phần dư.

| Phía | Topic thanh toán, đỉnh 5.000 msg/s | Cần |
| --- | --- | --- |
| Ghi | 5.000 × 500 B = 2,5 MB/s | 1 partition |
| Đọc | 1 consumer xử lý 400 msg/s | 13 consumer |
| Chọn | Có phần dư, dễ chia đều | 16 |

### Giảm số partition bằng cách chuyển sang topic mới
Số partition chỉ tăng được, và khi tăng thì nhiều key đổi chỗ (`murmur2(key) % số_partition`). Muốn giảm thì tạo topic mới rồi chuyển dần.

```mermaid
flowchart TD
  A["Tạo topic mới đúng kích thước"] --> B["Sao chép bằng MirrorMaker 2"]
  B --> C["Bản sao đuổi kịp: cắt"]
  C --> D["Producer ghi topic mới"]
  D --> E["Consumer chọn rõ điểm bắt đầu"]
```

### Gửi file lớn bằng claim check
Kafka giới hạn một record khoảng 1 MB. File lớn hơn thì để ở object storage, message chỉ mang tham chiếu tới file (**claim check**).

- Tải file lên S3 xong mới gửi message
- Message chứa object key, kích thước và checksum
- Bucket tự xoá file sau khi topic hết thời hạn lưu
- File 1–5 MB thì thử nén `zstd` trước

### Tìm nguyên nhân consumer lag trước khi thêm consumer
**Consumer lag** là offset cuối của partition trừ offset group đã commit. Lag vượt retention thì record bị xoá trước khi group đọc tới.

```mermaid
flowchart TD
  A["Lag tăng"] --> B{"Produce tăng đột biến?"}
  B -- có --> C["Chờ, kiểm retention"]
  B -- không --> D{"Xử lý mỗi record chậm đi?"}
  D -- có --> E["Sửa DB, API, GC"]
  D -- không --> F["Scale consumer, partition"]
```

### Tác vụ chạy lâu vượt max.poll.interval.ms
Quá `max.poll.interval.ms` (mặc định 5 phút) mà chưa gọi lại `poll()` thì consumer bị đưa khỏi group và record được giao lại.

| Cách | Được | Mất |
| --- | --- | --- |
| Xử lý bất đồng bộ, commit ngay | Latency thấp | Crash thì mất việc, mất thứ tự |
| Giảm `max.poll.records`, nâng giới hạn | Không sửa code | Chỉ hợp khi thời gian xử lý đều |
| Chia thành nhiều bước | At-least-once, thấy lag từng bước | Nhiều topic hơn |

### Đưa poison pill sang dead letter topic
Một record luôn lỗi (**poison pill**) bắt cả partition phải chờ. Thử lại vài lần, giãn dần khoảng cách, rồi gửi nó sang **dead letter topic** (DLT).

```java
var dlt = new DeadLetterPublishingRecoverer(tpl);
var bo = new ExponentialBackOffWithMaxRetries(3);
bo.setInitialInterval(1_000);
var h = new DefaultErrorHandler(dlt, bo);
// lỗi vĩnh viễn: vào DLT ngay
h.addNotRetryableExceptions(
    ValidationException.class);
```

### Ghi nhớ
- Tính số partition cho cả phía ghi lẫn phía đọc, lấy số lớn hơn.
- Tăng partition làm key đổi chỗ nên có thể mất thứ tự.
- Consumer nhiều hơn số partition thì không có việc để làm.
- Lỗi tạm thời thì thử lại, lỗi vĩnh viễn thì vào DLT ngay.
### Điểm phỏng vấn
- Giảm số partition được không? → Không, phải chuyển sang topic mới.
- Gửi file 50 MB qua Kafka thế nào? → Để file trên S3, Kafka chỉ chở tham chiếu.
- Mỗi record cần 6–10 phút? → Chia thành nhiều bước, mỗi bước một topic.
### Lỗi thường gặp
- Thêm consumer khi database đang nghẽn làm database chậm hơn nữa.
- Tăng `session.timeout.ms` cho tác vụ dài thay vì `max.poll.interval.ms`.
- Group mới không chọn điểm bắt đầu, mặc định `latest` bỏ qua dữ liệu đã chép.
::::

Team thanh toán thấy lag tăng. Họ nâng topic từ 8 lên 32 partition và chạy 32 pod, nhưng lag không giảm. Database phía sau đã quá tải từ trước, giờ còn phải nhận kết nối từ cả 32 pod.

## Tìm nguyên nhân consumer lag trước khi thêm pod

**Lag cho biết bạn đang chậm, không cho biết vì sao. Đo tốc độ ghi và thời gian xử lý một record trước khi thêm consumer.**

Lag là số record đã có trong partition mà group chưa đọc tới.

```mermaid
flowchart TB
  A["Lag tăng"] --> B{"Produce tăng?"}
  B -- "có, tạm thời" --> C["Chịu lag, kiểm retention"]
  B -- "không" --> D{"Xử lý mỗi record chậm hơn?"}
  D -- "có" --> E["Sửa phụ thuộc chậm: DB, API, GC"]
  D -- "không" --> F["Scale consumer, tăng partition nếu cần"]
```

1. Tốc độ ghi vọt lên tạm thời thì đợi, miễn lag không vượt thời hạn lưu. Quá hạn là record bị xoá trước khi bạn đọc.
2. Một record xử lý chậm hẳn so với trước thì tìm câu query hay API gây ra.
3. Cả hai đều bình thường mà vẫn không kịp thì mới thêm consumer.

Tăng partition còn làm phần lớn key chuyển chỗ, vì partition là hash của key chia dư cho số partition. Trong lúc chuyển, event mới có thể được xử lý trước event cũ.

## Tính số partition từ throughput đo được

**Tính số partition cho cả phía ghi và phía đọc, lấy số lớn hơn rồi chừa thêm.**

| Phía | Đỉnh 5.000 message mỗi giây, mỗi cái 500 byte | Cần |
| --- | --- | --- |
| Ghi | 2,5 MB mỗi giây, một partition thường chịu khoảng 10 MB | 1 |
| Đọc | Load test: một consumer xử lý 400 message mỗi giây | 13 |
| Chọn | Chia đều được cho 2, 4 hay 8 pod | 16 |

Partition chỉ tăng được, nên topic có key thì cấp dư từ đầu. Lỡ tạo quá nhiều thì tạo topic mới, chép dữ liệu bằng MirrorMaker 2 rồi chuyển từng bên. Nhớ chọn điểm bắt đầu cho group, vì mặc định `latest` bỏ qua phần vừa chép.

## Gửi file 20 MB bằng claim check

**Để file lớn trên S3, message chỉ chứa thông tin để tải file. Cách này gọi là claim check.**

1. Tải file lên S3.
2. Tải xong mới gửi message chứa object key, kích thước và checksum.
3. Đặt lịch xoá trên bucket dài hơn thời hạn lưu của topic.

Kafka giới hạn một record khoảng 1 MB. Nâng lên thì phải sửa ở topic, broker, producer lẫn consumer, và record to làm các record nhỏ phía sau chờ theo.

## Tác vụ chạy lâu vượt max.poll.interval.ms

**Quá 5 phút (mặc định) mà chưa gọi `poll()` lần nữa, consumer bị đưa ra khỏi group và record được giao lại từ đầu.**

| Thời gian xử lý | Cách làm |
| --- | --- |
| Đều đặn | Giảm `max.poll.records`, nâng `max.poll.interval.ms` |
| Lúc nhanh lúc chậm, hoặc gọi nhiều hệ thống ngoài | Chia thành nhiều bước nối nhau bằng topic, bước nào chậm sẽ hiện ở lag của nó |

Tăng `session.timeout.ms` không giúp gì, vì thread nền vẫn gửi heartbeat đều trong lúc bạn xử lý.

## Đưa poison pill sang dead letter topic với Spring Kafka

**Record luôn lỗi (poison pill) bắt cả partition phải chờ. Thử lại vài lần rồi gửi nó sang dead letter topic.**

```java
@Bean
DefaultErrorHandler errorHandler(KafkaTemplate<Object, Object> template) {
    var recoverer = new DeadLetterPublishingRecoverer(template);   // gửi sang <topic>-dlt
    var backoff = new ExponentialBackOffWithMaxRetries(3);
    backoff.setInitialInterval(1_000);
    backoff.setMultiplier(2.0);                                    // 1 s, 2 s, 4 s
    var handler = new DefaultErrorHandler(recoverer, backoff);
    handler.addNotRetryableExceptions(                             // lỗi vĩnh viễn: DLT ngay
        DeserializationException.class, ValidationException.class);
    return handler;
}
// Lỗi DB cả 4 lần (1 lần đầu + 3 lần thử lại) -> orders-dlt, partition chạy tiếp; lỗi deserialize -> DLT ngay
```

Database chết vài giây thì đáng thử lại. JSON sai thì thử bao nhiêu lần cũng sai, nên vào dead letter topic ngay.

Trong lúc thử lại, partition đứng chờ, bù lại giữ được thứ tự theo key. `@RetryableTopic` không chặn partition nhưng mất thứ tự đó. Phải có người đọc `orders-dlt`, nếu không các record lỗi không ai xử lý.

## Bài tập

### Bài 1: Chọn số partition cho topic `orders`

Topic `orders` có đỉnh 6.000 message mỗi giây, mỗi cái 800 byte. Load test cho thấy một consumer xử lý được 500 message mỗi giây, database chịu tối đa 20 kết nối ghi. Cần giữ thứ tự theo `customer_id`. AI đề xuất 64 partition. Bạn chọn bao nhiêu và vì sao?

::::deep[Lời giải Bài 1]
Phía ghi: 6.000 × 800 byte là khoảng 4,8 MB mỗi giây, một partition đủ. Phía đọc: 6.000 / 500 = 12 consumer. Database chỉ cho 20 kết nối ghi, nên chạy quá 20 consumer là vô ích.

Chọn 16. Nó dư khoảng một phần ba so với đỉnh, vẫn dưới trần của database và chia đều được cho nhiều số pod. Nếu biết chắc tải sẽ tăng gấp đôi và database sẽ được nâng cấp thì lấy 24, nhưng trước lúc nâng cấp vẫn chỉ chạy tối đa 20 consumer.

64 partition không làm database nhanh hơn, còn thêm việc cho broker và làm mỗi lần chia lại partition lâu hơn.
::::

### Bài 2: Lag tăng ở một partition vì `JsonParseException`

Lag của `orders-7` tăng đều từ 02:00, các partition khác bình thường. Log lặp `Retrying record orders-7@88231` mỗi giây với `JsonParseException`. Error handler đang là `FixedBackOff(1000, FixedBackOff.UNLIMITED_ATTEMPTS)`. Trong 15 phút đầu bạn làm gì, và sửa gốc ra sao?

::::deep[Lời giải Bài 2]
Record ở offset 88231 không đọc được và sẽ không bao giờ đọc được, còn handler thì thử lại vô hạn. Cả partition 7 đợi nó.

Trong 15 phút đầu, đọc record đó bằng `kafka-console-consumer --partition 7 --offset 88231`, ghi sang `orders-dlt`, dừng consumer, đặt lại offset của group lên 88232 rồi chạy lại.

Sửa gốc bằng cấu hình như trong bài: thử lại có giới hạn, lỗi đọc dữ liệu đi thẳng sang DLT, kèm `ErrorHandlingDeserializer`. Rồi tìm xem producer nào ghi ra JSON hỏng và kiểm schema ngay ở phía nó.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| topic width | /ˈtɒpɪk wɪdθ/ | số partition của topic | "Topic width is a one-way decision: you can grow it but never shrink it." |
| over-provision | /ˌəʊvə prəˈvɪʒn/ | cấp dư | "We over-provision partitions for keyed topics to avoid re-hashing later." |
| claim check | /kleɪm tʃek/ | gửi tham chiếu thay cho payload | "Large files go to S3; the event only carries a claim check." |
| consumer lag | /kənˈsjuːmə læɡ/ | độ tụt của consumer | "We alert on time lag, not just offset lag." |
| root cause | /ruːt kɔːz/ | nguyên nhân gốc | "Find the root cause before scaling the consumer group." |
| long-running task | /lɒŋ ˈrʌnɪŋ tɑːsk/ | tác vụ chạy lâu | "Long-running tasks belong in a pipeline, not in one poll loop." |
| liveness | /ˈlaɪvnəs/ | dấu hiệu còn sống | "Consumer liveness is judged by heartbeats and by poll intervals." |
| poison pill | /ˈpɔɪzn pɪl/ | record luôn gây lỗi | "A poison pill blocks the partition until we move it to the dead letter topic." |
| dead letter topic | /ded ˈletə ˈtɒpɪk/ | topic chứa record lỗi | "Every dead letter topic needs an owner, an alert and a replay tool." |
| hot partition | /hɒt pɑːˈtɪʃn/ | partition bị dồn tải | "A skewed key created a hot partition." |
| skewed | /skjuːd/ | lệch | "The key distribution is heavily skewed toward one merchant." |
