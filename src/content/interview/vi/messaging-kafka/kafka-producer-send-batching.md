---
title: "KafkaProducer.send() hoạt động thế nào bên trong: bất đồng bộ, batching, linger.ms, nén và timeout?"
level: mid
access: pro
order: 310
subtopic: producer
tags: [kafka, producer, batching]
posts: [kafka-producer-ben-trong, cau-hinh-kafka-theo-muc-tieu, kafka-so-partition-lag-va-tac-vu-dai]
related: [why-kafka-is-fast, kafka-producer-no-message-loss-config, kafka-message-key-partitioning]
quiz:
  question: "`kafkaTemplate.send()` thường trả về ngay, nhưng khi mất kết nối tới cluster thì thread gọi bị treo khoảng 60 giây. Vì sao?"
  options:
    - "`send()` chặn tới `max.block.ms` khi chờ metadata hoặc buffer đầy"
    - "`send()` luôn đồng bộ, chờ broker ACK từng record"
    - "`linger.ms` mặc định là 60 giây trước khi gửi batch"
    - "Sender thread chạy trên thread gọi nên bị chặn theo"
  answer: 0
  why: "`send()` bất đồng bộ nhưng vẫn chặn tới `max.block.ms` (mặc định 60 giây) khi chưa có metadata hoặc buffer đầy. `linger.ms` chỉ là vài ms chờ gom batch, còn sender thread chạy nền."
---

## Trả lời ngắn

`send()` **bất đồng bộ**: serialize, chọn partition, bỏ record vào **buffer theo partition** (RecordAccumulator) rồi **trả `Future` ngay**; một **sender thread nền** gửi batch khi **đầy `batch.size`** hoặc **hết `linger.ms`**.

```mermaid
flowchart TD
  S["send record"] --> Z["Serialize, chọn partition"]
  Z --> A["RecordAccumulator: batch theo partition"]
  S -->|"trả ngay"| F["Future hoặc callback"]
  A -->|"đầy batch.size hoặc hết linger.ms"| T["Sender thread nền"]
  T --> L["Leader của partition"]
```

**3 ý phải nói:**

1. `send()` bất đồng bộ nhưng **vẫn chặn tới `max.block.ms`** (mặc định 60 giây) khi chờ metadata hoặc buffer đầy.
2. **Linger + batch lớn + nén** = throughput cao, đổi lấy vài ms latency.
3. Cluster lỗi: giảm `max.block.ms`, dùng **outbox**; message lớn (50 MB): **claim-check**, lưu file ngoài, gửi tham chiếu.

## 1. Gọi `send()` đúng cách?

```java
producer.send(new ProducerRecord<>("orders", orderId, json), (meta, ex) -> {
    if (ex != null) log.error("send failed {}", orderId, ex);   // xử lý lỗi thật
});
// producer.send(...).get() biến thành đồng bộ, throughput giảm mạnh
```

Callback chạy trên **sender thread**: đừng làm việc nặng trong đó.

## 2. `linger.ms` và `batch.size` tác động ra sao?

- **`batch.size`** (mặc định 16 KB): giới hạn trên một batch mỗi partition, **không phải ngưỡng chờ đủ**.
- **`linger.ms`** (mặc định 5 ms từ Kafka 4.0, trước đó 0): thời gian chờ thêm record. Lưu lượng cao thì batch đầy trước; lưu lượng thấp thì linger quyết định latency.
- Tăng `linger.ms` lên 10–50 ms, `batch.size` lên 64–256 KB, cộng **`compression.type=lz4` hoặc `zstd`**: throughput thường tăng nhiều lần.

Nén ở **producer**, để topic là `compression.type=producer`. Topic đặt codec khác thì broker phải **giải nén và nén lại** mọi batch: tốn CPU, mất zero-copy.

## 3. Cluster lỗi làm `send()` treo 60 giây thì sao?

Thread HTTP bị chặn khi không lấy được metadata hoặc `buffer.memory` (32 MB) đầy.

- Giảm **`max.block.ms`** (ví dụ 1–2 s), đặt `delivery.timeout.ms` hợp lý.
- **Không gọi Kafka trực tiếp** trên request path quan trọng: ghi vào **outbox** trong DB.
- Có **circuit breaker**.

## 4. Gửi file 50 MB qua Kafka được không?

Mặc định giới hạn khoảng **1 MB** (`max.request.size`, `message.max.bytes`). Đừng tăng lên hàng chục MB; dùng **claim-check**: upload file lên S3, gửi event chứa đường dẫn và checksum.

## Câu hỏi nối tiếp

- **Producer có thread-safe không?** Có; dùng một instance cho cả ứng dụng.
- **Metric nào cần xem?** `record-queue-time-avg`, `batch-size-avg`, `buffer-available-bytes`.
- **Bẫy:** "`send()` trả về là message đã nằm trên broker." Nó mới vào buffer trong bộ nhớ.
