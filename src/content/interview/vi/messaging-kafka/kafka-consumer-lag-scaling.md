---
title: "Consumer lag là gì, đo thế nào, và khi lag tăng bạn có thêm consumer ngay không?"
level: mid
access: pro
order: 440
subtopic: consumer
tags: [kafka, consumer-lag, monitoring]
posts: [kafka-so-partition-lag-va-tac-vu-dai, cau-hinh-kafka-theo-muc-tieu]
related: [kafka-partition-count-sizing, kafka-consumer-liveness-max-poll, kafka-message-key-partitioning]
quiz:
  question: "Lag tăng dần. Topic 12 partition, đang chạy 12 consumer, và lag dồn gần hết vào một partition. Việc đầu tiên nên làm là gì?"
  options:
    - "Thêm 12 consumer để gấp đôi tốc độ xử lý"
    - "Tăng lên 24 partition rồi thêm consumer"
    - "Coi là hot partition: xem phân bố key, đổi key hoặc salt"
    - "Tăng `max.poll.records` để mỗi lần kéo nhiều hơn"
  answer: 2
  why: "Consumer đã bằng số partition và lag dồn vào một chỗ, nên thêm consumer hay partition không chia được tải của một key nóng. Phải chẩn đoán phân bố trước, rồi xử lý key."
---

## Trả lời ngắn

**Lag** = **log end offset − offset đã commit**, cộng qua các partition, và nên **quy ra thời gian**. Lag tăng thì **chẩn đoán trước rồi mới scale**: thêm consumer chỉ giúp khi còn ít hơn số partition và tải chia đều.

```mermaid
flowchart TD
  L["Lag tăng"] --> D{"Dồn vài partition?"}
  D -->|"Có"| H["Hot key: đổi key, salt"]
  D -->|"Không"| S{"Xử lý chậm, rebalance?"}
  S -->|"Có"| F["Sửa nguyên nhân trước"]
  S -->|"Không, tải tăng thật"| G["Thêm consumer ≤ số partition"]
```

**3 ý phải nói:**

1. **Lag = log end offset − committed offset**; đo bằng `kafka-consumer-groups`, Burrow, `records-lag-max`, và **quy ra giây**.
2. **Chẩn đoán trước khi scale**: phân bố lag, rebalance, downstream chậm, lưu lượng tăng thật, poison pill.
3. Số consumer hữu ích **tối đa = số partition**; **hot partition** thì đổi key, salt, tách topic.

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

## Câu hỏi nối tiếp

- **Alert lag thế nào?** Theo xu hướng tăng liên tục, không theo một ngưỡng tuyệt đối. Autoscale theo lag (KEDA) nhưng chặn trên bằng số partition và sức chịu downstream.
- **Lag bằng 0 có phải tốt?** Chưa chắc: consumer có thể commit mà không xử lý thật (auto-commit với xử lý async).
- **Bẫy:** "Lag tăng là thiếu consumer." Rất thường là downstream chậm hoặc phân bố lệch.
