---
title: "Consumer group trong Kafka hoạt động thế nào và khi nào xảy ra rebalance?"
level: junior
access: free
order: 230
subtopic: kafka-core
tags: [kafka, consumer-group, rebalance]
posts: [kafka-consumer-group-rebalance-va-liveness, kafka-vi-sao-nhanh-va-ben, cau-hinh-kafka-theo-muc-tieu]
related: [kafka-rebalance-protocols, kafka-consumer-liveness-max-poll, queue-vs-pubsub-push-pull]
---

## Trả lời ngắn

Các consumer **cùng `group.id`** chia nhau partition: **mỗi partition chỉ giao cho một consumer** trong group tại một thời điểm, nên số consumer hoạt động **tối đa bằng số partition**. **Group coordinator** trên broker theo dõi thành viên. **Rebalance** xảy ra khi consumer vào/ra group, bị coi là chết (mất heartbeat hoặc quá `max.poll.interval.ms`), hoặc topic đổi số partition, hoặc subscription pattern khớp topic mới.

## 1. Phân chia partition trông thế nào?

```text
topic orders (6 partition), group billing
  consumer A: p0, p1
  consumer B: p2, p3
  consumer C: p4, p5
  consumer D: (rảnh, chờ thay thế)
```

- **Hai consumer cùng group không đọc cùng partition**: đó là cách Kafka giữ thứ tự trong partition.
- **Group khác nhau đọc độc lập**, mỗi group có offset riêng.
- **Consumer thứ 7** với 6 partition ngồi không: thêm quá số partition không tăng throughput.

## 2. Hai service dùng chung `group.id` thì sao?

**Lỗi hay gặp.** Service email và service analytics cùng group thì **mỗi message chỉ tới một trong hai**: mỗi bên mất khoảng một nửa dữ liệu. Subscribe topic khác nhau trong cùng group thì rebalance của bên này vẫn làm bên kia dừng.

Quy ước: **một ứng dụng logic = một `group.id` riêng**.

## 3. Rebalance tốn gì?

| Giao thức | Hành vi |
|---|---|
| Eager (cũ) | Mọi consumer nhả hết partition, dừng xử lý, nhận lại phân công: "stop-the-world" vài giây tới vài chục giây |
| Cooperative / KIP-848 | Chỉ di chuyển partition cần thiết |

Rebalance cũng là lúc **dễ xử lý trùng** nếu offset chưa commit.

## Tóm tắt

- Cùng group: chia partition, mỗi partition một consumer.
- Số consumer hữu ích ≤ số partition.
- Group khác nhau đọc độc lập.
- Mỗi ứng dụng một `group.id`.
- Rebalance: eager dừng cả group; cooperative/KIP-848 chỉ dời phần cần.

## Câu hỏi nối tiếp

- **Giảm rebalance khi deploy?** `group.instance.id` (static membership) + `session.timeout.ms` đủ lớn, cooperative assignor.
- **Theo dõi gì?** Số lần rebalance như một metric; rebalance liên tục là triệu chứng consumer xử lý quá chậm.
- **Bẫy:** "Thêm consumer luôn tăng tốc." Bị giới hạn bởi số partition.
