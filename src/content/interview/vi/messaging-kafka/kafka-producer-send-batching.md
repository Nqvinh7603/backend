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

`send()` bỏ record vào buffer rồi trả `Future`, thread nền gửi đi theo batch. Nó vẫn có thể chặn tới `max.block.ms` (60 giây) khi thiếu metadata hoặc buffer đầy.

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

## 1. `send()` trả `Future` trước khi broker nhận record

Event `OrderCreated` được serialize, chọn partition theo `orderId`, rồi nằm chờ trong buffer của partition đó. Tới đây `send()` đã trả về, còn broker chưa nhận được gì. Muốn biết kết quả thì gắn callback:

```java
template.send("orders", orderId, event)
        .whenComplete((res, ex) -> { if (ex != null) log.error("gửi lỗi", ex); });
```

Producer tự retry khi gặp lỗi tạm thời. Quá `delivery.timeout.ms` (mặc định 2 phút) mà chưa gửi được thì callback nhận lỗi. Producer thread-safe, cả ứng dụng dùng chung một instance.

## 2. `linger.ms` và `batch.size` quyết định lúc gửi batch

Sender thread gửi batch khi nó đạt `batch.size` hoặc đã chờ hết `linger.ms`, điều kiện nào tới trước thì theo. `linger.ms` mặc định 5 ms từ Kafka 4.0, trước đó là 0. Cần throughput thì tăng cả hai và bật nén `lz4` hoặc `zstd`, vì batch lớn nén tốt hơn. Đổi lại mỗi message chờ thêm vài ms.

## 3. `max.block.ms` giữ thread gọi khi cluster lỗi

Mất kết nối tới cluster, producer chưa lấy được metadata nên `send()` đứng chờ ngay trên thread đang xử lý request, tối đa 60 giây. Buffer đầy cũng vậy.

API cần trả lời nhanh thì giảm `max.block.ms`. Nếu không được mất event, ghi nó vào bảng outbox cùng transaction với đơn hàng rồi publish sau.

## Câu hỏi nối tiếp

- **Theo dõi metric nào?** `record-queue-time-avg`, `batch-size-avg`, `buffer-available-bytes`.
- **Gửi file 50 MB qua Kafka được không?** Nên lưu file ở object storage rồi gửi đường dẫn (claim-check).
- **Bẫy:** Gọi `send()` rồi bỏ qua `Future` thì không ai biết là gửi lỗi. API báo thành công trong khi event chưa bao giờ tới broker.
