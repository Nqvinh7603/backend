---
title: "acks=0/1/all, retries và idempotent producer: cấu hình thế nào để Kafka không mất và không trùng message?"
level: mid
access: free
order: 110
tags: [kafka, producer, acks, idempotence]
posts: [kafka-vi-sao-nhanh-va-ben, kafka-dual-write-exactly-once-va-thu-tu, cau-hinh-kafka-theo-muc-tieu]
related: [kafka-isr-high-watermark-durability, kafka-offset-commit-strategies, kafka-transactions-exactly-once]
---

## Trả lời ngắn

`acks=0` không chờ xác nhận, `acks=1` chờ leader ghi, `acks=all` chờ mọi replica trong ISR ghi. Để không mất message: `acks=all`, topic `replication.factor=3` và `min.insync.replicas=2`, retry để mặc định (gần như vô hạn) và giới hạn bằng `delivery.timeout.ms`. Để retry không gây trùng hay đảo thứ tự: `enable.idempotence=true` (mặc định từ Kafka 3.0), broker dùng producer id và sequence number để loại bản trùng.

## Giải thích sâu

### acks

| acks | Mất dữ liệu khi | Latency |
|---|---|---|
| 0 | Mạng lỗi, broker chết | Thấp nhất |
| 1 | Leader chết trước khi follower kịp sao chép | Trung bình |
| all | Chỉ khi mất hết ISR (với min.insync ≥ 2) | Cao hơn |

`acks=all` mà `min.insync.replicas=1` thì ISR có thể co còn mỗi leader, và nó tương đương `acks=1`.

### Cấu hình cho dữ liệu tài chính

```properties
acks=all
enable.idempotence=true
max.in.flight.requests.per.connection=5   # ≤5 vẫn giữ thứ tự khi idempotent
retries=2147483647
delivery.timeout.ms=120000
# topic: replication.factor=3, min.insync.replicas=2
# broker: unclean.leader.election.enable=false
```

Không đặt `retries=3` rồi coi là an toàn: thời gian một leader election có thể vượt quá ba lần thử. Hãy giới hạn bằng thời gian (`delivery.timeout.ms`) và xử lý lỗi cuối cùng trong callback (ghi lại, alert, đưa vào outbox).

### Idempotent producer và giới hạn

Mỗi producer có PID; mỗi batch tới một partition mang sequence tăng dần; broker từ chối batch có sequence đã thấy. Giới hạn: chỉ trong một phiên producer (restart thì có PID mới, trừ khi dùng `transactional.id`), chỉ trong từng partition, và không chống được trùng do ứng dụng tự gọi `send()` hai lần.

Phía consumer cũng phải đúng: tắt auto-commit, xử lý xong mới commit, consumer idempotent.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nêu cả ba lớp: producer, topic/broker, consumer. Mất message thường do lớp bị quên.
- Hỏi tiếp: `min.insync.replicas=2` mà còn một replica thì sao? Producer nhận `NotEnoughReplicas`, ghi bị từ chối: chọn bền thay vì sẵn sàng.
- Ý Senior: đo latency p99 khi chuyển sang `acks=all`, thường chỉ tăng vài ms trong cùng region.
- **Hiểu lầm thường gặp:** `acks=all` nghĩa là ghi vào tất cả replica. Nó chỉ là các replica đang trong ISR.
