---
title: "Consumer group trong Kafka hoạt động thế nào và khi nào xảy ra rebalance?"
level: junior
access: free
order: 70
tags: [kafka, consumer-group, rebalance]
posts: [kafka-consumer-group-rebalance-va-liveness, kafka-vi-sao-nhanh-va-ben, cau-hinh-kafka-theo-muc-tieu]
related: [kafka-rebalance-protocols, kafka-consumer-liveness-max-poll, queue-vs-pubsub-push-pull]
---

## Trả lời ngắn

Các consumer cùng `group.id` chia nhau partition của topic: mỗi partition chỉ được giao cho một consumer trong group tại một thời điểm, nên số consumer hoạt động tối đa bằng số partition. Group coordinator trên broker theo dõi thành viên; rebalance xảy ra khi consumer vào/ra group, consumer bị coi là chết (mất heartbeat hoặc quá `max.poll.interval.ms`), hoặc topic thay đổi số partition hay subscription pattern khớp topic mới.

## Giải thích sâu

```text
topic orders (6 partition), group billing
  consumer A: p0, p1
  consumer B: p2, p3
  consumer C: p4, p5
  consumer D: (rảnh, chờ thay thế)
```

- Hai consumer cùng group không bao giờ đọc cùng một partition; đó là cách Kafka giữ thứ tự trong partition.
- Các group khác nhau đọc độc lập, mỗi group có offset riêng.
- Consumer thứ 7 với 6 partition sẽ ngồi không, nên thêm consumer quá số partition không tăng throughput.

### Hai service khác nhau dùng chung `group.id`

Đây là lỗi hay gặp: service email và service analytics cùng group thì mỗi message chỉ tới một trong hai, mỗi bên mất khoảng một nửa dữ liệu. Nếu chúng subscribe topic khác nhau trong cùng group, rebalance của bên này vẫn làm bên kia dừng. Quy ước: một ứng dụng logic = một `group.id` riêng.

### Rebalance tốn gì

Với giao thức eager cũ, mọi consumer nhả hết partition, dừng xử lý, rồi nhận lại phân công: "stop-the-world" vài giây đến vài chục giây. Cooperative rebalancing và giao thức mới KIP-848 chỉ di chuyển các partition cần thiết. Rebalance cũng là lúc dễ xử lý trùng nếu offset chưa commit.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: làm sao giảm rebalance khi deploy? `group.instance.id` (static membership) + `session.timeout.ms` đủ lớn, cooperative assignor.
- Ý Senior: theo dõi số lần rebalance như một metric; rebalance liên tục là triệu chứng consumer xử lý quá chậm.
- **Hiểu lầm thường gặp:** thêm consumer luôn tăng tốc. Bị giới hạn bởi số partition.
