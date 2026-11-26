---
title: "Vì sao đo latency bằng p99 thay vì trung bình?"
level: junior
access: free
order: 90
tags: [performance, latency, observability]
posts: [nguyen-tac-scalability-performance-availability, performance-test-load-stress-soak]
related: [slow-service-optimization-order, littles-law-capacity-estimation]
---

## Trả lời ngắn

Trung bình che mất nhóm request chậm: 99 request 10 ms và 1 request 5 s cho trung bình ~60 ms trông ổn, nhưng cứ 100 người thì một người chờ 5 giây. p99 là ngưỡng mà 99% request nhanh hơn, phản ánh trải nghiệm của nhóm người dùng tệ nhất. SLO thường đặt theo p95/p99 cùng throughput.

## Giải thích sâu

Phân phối latency thường lệch phải (long tail) do GC pause, cache miss, lock contention, retry, noisy neighbor. Trung bình bị kéo bởi vài giá trị lớn nhưng vẫn không cho biết bao nhiêu người bị ảnh hưởng.

Tail latency khuếch đại khi fan-out: một trang gọi song song 100 service, mỗi service p99 = 1 s, thì xác suất ít nhất một lời gọi chậm là 1 − 0,99¹⁰⁰ ≈ 63%. Nghĩa là p99 của từng service trở thành p50 của trang. Vì vậy hệ thống lớn quan tâm cả p99,9.

Cách đo đúng:

- Dùng histogram (Micrometer + Prometheus `histogram_quantile`), không tính trung bình của percentile giữa các instance, vì percentile không cộng gộp được.
- Đo phía client cả thời gian xếp hàng, không chỉ thời gian xử lý trong server (coordinated omission).
- Đặt SLO dạng "p99 < 300 ms ở 1.000 RPS, đo trong cửa sổ 5 phút".

Giảm tail: timeout hợp lý, hedged request (gửi bản thứ hai sau p95), tránh GC pause dài (G1/ZGC), giới hạn hàng đợi, tách workload chậm khỏi workload nhanh.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nêu ví dụ fan-out để giải thích vì sao p99 quan trọng với microservices.
- Nối tiếp: "Percentile tính trên client hay server?" — cả hai, client phản ánh trải nghiệm thật.
- Ý ghi điểm: luôn đi kèm throughput; p99 ở 10 RPS và ở 10K RPS là hai câu chuyện khác.
- **Hiểu lầm thường gặp:** lấy trung bình p99 của 10 pod ra p99 toàn hệ thống. Phải gộp histogram rồi mới tính percentile.
