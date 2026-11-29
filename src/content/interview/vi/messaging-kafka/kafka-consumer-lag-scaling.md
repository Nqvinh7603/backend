---
title: "Consumer lag là gì, đo thế nào, và khi lag tăng bạn có thêm consumer ngay không?"
level: mid
access: pro
order: 440
subtopic: consumer
tags: [kafka, consumer-lag, monitoring]
posts: [kafka-so-partition-lag-va-tac-vu-dai, cau-hinh-kafka-theo-muc-tieu]
related: [kafka-partition-count-sizing, kafka-consumer-liveness-max-poll, kafka-message-key-partitioning]
---

## Trả lời ngắn

**Lag** của một partition = **log end offset − offset đã commit** của group; tổng lag là tổng các partition. Đo bằng `kafka-consumer-groups --describe`, Burrow, hoặc metric `records-lag-max`; nên **quy ra thời gian** vì 10K message có thể là 1 giây hay 1 giờ. Lag tăng thì **đừng thêm consumer ngay**: tìm nguyên nhân trước, vì thêm consumer chỉ giúp khi còn ít hơn số partition và tải phân bố đều.

## 1. Chẩn đoán trước khi scale thế nào?

1. **Lag đều hay dồn vài partition?** Dồn một partition là hot key hoặc một consumer có vấn đề: thêm consumer không giúp.
2. **Consumer có rebalance liên tục** (quá `max.poll.interval.ms`)?
3. **Thời gian xử lý mỗi record tăng?** Thường do downstream chậm (DB, API ngoài): thêm consumer còn đè thêm downstream.
4. **Lưu lượng vào tăng thật** (flash sale)? Lúc đó mới scale, trong giới hạn số partition.
5. **Có poison pill** làm một partition đứng yên?

## 2. Một merchant chiếm 40% lưu lượng thì sao?

Partition của merchant đó lag mãi vì **chỉ một consumer đọc được nó**.

| Hướng | Đánh đổi |
|---|---|
| Đổi key nhỏ hơn (`orderId` thay `merchantId`) | Mất thứ tự theo merchant |
| Salt key (`merchantId#0..7`) | Thứ tự chỉ còn trong từng salt |
| Tách merchant lớn sang topic riêng nhiều partition | Thêm topic phải vận hành |
| Song song bên trong consumer theo key con (parallel consumer) | Consumer phức tạp hơn |

## 3. Theo dõi cluster bằng gì?

- **Lag theo group**, cả theo thời gian.
- **Under-replicated / offline partitions**, ISR shrink/expand.
- **Latency p99** produce/fetch, disk, network.
- **Controller active count**, **số lần rebalance**.

## Tóm tắt

- Lag = log end offset − committed offset; quy ra giây.
- Chẩn đoán trước: phân bố, rebalance, downstream, lưu lượng, poison pill.
- Hot partition: đổi key, salt, tách topic, song song theo key con.
- Số consumer tối đa = số partition.

## Câu hỏi nối tiếp

- **Alert lag thế nào?** Theo xu hướng tăng liên tục, không theo một ngưỡng tuyệt đối. Autoscale theo lag (KEDA) nhưng chặn trên bằng số partition và sức chịu downstream.
- **Lag bằng 0 có phải tốt?** Chưa chắc: consumer có thể commit mà không xử lý thật (auto-commit với xử lý async).
- **Bẫy:** "Lag tăng là thiếu consumer." Rất thường là downstream chậm hoặc phân bố lệch.
