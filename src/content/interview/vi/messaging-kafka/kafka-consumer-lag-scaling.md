---
title: "Consumer lag là gì, đo thế nào, và khi lag tăng bạn có thêm consumer ngay không?"
level: mid
access: pro
order: 150
tags: [kafka, consumer-lag, monitoring]
posts: [kafka-so-partition-lag-va-tac-vu-dai, cau-hinh-kafka-theo-muc-tieu]
related: [kafka-partition-count-sizing, kafka-consumer-liveness-max-poll, kafka-message-key-partitioning]
---

## Trả lời ngắn

Lag của một partition = log end offset − offset đã commit của group; tổng lag là tổng các partition. Đo bằng `kafka-consumer-groups --describe`, Burrow, hoặc metric `records-lag-max` của consumer; nên quy ra thời gian (lag tính bằng giây) vì 10K message có thể là 1 giây hay 1 giờ. Lag tăng thì đừng thêm consumer ngay: trước hết tìm nguyên nhân, vì thêm consumer chỉ giúp khi số consumer còn ít hơn số partition và tải phân bố đều.

## Giải thích sâu

### Chẩn đoán trước khi scale

1. Lag đều trên mọi partition hay dồn vào vài partition? Dồn vào một partition là hot key hoặc một consumer có vấn đề, thêm consumer không giúp.
2. Consumer có đang rebalance liên tục (quá `max.poll.interval.ms`)?
3. Thời gian xử lý mỗi record tăng? Thường do downstream chậm (DB, API ngoài). Thêm consumer lúc đó còn đè thêm downstream.
4. Lưu lượng vào tăng thật (flash sale)? Khi đó mới scale, trong giới hạn số partition.
5. Có poison pill làm một partition đứng yên?

### Hot partition: một merchant chiếm 40% lưu lượng

Partition của merchant đó lag mãi vì chỉ một consumer đọc được nó. Các hướng: đổi key sang đơn vị nhỏ hơn (orderId thay vì merchantId) nếu không cần thứ tự theo merchant; salt key (`merchantId#0..7`); tách merchant lớn sang topic riêng với nhiều partition; hoặc tăng song song bên trong consumer theo key con (parallel consumer).

### Theo dõi cluster

Các chỉ số nên có: lag theo group (cả theo thời gian), under-replicated partitions, offline partitions, ISR shrink/expand, request latency p99 produce/fetch, disk usage, network, controller active count, số lần rebalance.

## Mẹo trả lời / Câu hỏi nối tiếp

- Alert theo xu hướng lag tăng liên tục, không phải theo một ngưỡng tuyệt đối.
- Ý Senior: autoscale consumer theo lag (KEDA) nhưng số consumer tối đa bằng số partition và sức chịu của downstream.
- Hỏi tiếp: lag bằng 0 có phải tốt? Có thể consumer đang commit mà không xử lý thật (auto-commit với xử lý async).
- **Hiểu lầm thường gặp:** lag tăng là do thiếu consumer. Rất thường là do downstream chậm hoặc phân bố lệch.
