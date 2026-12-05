---
title: "Kafka trong thực tế (1): số partition, message lớn, lag và tác vụ chạy lâu"
description: "Bài toán vận hành Kafka hay gặp và pattern xử lý: tính số partition theo throughput ghi và đọc, thu nhỏ topic, message lớn với claim check, consumer lag, tác vụ chạy lâu, poison pill với retry topic và DLT, hot partition."
date: 2026-11-18
area: system-design
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [kafka, partitioning, consumer-lag, claim-check, dead-letter-topic, long-running-task]
---

> Cụm bài **Kafka: bài toán và pattern**: **1. Số partition, message lớn, lag và tác vụ chạy lâu** · [2. Dual write, exactly-once và thứ tự message](/posts/kafka-dual-write-exactly-once-va-thu-tu)

:::summary
```mermaid
flowchart TB
  A["Lag tăng"] --> B{"Produce tăng?"}
  B -- "có, tạm thời" --> C["Chịu lag, kiểm retention"]
  B -- "không" --> D{"Xử lý mỗi record chậm hơn?"}
  D -- "có" --> E["Sửa phụ thuộc chậm: DB, API, GC"]
  D -- "không" --> F["Scale consumer, tăng partition nếu cần"]
```

- Số partition = throughput mong muốn / throughput một partition, tính **cả** ghi và đọc, lấy số lớn hơn.
- Partition chỉ tăng được, và tăng làm đổi partition của key; muốn giảm thì sang topic mới.
- Message lớn: đừng nâng giới hạn 1 MB; đưa file lên object storage, gửi tham chiếu (**claim check**).
- **Lag** là KPI số một của consumer: tìm nguyên nhân trước, scale sau.
- **Poison pill** retry vô hạn làm kẹt partition; giới hạn retry rồi đẩy sang dead letter topic.

**Đọc tiếp nếu:** bạn sắp tạo topic mới, consumer đang tụt lại, hoặc một record lỗi làm đứng cả partition.
:::

::::sheet
### Chọn số partition
Số partition = **throughput mong muốn / throughput một partition**, tính cho cả phía ghi và phía đọc, lấy số lớn hơn rồi chừa chỗ tăng trưởng.

| Phía | Topic thanh toán, đỉnh 5.000 msg/s | Cần |
| --- | --- | --- |
| Ghi | 5.000 × 500 B = 2,5 MB/s | 1 partition |
| Đọc | 1 consumer xử lý 400 msg/s | 13 consumer |
| Chọn | Dư cho tăng trưởng, chia đều | **16** |

### Giảm partition: chuyển topic
Partition **chỉ tăng**, và tăng làm đổi partition của key (`murmur2(key) % số_partition`). Muốn giảm thì tạo topic mới rồi chuyển dần.

```mermaid
flowchart TD
  A["Tạo topic mới đúng kích thước"] --> B["Sao chép bằng MirrorMaker 2"]
  B --> C["Bản sao đuổi kịp: cắt"]
  C --> D["Producer ghi topic mới"]
  D --> E["Consumer chọn rõ điểm bắt đầu"]
```

### Message lớn: claim check
Giới hạn mặc định một record khoảng **1 MB**. Đừng nâng lên 10 MB; đưa file lên object storage và chỉ gửi **tham chiếu**.

- Tải file lên S3 **trước**, xong mới gửi message
- Message chứa object key, kích thước, checksum
- Lifecycle rule trên bucket dọn file mồ côi
- File 1–5 MB: thử nén `zstd` trước

### Lag: đo trước, scale sau
**Lag** = offset cuối của partition trừ offset group đã commit. Lag vượt retention là **mất dữ liệu**. Tìm nguyên nhân trước khi thêm consumer.

```mermaid
flowchart TD
  A["Lag tăng"] --> B{"Produce tăng đột biến?"}
  B -- có --> C["Chờ, kiểm retention"]
  B -- không --> D{"Xử lý mỗi record chậm đi?"}
  D -- có --> E["Sửa DB, API, GC"]
  D -- không --> F["Scale consumer, partition"]
```

### Tác vụ chạy lâu
Không gọi `poll()` trong **`max.poll.interval.ms`** (mặc định 5 phút) là bị coi là chết, group rebalance, record bị xử lý lại.

