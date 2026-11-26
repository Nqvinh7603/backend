---
title: "KafkaProducer.send() hoạt động thế nào bên trong: bất đồng bộ, batching, linger.ms, nén và timeout?"
level: mid
access: pro
order: 100
tags: [kafka, producer, batching]
posts: [kafka-producer-ben-trong, cau-hinh-kafka-theo-muc-tieu, kafka-so-partition-lag-va-tac-vu-dai]
related: [why-kafka-is-fast, kafka-producer-no-message-loss-config, kafka-message-key-partitioning]
---

## Trả lời ngắn

`send()` là bất đồng bộ: nó serialize, chọn partition, đặt record vào buffer theo partition (RecordAccumulator) rồi trả về `Future` ngay; một sender thread nền gom batch và gửi tới leader. Batch được gửi khi đầy `batch.size` hoặc chờ quá `linger.ms`. Producer tối thiểu cần ba cấu hình: `bootstrap.servers`, `key.serializer`, `value.serializer`. `send()` có thể chặn tối đa `max.block.ms` (mặc định 60 giây) khi chờ metadata hoặc buffer đầy.

## Giải thích sâu

```java
producer.send(new ProducerRecord<>("orders", orderId, json), (meta, ex) -> {
    if (ex != null) log.error("send failed {}", orderId, ex); // xử lý lỗi thật
});
// producer.send(...).get() biến thành đồng bộ, throughput giảm mạnh
```

### `linger.ms` và `batch.size`

- `batch.size` (mặc định 16 KB) là giới hạn trên của một batch mỗi partition, không phải ngưỡng chờ đủ.
- `linger.ms` (mặc định 5 ms từ Kafka 4.0, trước đó 0) là thời gian chờ thêm record. Lưu lượng cao thì batch đầy trước khi hết linger; lưu lượng thấp thì linger quyết định latency.
- Tăng `linger.ms` lên 10–50 ms và `batch.size` lên 64–256 KB, cộng `compression.type=lz4` hoặc `zstd`, thường tăng throughput nhiều lần.

Nên đặt nén ở producer, và để `compression.type=producer` ở topic. Nếu topic đặt codec khác producer, broker phải giải nén và nén lại mọi batch: tốn CPU, mất zero-copy.

### Khi cluster lỗi, `send()` treo 60 giây

Thread HTTP gọi `send()` bị chặn khi không lấy được metadata hoặc `buffer.memory` (32 MB) đầy. Thiết kế lại: giảm `max.block.ms` (ví dụ 1–2 s), đặt `delivery.timeout.ms` hợp lý, không gọi Kafka trực tiếp trên request path quan trọng mà ghi vào outbox trong DB, và có circuit breaker.

### Message lớn (ví dụ file 50 MB)

Kafka mặc định giới hạn khoảng 1 MB (`max.request.size`, `message.max.bytes`). Đừng tăng giới hạn lên hàng chục MB; dùng claim-check: upload file lên S3, gửi event chứa đường dẫn và checksum.

## Mẹo trả lời / Câu hỏi nối tiếp

- Callback chạy trên sender thread; đừng làm việc nặng trong đó.
- Hỏi tiếp: producer có thread-safe không? Có, nên dùng một instance cho cả ứng dụng.
- Ý Senior: theo dõi `record-queue-time-avg`, `batch-size-avg`, `buffer-available-bytes`.
- **Hiểu lầm thường gặp:** `send()` trả về là message đã nằm trên broker. Nó chỉ mới vào buffer trong bộ nhớ.
