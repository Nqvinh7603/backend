---
title: "At-most-once, at-least-once và exactly-once nghĩa là gì?"
level: junior
access: pro
order: 130
subtopic: messaging-basics
tags: [delivery-semantics, reliability]
posts: [message-broker-va-cach-chon, rabbitmq-ack-prefetch-dlx-retry]
related: [kafka-offset-commit-strategies, idempotent-kafka-consumer, kafka-transactions-exactly-once]
quiz:
  question: "Consumer commit offset trước rồi mới xử lý, và process crash giữa lúc xử lý. Đây là ngữ nghĩa nào và hậu quả là gì?"
  options:
    - "At-least-once: message bị xử lý lặp"
    - "At-most-once: message đó bị mất"
    - "Exactly-once: Kafka giao lại đúng một lần"
    - "At-most-once: message bị xử lý lặp"
  answer: 1
  why: "Commit trước rồi xử lý là at-most-once: offset đã qua nên sau crash không ai xử lý lại. Xử lý trước rồi commit mới là at-least-once, crash thì lặp."
  wrong:
    - "At-least-once là xử lý xong mới commit. Ở đây commit trước, nên sau crash message không được giao lại."
    - "Offset đã commit thì Kafka không giao lại. Exactly-once cần transaction hoặc consumer idempotent, không tự có."
    - "Tên đúng, hậu quả sai. At-most-once nghĩa là tối đa một lần, nên message chỉ có thể mất chứ không lặp."
---

## Trả lời ngắn

At-most-once có thể mất message, at-least-once có thể lặp. Exactly-once là như thể mỗi message chỉ xử lý một lần. Nên chọn at-least-once và consumer idempotent, tức xử lý lặp vẫn ra cùng kết quả.

```mermaid
flowchart TD
  A["Commit trước, xử lý sau"] -->|"crash giữa chừng"| M["At-most-once: mất"]
  B["Xử lý trước, commit sau"] -->|"crash giữa chừng"| L["At-least-once: lặp"]
  L --> I["Consumer idempotent"]
  I --> E["Hiệu quả như exactly-once"]
```

**3 ý phải nói:**

1. Thứ tự commit quyết định mất hay lặp.
2. Mặc định at-least-once + idempotent.
3. Exactly-once cần offset chung transaction.

## 1. Thứ tự commit quyết định mất hay lặp message

```java
consumer.commitSync();   // at-most-once: crash ở dòng dưới là mất
process(records);

process(records);        // at-least-once: crash trước commit là làm lại
consumer.commitSync();
```

Commit là báo với Kafka "tôi đọc tới đây rồi". Ở cặp trên, process chết lúc đang xử lý thì offset đã đi qua, khởi động lại không ai đọc phần dang dở nữa.

Ở cặp dưới, process chết khi chưa commit nên Kafka giao lại, và phần đã làm bị làm lần hai. Với đơn hàng hay tiền thì chọn cặp dưới: bản trùng nhận ra được nhờ id của event, còn message đã bỏ qua thì khó biết mà tìm.

## 2. Gộp kết quả và offset vào một transaction

Muốn exactly-once, kết quả và offset phải cùng được ghi hoặc cùng không. Nếu đọc và ghi đều nằm trong Kafka thì dùng Kafka transaction. Nếu kết quả nằm ở DB thì lưu offset vào cùng transaction DB đó, lúc khởi động đọc offset từ DB rồi `seek()` tới.

Email và API thanh toán nằm ngoài mọi transaction của bạn. Gọi API thì gửi kèm idempotency key để bên kia nhận ra lần gọi lặp.

## Câu hỏi nối tiếp

- **Kafka có exactly-once không?** Có, trong phạm vi Kafka. Side effect bên ngoài thì không.
- **Gọi là "exactly-once delivery" được không?** Nên nói "exactly-once processing", vì qua mạng không ai đảm bảo giao đúng một lần.
- **Bẫy:** Bật `enable.idempotence=true` rồi yên tâm là hết trùng. Nó chỉ lọc bản trùng do producer retry; consumer crash trước khi commit vẫn xử lý lại.
