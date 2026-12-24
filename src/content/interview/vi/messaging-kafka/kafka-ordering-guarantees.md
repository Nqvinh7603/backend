---
title: "Kafka đảm bảo thứ tự message ở mức nào, và làm sao để event của một đơn hàng được xử lý đúng thứ tự từ đầu tới cuối?"
level: mid
access: pro
order: 440
subtopic: consumer
tags: [kafka, ordering]
posts: [kafka-dual-write-exactly-once-va-thu-tu, kafka-vi-sao-nhanh-va-ben]
related: [kafka-message-key-partitioning, kafka-producer-no-message-loss-config, kafka-poison-pill-retry-dlq]
quiz:
  question: "Event `Created`, `Paid`, `Shipped` của một đơn phải đúng thứ tự. Producer đang gửi không key vào topic 10 partition. Cách sửa cốt lõi là gì?"
  options:
    - "Dùng `orderId` làm key để mọi event của đơn vào cùng partition"
    - "Thêm consumer để xử lý kịp trước khi event bị lệch"
    - "Bật `acks=all` để Kafka giữ thứ tự trên toàn topic"
    - "Giảm `linger.ms` về 0 để gửi ngay đúng thứ tự"
  answer: 0
  why: "Kafka chỉ giữ thứ tự trong một partition; không key thì event của một đơn rải ra nhiều partition. `acks=all` là độ bền, Kafka không có thứ tự trên toàn topic."
  wrong:
    - "Tốc độ xử lý không phải vấn đề. Nhiều consumer đọc song song các partition càng dễ làm event của một đơn lệch nhau."
    - "`acks=all` là về độ bền. Kafka không có thứ tự trên toàn topic, chỉ trong từng partition."
    - "`linger.ms` chỉ là thời gian chờ gom batch. Gửi sớm hơn thì event vẫn rải ra nhiều partition."
---

## Trả lời ngắn

Kafka **chỉ giữ thứ tự trong một partition**. Muốn event của một đơn đúng thứ tự: dùng **`orderId` làm key**, bật **idempotent producer**, và consumer **không xử lý song song các record cùng key**.

```mermaid
flowchart TD
  P["Producer, key = orderId"] --> K["Cùng partition"]
  K --> C["Consumer: song song theo key"]
  C --> D["Đích kiểm version"]
```

**3 ý phải nói:**

1. Thứ tự chỉ có trong partition.
2. Key là entity cần thứ tự.
3. Version ở đích là lớp cuối.

## 1. Thứ tự vỡ ở những chặng nào?

Giống gửi ba lá thư cho cùng một người qua ba bưu cục khác nhau: lá gửi sau có thể tới trước. Gửi cùng một bưu cục thì đúng thứ tự.

- **Producer**: không key thì `Created`, `Paid`, `Shipped` rải ra nhiều partition.
- **Retry**: không idempotent thì batch gửi lại có thể chen sau batch mới.
- **Consumer**: xử lý song song bằng thread pool làm đảo thứ tự.

## 2. Muốn song song mà vẫn giữ thứ tự theo key?

- Chia việc theo **hash của key** vào các hàng đợi nội bộ: cùng key cùng một thread.
- Hoặc dùng thư viện có sẵn (Confluent Parallel Consumer, chế độ theo key).

## 3. Lớp phòng thủ cuối ở đâu?

Đích lưu **version**: bỏ event có version nhỏ hơn hoặc bằng bản đã ghi. Retry topic, replay hay lỗi hạ tầng có làm đảo thứ tự thì dữ liệu vẫn đúng.

## Câu hỏi nối tiếp

- **Có thứ tự toàn cục không?** Chỉ khi topic có một partition, đổi lại mất song song; hiếm khi thật sự cần.
- **Retry topic có phá thứ tự không?** Có: record lỗi đi đường vòng trong khi record sau cùng key đi tiếp.
- **Bẫy:** "Một topic Kafka có thứ tự." Chỉ từng partition có thứ tự.
