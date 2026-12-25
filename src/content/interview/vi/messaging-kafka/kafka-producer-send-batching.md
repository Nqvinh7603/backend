---
title: "KafkaProducer.send() hoạt động thế nào bên trong: bất đồng bộ, batching, linger.ms, nén và timeout?"
level: mid
access: pro
order: 310
subtopic: producer
tier: extended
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
  wrong:
    - "`send()` bất đồng bộ: bỏ record vào buffer rồi trả `Future` ngay. Chờ ACK chỉ xảy ra khi tự gọi `get()`."
    - "`linger.ms` chỉ là vài ms chờ gom batch, và nó chạy ở thread nền nên không chặn thread gọi."
    - "Sender là một thread nền riêng. Thread gọi bị chặn ở bước lấy metadata, trước khi record vào buffer."
---

## Trả lời ngắn

`send()` **bất đồng bộ**: bỏ record vào **buffer** rồi trả `Future` ngay; **thread nền** gửi theo batch. Nhưng nó vẫn **chặn tới `max.block.ms`** (60 giây) khi chờ metadata hay buffer đầy.

```mermaid
flowchart TD
  S["send()"] --> A["Buffer theo partition"]
  A -->|"đầy batch.size hoặc hết linger.ms"| T["Sender thread gửi batch"]
  T --> B["Broker"]
  S -->|"chưa có metadata, buffer đầy"| W["Chặn tới max.block.ms"]
```

**3 ý phải nói:**

1. Trả về chưa là đã lên broker.
2. Linger, batch, nén cho throughput.
3. Cluster lỗi thì `send()` có thể treo.

## 1. Gọi `send()` đúng cách?

Giống bỏ thư vào hộp ở bưu cục: bỏ xong chưa có nghĩa thư đã tới. Muốn biết thì chờ biên nhận.

```java
template.send("orders", orderId, event)
        .whenComplete((res, ex) -> { if (ex != null) log.error("gửi lỗi", ex); });
```

Producer thread-safe: dùng **một instance** cho cả ứng dụng.

## 2. `linger.ms` và `batch.size` tác động ra sao?

- `linger.ms` vài ms cho producer chờ gom thêm record; mặc định 5 ms từ Kafka 4.0, trước đó là 0.
- Batch lớn + nén (`lz4`, `zstd`): throughput cao, đổi lấy vài ms độ trễ.

## 3. Cluster lỗi làm `send()` treo 60 giây?

- Thread gọi chặn tới `max.block.ms` khi chưa có metadata hoặc buffer đầy.
- Giảm `max.block.ms` cho API cần phản hồi nhanh, hoặc ghi **outbox** trong DB rồi publish sau.

Message rất lớn (file 50 MB): lưu file ở object storage, gửi **đường dẫn** qua Kafka (claim-check).

## Câu hỏi nối tiếp

- **Metric nào cần xem?** `record-queue-time-avg`, `batch-size-avg`, `buffer-available-bytes`.
- **`linger.ms=0` có làm nhanh hơn?** Từng message đi sớm hơn, nhưng batch nhỏ làm tổng throughput giảm.
- **Bẫy:** "`send()` trả về là message đã nằm trên broker." Nó mới vào buffer trong bộ nhớ.
