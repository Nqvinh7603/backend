---
title: "Vì sao đo latency bằng p99 thay vì trung bình?"
level: junior
access: free
order: 320
subtopic: scale-reliability
tags: [performance, latency, observability]
posts: [nguyen-tac-scalability-performance-availability, performance-test-load-stress-soak]
related: [slow-service-optimization-order, littles-law-capacity-estimation]
---

## Trả lời ngắn

**Trung bình che mất nhóm request chậm**: 99 request 10 ms và 1 request 5 s cho trung bình ~60 ms trông ổn, nhưng cứ 100 người thì một người chờ 5 giây. **p99** là ngưỡng mà 99% request nhanh hơn: nó phản ánh trải nghiệm của **nhóm người dùng tệ nhất**. SLO thường đặt theo p95/p99 cùng throughput.

## 1. Vì sao latency có "đuôi dài"?

Phân phối latency thường **lệch phải** (long tail) vì:

- **GC pause**, cache miss, lock contention.
- **Retry**, noisy neighbor (máy khác chung host chiếm tài nguyên).

Trung bình bị vài giá trị lớn kéo lên, nhưng vẫn không nói **bao nhiêu người** bị ảnh hưởng.

## 2. Vì sao p99 quan trọng với microservices?

```text
trang gọi song song 100 service, mỗi service p99 = 1 s
P(ít nhất 1 lời gọi chậm) = 1 − 0,99¹⁰⁰ ≈ 63%
→ p99 của từng service thành ~p50 của trang
```

Vì vậy hệ thống lớn quan tâm cả **p99,9**.

## 3. Đo thế nào cho đúng?

- Dùng **histogram** (Micrometer + Prometheus `histogram_quantile`).
- **Không lấy trung bình percentile** giữa các instance: percentile không cộng gộp được.
- Đo phía client **cả thời gian xếp hàng** (tránh coordinated omission: công cụ đo bỏ qua thời gian request đáng lẽ đã được gửi).
- SLO dạng: "p99 < 300 ms ở 1.000 RPS, cửa sổ 5 phút".

## 4. Giảm tail latency bằng gì?

- **Timeout** hợp lý.
- **Hedged request**: gửi bản thứ hai sau ngưỡng p95.
- Tránh GC pause dài (G1/ZGC).
- **Giới hạn hàng đợi**, tách workload chậm khỏi workload nhanh.

## Tóm tắt

- Trung bình giấu đuôi chậm; p99 cho thấy người dùng tệ nhất.
- Fan-out khuếch đại tail: p99 service thành p50 trang.
- Đo bằng histogram, gộp histogram rồi mới tính percentile.
- Luôn nói kèm throughput.

## Câu hỏi nối tiếp

- **Percentile tính ở client hay server?** Cả hai; client phản ánh trải nghiệm thật.
- **p99 ở 10 RPS và 10K RPS giống nhau không?** Không, là hai câu chuyện khác; luôn kèm throughput.
- **Bẫy:** "Lấy trung bình p99 của 10 pod ra p99 toàn hệ thống." Phải gộp histogram rồi mới tính percentile.

::::deep[Hedged request hoạt động thế nào và cái giá]
Gửi request tới một bản sao; nếu sau thời gian bằng p95 chưa có trả lời, gửi thêm bản thứ hai tới bản sao khác và lấy kết quả nào về trước, huỷ cái còn lại. Chỉ ~5% request bị nhân đôi nên tải tăng ít, nhưng tail giảm mạnh. Chỉ dùng cho thao tác **đọc hoặc idempotent**; với ghi không idempotent, gửi hai lần là sai dữ liệu.
::::
