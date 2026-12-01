---
title: "acks=0/1/all, retries và idempotent producer: cấu hình thế nào để Kafka không mất và không trùng message?"
level: mid
access: free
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
---

## Trả lời ngắn

Không mất message: **`acks=all`**, topic **RF=3** và **`min.insync.replicas=2`**, retry giới hạn bằng `delivery.timeout.ms`. Retry không gây trùng hay đảo thứ tự: **`enable.idempotence=true`** (mặc định từ Kafka 3.0).

```mermaid
sequenceDiagram
  participant P as Producer
  participant B as Broker
  P->>B: Gửi batch PID 7, seq 5
  B--xP: ACK mất trên mạng
  P->>B: Retry batch PID 7, seq 5
  B-->>P: Seq đã có, bỏ bản trùng, vẫn ACK
```

**3 ý phải nói:**

1. **`acks=all` + RF=3 + `min.insync.replicas=2`**, và tắt **unclean leader election**.
2. **Idempotence** (mặc định từ 3.0, in-flight ≤ 5): broker dùng **producer id + sequence number** loại bản trùng.
3. Giới hạn retry **bằng thời gian**, không bằng số lần; phía consumer **tắt auto-commit, xử lý xong mới commit, idempotent**.

## 1. Các mức `acks` khác nhau thế nào?

| acks | Mất dữ liệu khi | Latency |
|---|---|---|
| 0 | Mạng lỗi, broker chết | Thấp nhất |
| 1 | Leader chết trước khi follower kịp sao chép | Trung bình |
| all | Chỉ khi mất hết ISR (với `min.insync` ≥ 2) | Cao hơn |

`acks=all` mà `min.insync.replicas=1` thì ISR có thể co còn mỗi leader: **tương đương `acks=1`**.

## 2. Cấu hình cho dữ liệu tài chính?

```properties
acks=all
enable.idempotence=true
max.in.flight.requests.per.connection=5   # ≤ 5 vẫn giữ thứ tự khi idempotent
retries=2147483647
delivery.timeout.ms=120000
# topic: replication.factor=3, min.insync.replicas=2
# broker: unclean.leader.election.enable=false
```

**Đừng đặt `retries=3` rồi coi là an toàn**: một lần bầu leader có thể lâu hơn ba lần thử. Giới hạn bằng **thời gian** (`delivery.timeout.ms`) và xử lý lỗi cuối trong callback (ghi lại, alert, đưa vào outbox).

## 3. Idempotent producer có giới hạn gì?

Mỗi producer có **PID**; mỗi batch tới một partition mang **sequence tăng dần**; broker từ chối batch có sequence đã thấy. Giới hạn:

- **Chỉ trong một phiên producer**: restart là PID mới, trừ khi dùng `transactional.id`.
- **Chỉ trong từng partition**.
- **Không chống trùng do ứng dụng tự gọi `send()` hai lần**.

## Câu hỏi nối tiếp

- **`min.insync.replicas=2` mà chỉ còn một replica?** Producer nhận `NotEnoughReplicas`, ghi bị từ chối: chọn bền thay vì sẵn sàng.
- **`acks=all` chậm hơn bao nhiêu?** Đo p99; thường chỉ thêm vài ms trong cùng region. Mất message hay do quên một trong ba lớp: producer, topic/broker, consumer.
- **Bẫy:** "`acks=all` là ghi vào tất cả replica." Chỉ là các replica đang trong ISR.
