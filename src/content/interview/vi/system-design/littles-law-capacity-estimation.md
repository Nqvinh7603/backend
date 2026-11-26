---
title: "Little's Law là gì và bạn dùng nó để ước lượng capacity thế nào?"
level: mid
access: free
order: 60
tags: [estimation, capacity, performance]
posts: [uoc-luong-back-of-the-envelope]
related: [back-of-envelope-qps-and-downtime, slow-service-optimization-order]
---

## Trả lời ngắn

Little's Law: L = λ × W, số request đang xử lý đồng thời bằng throughput nhân thời gian xử lý trung bình. Nó cho biết cần bao nhiêu thread, connection hay instance: 1.000 QPS với latency 200 ms nghĩa là ~200 request đang chạy cùng lúc. Định luật đúng cho mọi hệ thống ổn định, không cần giả định phân phối.

## Giải thích sâu

Ứng dụng thực tế:

- **Thread pool / connection pool:** 2.000 QPS, mỗi request giữ connection DB 15 ms → cần ~30 connection đồng thời. Nếu pool chỉ có 10, request sẽ xếp hàng và latency tăng vọt.
- **Số instance:** 5.000 QPS × 100 ms = 500 request đồng thời; mỗi instance chạy ổn 100 request đồng thời → 5 instance, thêm dư 30–50% cho đỉnh và khi mất một node.
- **Kafka consumer:** 10K message/s, mỗi message xử lý 20 ms → cần 200 luồng xử lý song song; nếu xử lý tuần tự trong partition thì cần ≥ 200 partition hoặc xử lý song song trong consumer.
- **Hàng đợi:** đổi chiều, W = L / λ. 50.000 message tồn đọng, consumer xử lý 500/s → 100 giây để tiêu hết.

```text
L = λ × W
2000 req/s × 0.015 s = 30 connection
```

Giới hạn: định luật dùng giá trị trung bình trong trạng thái ổn định. Khi utilization tiến gần 100%, thời gian chờ tăng phi tuyến (lý thuyết hàng đợi), nên đừng tính pool chạy 100%; nhắm 60–70%. Với tail latency, nhân thêm theo p99 thay vì trung bình.

## Mẹo trả lời / Câu hỏi nối tiếp

- Dùng nó để giải thích vì sao latency của dependency tăng làm cạn thread pool dù QPS không đổi: W tăng thì L tăng.
- Nối tiếp: "Virtual thread có thay đổi phép tính không?" — thread không còn là nút thắt, nhưng connection DB vẫn giới hạn L.
- Ý ghi điểm: kết hợp với timeout và bulkhead để giới hạn L khi W tăng bất thường.
- **Hiểu lầm thường gặp:** tăng pool size luôn giúp. Nếu nút thắt là database, tăng L chỉ làm W tăng theo.
