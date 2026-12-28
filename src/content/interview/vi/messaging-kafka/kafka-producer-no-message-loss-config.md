---
title: "acks=0/1/all, retries và idempotent producer: cấu hình thế nào để Kafka không mất và không trùng message?"
level: mid
access: pro
order: 320
subtopic: producer
tags: [kafka, producer, acks, idempotence]
posts: [kafka-vi-sao-nhanh-va-ben, kafka-dual-write-exactly-once-va-thu-tu, cau-hinh-kafka-theo-muc-tieu]
related: [kafka-isr-high-watermark-durability, kafka-offset-commit-strategies, kafka-transactions-exactly-once]
quiz:
  question: "Producer gửi record, broker ghi xong nhưng ACK mất trên mạng nên producer retry. Với `enable.idempotence=true`, chuyện gì xảy ra?"
  options:
    - "Record bị ghi hai lần, consumer phải tự lọc"
    - "Producer báo lỗi và không gửi lại để tránh trùng"
    - "Broker ghi bản mới rồi xoá bản cũ đi"
    - "Broker thấy sequence đã có, bỏ bản trùng và vẫn ACK"
  answer: 3
  why: "Idempotent producer gắn producer id + sequence number cho mỗi batch, broker loại bản trùng khi retry. Bật mặc định từ Kafka 3.0; nó chống trùng do retry, không chống consumer xử lý lặp."
  wrong:
    - "Đó là khi tắt idempotence. Bật lên thì broker nhận ra sequence đã ghi và không ghi lần hai."
    - "Producer vẫn retry như thường. Việc chống trùng do broker làm, không phải bằng cách ngừng gửi."
    - "Log của Kafka chỉ ghi nối đuôi, broker không xoá hay thay record đã ghi. Bản gửi lại bị bỏ, bản đầu giữ nguyên."
---

## Trả lời ngắn

Để không mất message, producer đặt `acks=all`, topic có 3 bản sao với `min.insync.replicas=2`, consumer xử lý xong mới commit. Retry không tạo bản trùng nhờ `enable.idempotence=true`, bật sẵn từ Kafka 3.0.

```mermaid
flowchart TD
  P["Producer acks=all, idempotence"] --> B["Topic RF=3, min ISR=2"]
  B --> C["Consumer: xử lý xong mới commit"]
  P -->|"ACK mất, retry"| D["Broker thấy sequence cũ, bỏ bản trùng"]
```

**3 ý phải nói:**

1. Ba lớp: producer, topic, consumer.
2. Idempotence loại bản trùng khi retry.
3. Giới hạn retry bằng thời gian.

## 1. Chọn `acks` để không mất message

Với `acks=1`, leader ghi xong là trả ACK. Nếu nó chết trước khi follower kịp chép, broker lên thay không có record đó, còn producer thì tưởng đã gửi xong. `acks=all` chờ các replica trong ISR (nhóm đang theo kịp leader) có đủ record rồi mới ACK.

| `acks` | Chờ gì | Mất khi |
|---|---|---|
| 0 | không chờ | gửi lỗi mà không hay |
| 1 | leader ghi | leader chết trước khi follower chép |
| all | mọi replica trong ISR | mất hết các bản đã ghi |

## 2. Idempotent producer loại bản trùng khi retry

Broker đã ghi batch nhưng ACK không về tới nơi, producer đành gửi lại. Mỗi batch mang producer id và sequence number, nên broker nhận ra số này đã ghi, bỏ bản gửi lại và vẫn trả ACK.

Cơ chế này chỉ lo phần retry của producer. Consumer crash rồi đọc lại thì vẫn xử lý lặp.

## 3. Cấu hình cho topic thanh toán

```properties
# producer
acks=all
enable.idempotence=true
# giới hạn retry bằng thời gian
delivery.timeout.ms=120000
# topic
min.insync.replicas=2
unclean.leader.election.enable=false
```

Sau 120 giây chưa gửi được thì producer báo lỗi qua callback hoặc `Future`. Code phải bắt lỗi đó, bỏ qua là mất message mà không ai biết.

## Câu hỏi nối tiếp

- **ISR chỉ còn một replica thì sao?** Producer nhận `NotEnoughReplicas`. Topic tạm ngừng nhận ghi để đổi lấy độ bền.
- **`acks=all` chậm hơn bao nhiêu?** Thường thêm vài ms trong cùng region, nên đo p99 trên hệ thống của bạn.
- **Bẫy:** Đặt `acks=all` mà quên `min.insync.replicas`. Mặc định là 1, nên khi ISR chỉ còn leader thì ACK vẫn về, và leader chết là mất.
