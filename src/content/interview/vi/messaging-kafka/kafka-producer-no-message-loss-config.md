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

Không mất message cần ba lớp: producer **`acks=all`**, topic **RF=3 + `min.insync.replicas=2`**, consumer **xử lý xong mới commit**. Retry không gây trùng nhờ **`enable.idempotence=true`** (mặc định từ Kafka 3.0).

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

## 1. Các mức `acks` khác nhau thế nào?

Giống gửi thư bảo đảm: `acks=0` là bỏ thùng thư rồi đi, `acks=1` là bưu cục nhận, `acks=all` là bưu cục đã sao lưu xong mới ký nhận.

| `acks` | Chờ gì | Rủi ro |
|---|---|---|
| 0 | không chờ | mất bất kỳ lúc nào |
| 1 | leader ghi | leader chết trước khi follower chép |
| all | mọi replica trong ISR | an toàn nhất |

## 2. Idempotent producer chống trùng thế nào?

Broker ghi xong nhưng ACK mất trên mạng, producer gửi lại. Mỗi batch mang **producer id + sequence number**; broker thấy sequence đã có thì **bỏ bản trùng và vẫn ACK**.

Nó chỉ chống trùng do producer retry, không chống consumer xử lý lặp.

## 3. Cấu hình cho dữ liệu tài chính?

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

## Câu hỏi nối tiếp

- **Chỉ còn một replica thì sao?** Producer nhận `NotEnoughReplicas`: chọn bền thay vì sẵn sàng.
- **`acks=all` chậm hơn bao nhiêu?** Thường thêm vài ms trong cùng region; đo p99.
- **Bẫy:** "`acks=all` là ghi vào tất cả replica." Chỉ là các replica đang trong ISR.
