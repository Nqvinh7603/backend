---
title: "Vì sao đo latency bằng p99 thay vì trung bình?"
level: junior
access: free
order: 420
subtopic: scale-reliability
tags: [performance, latency, observability]
posts: [nguyen-tac-scalability-performance-availability, performance-test-load-stress-soak]
related: [slow-service-optimization-order, littles-law-capacity-estimation]
quiz:
  question: "Hai instance báo p99 lần lượt 100 ms và 300 ms, nhận lượng request khác nhau. Muốn p99 của cả service thì làm thế nào?"
  options:
    - "Lấy trung bình: (100 + 300) / 2 = 200 ms"
    - "Lấy số lớn hơn, 300 ms, coi như trường hợp xấu nhất"
    - "Gộp histogram của hai instance rồi tính percentile"
    - "Cộng hai số lại: 400 ms cho cả service"
  answer: 2
  why: "Percentile không cộng hay lấy trung bình được; phải gộp phân phối gốc (histogram) rồi tính lại. Lấy trung bình là lỗi hay gặp nhất và cho con số không ứng với request nào."
---

## Trả lời ngắn

**Trung bình che mất nhóm request chậm**: 99 request 10 ms và 1 request 5 s cho trung bình ~60 ms trông ổn. **p99** là ngưỡng mà 99% request nhanh hơn: nó phản ánh trải nghiệm của **nhóm người dùng tệ nhất**.

```mermaid
flowchart TD
  P["Trang gọi song song<br/>100 service"] --> S["Mỗi service<br/>1% lời gọi chậm"]
  S -->|"1 − 0,99¹⁰⁰"| R["≈ 63% lượt tải trang<br/>gặp ít nhất 1 chậm"]
  R --> T["p99 service ≈ p50 trang"]
```

**3 ý phải nói:**

1. Latency có **đuôi dài** (GC pause, lock contention, retry); trung bình không nói **bao nhiêu người** bị chậm.
2. **Fan-out khuếch đại tail**: p99 của từng service thành ~p50 của trang, nên hệ lớn theo dõi cả **p99,9**.
3. Đo bằng **histogram**, không lấy trung bình percentile giữa các instance; SLO luôn kèm **throughput** ("p99 < 300 ms ở 1.000 RPS").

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

## Câu hỏi nối tiếp

- **Percentile tính ở client hay server?** Cả hai; client phản ánh trải nghiệm thật.
- **p99 ở 10 RPS và 10K RPS giống nhau không?** Không, là hai câu chuyện khác; luôn kèm throughput.
- **Bẫy:** "Lấy trung bình p99 của 10 pod ra p99 toàn hệ thống." Phải gộp histogram rồi mới tính percentile.

::::deep[Hedged request hoạt động thế nào và cái giá]
Gửi request tới một bản sao; nếu sau thời gian bằng p95 chưa có trả lời, gửi thêm bản thứ hai tới bản sao khác và lấy kết quả nào về trước, huỷ cái còn lại. Chỉ ~5% request bị nhân đôi nên tải tăng ít, nhưng tail giảm mạnh. Chỉ dùng cho thao tác **đọc hoặc idempotent**; với ghi không idempotent, gửi hai lần là sai dữ liệu.
::::
