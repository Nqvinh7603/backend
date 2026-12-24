---
title: "Vì sao đo latency bằng p99 thay vì trung bình?"
level: junior
access: pro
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
  wrong:
    - "Percentile không lấy trung bình được, nhất là khi hai instance nhận lượng request khác nhau."
    - "300 ms chỉ là cận trên. Nếu instance chậm nhận ít request thì p99 chung thấp hơn nhiều."
    - "Mỗi request chỉ chạy trên một instance nên latency không cộng dồn. p99 chung không thể vượt 300 ms."
---

## Trả lời ngắn

**Trung bình che nhóm request chậm**: 99 request 10 ms và 1 request 5 s cho trung bình ~60 ms. **p99** là ngưỡng mà 99% request nhanh hơn, phản ánh **người dùng tệ nhất**.

```mermaid
flowchart TD
  P["Trang gọi song song<br/>100 service"] --> S["Mỗi service<br/>1% lời gọi chậm"]
  S -->|"1 − 0,99¹⁰⁰"| R["≈ 63% lượt tải trang<br/>gặp ít nhất 1 chậm"]
  R --> T["p99 service ≈ p50 trang"]
```




**3 ý phải nói:**

1. Latency có đuôi dài.
2. Fan-out khuếch đại tail.
3. Gộp histogram, không lấy trung bình p99.

## 1. Vì sao latency có "đuôi dài"?

Giống thời gian đi làm: đa số ngày 20 phút, nhưng hôm kẹt xe mất 2 tiếng; trung bình không kể chuyện hôm đó.

Nguyên nhân: **GC pause**, cache miss, tranh khoá, retry. Trung bình không nói **bao nhiêu người** bị chậm.

## 2. Vì sao p99 quan trọng với microservices?

```text
trang gọi song song 100 service, mỗi service p99 = 1 s
P(ít nhất 1 lời gọi chậm) = 1 − 0,99¹⁰⁰ ≈ 63%
```

p99 của từng service thành gần **trung vị của cả trang**.

## 3. Đo thế nào cho đúng?

- Dùng **histogram** (Micrometer + Prometheus `histogram_quantile`).
- p99 của hai instance **không lấy trung bình được**: gộp histogram rồi mới tính.
- SLO luôn kèm tải: "p99 < 300 ms ở 1.000 RPS".

## Câu hỏi nối tiếp

- **Đo ở client hay server?** Cả hai; client phản ánh trải nghiệm thật.
- **Giảm tail latency?** Timeout hợp lý, giới hạn hàng đợi, tách việc chậm khỏi việc nhanh.
- **Bẫy:** "Lấy trung bình p99 của 10 pod ra p99 toàn hệ thống." Phải gộp histogram.
