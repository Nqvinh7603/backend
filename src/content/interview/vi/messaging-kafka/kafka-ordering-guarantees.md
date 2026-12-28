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

Kafka chỉ giữ thứ tự trong một partition. Để event của một đơn đi đúng thứ tự, dùng `orderId` làm key, bật idempotent producer, và consumer không xử lý song song record cùng key.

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

## 1. Log in ra `Shipped` trước `Paid`

Đi ngược từ consumer về producer, có ba chỗ làm đảo được:

1. Consumer đẩy record vào thread pool. `Paid` gặp thread chậm, `Shipped` xong trước.
2. Producer tắt idempotence và có nhiều batch đang gửi cùng lúc. Batch đầu lỗi, gửi lại thì rơi vào sau batch thứ hai.
3. Record không có key. Ba event nằm ở ba partition, consumer nào đọc nhanh thì xong trước.

Sửa chỗ thứ ba trước, bằng cách gửi với key `orderId`. Event đã rải ra nhiều partition thì phía sau khó xếp lại, thêm consumer hay `acks=all` đều không giúp.

## 2. Vẫn chạy nhiều thread, miễn cùng đơn cùng thread

Tạo sẵn vài hàng đợi trong consumer, mỗi hàng một thread, rồi chọn hàng theo hash của `orderId`. Hai đơn khác nhau chạy song song, còn event của một đơn luôn xếp sau nhau. Confluent Parallel Consumer có sẵn chế độ này.

Retry topic hoặc đọc lại vẫn có thể đưa event cũ tới muộn, nên mỗi event mang version tăng dần và câu SQL tự kiểm:

```sql
UPDATE orders SET status = 'PAID', version = 2
WHERE id = 7 AND version < 2;
```

Đơn đã ở version 3 (`Shipped`) thì câu này sửa 0 dòng, trạng thái không bị kéo lùi.

## Câu hỏi nối tiếp

- **Có thứ tự toàn cục không?** Chỉ khi topic có một partition, và khi đó mất song song. Hiếm khi thật sự cần.
- **Retry topic có phá thứ tự không?** Có. Record lỗi đi đường vòng, record sau cùng key vẫn đi tiếp.
- **Bẫy:** Trả lời rằng cả topic có thứ tự. Chạy thử với một partition thì đúng, lên prod nhiều partition mới thấy event lệch.