| Cách | Được | Mất |
| --- | --- | --- |
| Async, commit ngay | Latency thấp | Crash là mất, mất thứ tự |
| Chỉnh liveness | Không sửa code | Mong manh |
| Pipeline nhiều stage | At-least-once, theo dõi từng stage | Nhiều topic hơn |

### Poison pill và DLT
Một record luôn lỗi mà retry mãi sẽ **kẹt cả partition**. Giới hạn số lần retry, có backoff, rồi đẩy sang **dead letter topic**.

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
- Tính partition cho cả phía ghi lẫn đọc, lấy số lớn hơn.
- Partition chỉ tăng; tăng là xáo key, mất thứ tự.
- Scale consumer bị chặn bởi số partition.
- Lỗi tạm thời thì retry, lỗi vĩnh viễn thì DLT ngay.
### Điểm phỏng vấn
- Giảm số partition được không? → Không; tạo topic mới, sao chép, chuyển dần.
- Gửi file 50 MB qua Kafka? → Claim check: lên S3, Kafka chở tham chiếu.
- Mỗi record cần 6–10 phút? → Chia pipeline nhiều stage, hoặc Kafka chỉ chở lệnh.
### Lỗi thường gặp
- Thêm consumer khi nút cổ chai là DB: DB còn chậm hơn.
- Tăng `session.timeout.ms` cho tác vụ dài; giới hạn thật là `max.poll.interval.ms`.
- Group mới trên topic mới quên điểm bắt đầu, `latest` bỏ qua dữ liệu đã chép.
::::

## 1. Vấn đề

Đội thanh toán thấy lag tăng, liền tăng topic từ 8 lên 32 partition và scale consumer lên 32 pod. Lag **không giảm**: nút cổ chai là DB, 32 pod chỉ dồn thêm kết nối vào DB đang quá tải. Tệ hơn, `murmur2(key) % 32` đổi partition của mọi key, sự kiện cùng tài khoản mất thứ tự trong lúc chuyển.

## 2. Ý chính

`số partition = throughput mong muốn / throughput một partition`. Phía ghi khoảng 10 MB/s mỗi partition; phía đọc phụ thuộc logic và DB, phải load test. Ví dụ: đỉnh 5.000 msg/s, một consumer xử lý 400 msg/s → cần 13; chọn **16** để dư và chia đều cho 2, 4, 8 instance.

Partition **chỉ tăng**. Muốn giảm thì sang topic mới (MirrorMaker 2), và chủ động chọn điểm bắt đầu cho group mới: mặc định `latest` bỏ qua mọi thứ đã sao chép.

| Bài toán | Cách | Giá |
| --- | --- | --- |
| Message 20 MB | **claim check**: tải lên S3 trước, gửi key, kích thước, checksum | thêm một hệ lưu trữ, phải dọn file mồ côi |
| Lag tăng | đo thời gian xử lý mỗi record trước khi scale | scale bị chặn bởi số partition |
| Tác vụ vài phút | **pipeline** nhiều stage, mỗi stage một topic | nhiều topic hơn |
| Record luôn lỗi | retry có giới hạn, rồi dead letter topic (DLT) | phá thứ tự theo key nếu non-blocking |

Lag vượt retention là **mất dữ liệu**.

### 2.1 Tác vụ chạy lâu chọn gì?

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Giảm `max.poll.records`, tăng `max.poll.interval.ms` | thời gian xử lý ổn định | một record chậm bất thường là lại rebalance |
| Pipeline nhiều stage | nhiều bước gọi ngoài, thời gian dao động | luồng đơn giản một bước |

Tăng `session.timeout.ms` không cứu tác vụ dài: heartbeat chạy trên thread nền, giới hạn bị vượt là `max.poll.interval.ms`.

## 3. Trong Java

