---
title: "Bạn chọn số partition cho một topic mới thế nào, và có nên tạo thật nhiều partition cho chắc không?"
level: senior
access: pro
order: 220
tags: [kafka, partitions, capacity-planning]
posts: [cau-hinh-kafka-theo-muc-tieu, kafka-so-partition-lag-va-tac-vu-dai]
related: [kafka-message-key-partitioning, kafka-consumer-lag-scaling, kafka-isr-high-watermark-durability]
---

## Trả lời ngắn

Tính từ throughput mục tiêu: số partition ≥ max(throughput / throughput một partition phía producer, throughput / throughput một consumer xử lý được), rồi nhân hệ số dự phòng tăng trưởng 2–3 năm, vì tăng sau này sẽ phá thứ tự theo key. Không nên tạo thật nhiều: mỗi partition tốn file handle, bộ nhớ, thời gian failover và làm rebalance, end-to-end latency tệ hơn. Thực tế thường là 6–60 partition cho phần lớn topic nghiệp vụ.

## Giải thích sâu

### Ví dụ: topic thanh toán mới

- Đỉnh hiện tại 3.000 msg/s, dự kiến ×3 trong 2 năm: 9.000 msg/s.
- Một consumer (gọi DB, ~5 ms/record, xử lý tuần tự) đạt khoảng 200 msg/s → cần 45 consumer song song.
- Một partition ghi dễ đạt vài MB/s, không phải nút thắt ở đây.
- Chọn 48 hoặc 60 (chia hết cho nhiều số, dễ phân đều cho 6, 12, 24 consumer).
- Key = `paymentId` hoặc `accountId` tuỳ đơn vị cần thứ tự; kiểm tra phân bố key không lệch.
- RF=3, `min.insync.replicas=2`.

Nếu muốn ít partition hơn, hãy tăng song song bên trong consumer theo key (parallel consumer) thay vì tăng partition.

### Cái giá của quá nhiều partition

- Mỗi partition × RF là các replica có segment, index, file handle trên broker.
- Failover broker phải bầu leader cho mọi partition của nó; KRaft (từ Kafka 4.0 là chế độ duy nhất) nhanh hơn chế độ ZooKeeper cũ nhiều nhưng vẫn tỉ lệ.
- Producer chia batch theo partition: càng nhiều partition, batch càng nhỏ, nén kém, memory buffer tăng.
- Rebalance và assignment lớn hơn; consumer giữ nhiều fetch session.
- Hướng dẫn chung: vài nghìn partition (tính cả replica) mỗi broker là thoải mái; KRaft cho phép cluster tới hàng trăm nghìn hoặc triệu partition, nhưng đó là giới hạn chứ không phải mục tiêu.

## Mẹo trả lời / Câu hỏi nối tiếp

- Đưa ra phép tính cụ thể, không đưa con số cảm tính.
- Hỏi tiếp: số consumer nhiều hơn partition thì sao? Phần dư ngồi không.
- Ý Senior: đo throughput một consumer thật bằng load test trước khi chốt.
- **Hiểu lầm thường gặp:** nhiều partition hơn luôn nhanh hơn. Sau một ngưỡng, latency và chi phí vận hành tăng nhanh hơn throughput.