Spring Kafka: retry có backoff, rồi DLT; lỗi vĩnh viễn đi thẳng.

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
// Record lỗi DB 3 lần liền -> orders-dlt, partition chạy tiếp; lỗi deserialize -> DLT ngay
```

Retry tại chỗ giữ thứ tự theo key; `@RetryableTopic` (non-blocking) thì không. Kèm `ErrorHandlingDeserializer` để lỗi deserialize đi qua handler thay vì kẹt `poll()`.

::::deep[Đo lag và claim check chi tiết]
- `kafka-consumer-groups.sh --describe --group payment` in `CURRENT-OFFSET`, `LOG-END-OFFSET`, `LAG` từng partition. Metric `records-lag-max` chỉ thấy partition consumer đó đang giữ; Burrow hoặc Kafka Lag Exporter giám sát từ ngoài, xuất lag theo thời gian cho Prometheus.
- Nguyên nhân lag hay gặp: producer tăng đột biến, DB hay API ngoài chậm, GC pause, rebalance liên tục.
- Claim check: tải file **trước**, xác nhận xong mới gửi message. Lifecycle rule trên bucket (xoá sau N ngày) dài hơn retention của topic. Gửi object key thay vì URL công khai. Đặt key theo hash nội dung để retry không tạo nhiều bản.
- Message 1–5 MB: thử `compression.type=zstd` trước; JSON thường nén 5–10 lần.
- Nâng giới hạn message lên 10 MB phải sửa 5 tham số ở topic, broker, producer, consumer, và làm replication chậm, record to chặn record nhỏ phía sau.
::::

## 4. Làm việc với AI

**Giao cho AI:** tính số partition từ load test, cấu hình error handler và DLT.

**Tự kiểm trong code AI viết:**

- [ ] Số partition có phép tính từ throughput đo được, không phải "cứ 32 cho chắc".
- [ ] Không nâng `max.message.bytes`; payload lớn qua claim check.
- [ ] Retry có giới hạn; lỗi vĩnh viễn đi thẳng DLT; có người đọc DLT.
- [ ] `max.poll.records × p99 xử lý` nhỏ hơn hẳn `max.poll.interval.ms`.

## 5. Bài tập

### Bài 1: Chọn số partition

Topic `orders`: đỉnh 6.000 msg/s, 800 byte mỗi message. Load test: một consumer xử lý 500 msg/s, DB chịu tối đa 20 kết nối ghi. Cần thứ tự theo `customer_id`. AI đề xuất 64 partition "cho thoải mái". Chọn số, nêu lý do.

::::deep[Lời giải Bài 1]
- Phía ghi: 6.000 × 800 B ≈ 4,8 MB/s, một partition đủ.
- Phía đọc: 6.000 / 500 = 12 consumer.
- DB chỉ chịu 20 kết nối ghi: hơn 20 consumer là vô ích.

Chọn **16** hoặc **24**: dư khoảng 1,5–2 lần đỉnh, dưới giới hạn DB, chia đều cho nhiều số instance. 64 partition không giúp vì DB là trần, còn tốn tài nguyên broker và làm rebalance chậm. Vì cần thứ tự theo key, cấp dư ngay từ đầu để tránh phải tăng sau (xáo key).
::::

### Bài 2: Đọc sự cố partition đứng

Lag của `orders-7` tăng đều từ 02:00, các partition khác bình thường. Log consumer lặp `Retrying record orders-7@88231` mỗi giây với `JsonParseException`. Error handler đang là `FixedBackOff(1000, FixedBackOff.UNLIMITED_ATTEMPTS)`. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- **Chẩn đoán:** poison pill. Record ở offset 88231 không parse được (lỗi vĩnh viễn) nhưng handler retry vô hạn, nên partition 7 đứng ở đó.
- **15 phút:** chuyển record đó sang DLT bằng tay (đọc bằng `kafka-console-consumer --partition 7 --offset 88231`, ghi sang `orders-dlt`), rồi reset offset của group lên 88232 khi consumer dừng.
- **Sửa gốc:** `ErrorHandlingDeserializer` + `DefaultErrorHandler` với retry có giới hạn, `addNotRetryableExceptions` cho lỗi deserialize, `DeadLetterPublishingRecoverer`. Tìm producer đã ghi JSON hỏng và thêm schema validation phía producer.
::::

## Tóm tắt

- Số partition tính từ throughput đo được ở cả hai phía, dư cho tăng trưởng.
- Partition chỉ tăng; tăng làm xáo key. Giảm thì sang topic mới.
- Message lớn đi qua claim check, không nâng giới hạn.
- Lag: tìm nguyên nhân trước, scale sau.
- Retry có giới hạn, lỗi vĩnh viễn sang DLT.

Đọc thêm: [Phần 2: Dual write, exactly-once và thứ tự message](/posts/kafka-dual-write-exactly-once-va-thu-tu).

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
