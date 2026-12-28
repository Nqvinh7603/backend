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

Trung bình che mất request chậm: 98 request 10 ms và 2 request 5 giây có trung bình khoảng 110 ms. p99 là mức mà 99% request không vượt quá, ở đây là 5 giây.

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

## 1. Latency trung bình 110 ms nhưng có người chờ 5 giây

Dashboard báo 110 ms, người dùng vẫn phàn nàn trang quay 5 giây. Trong ví dụ trên, không request nào mất 110 ms cả: 98 cái xong trong 10 ms, 2 cái mất 5 giây. Nhóm chậm này gọi là đuôi dài (tail), thường do GC pause, cache miss, chờ lock hoặc retry.

## 2. Gọi song song 100 service khuếch đại p99

```text
trang gọi song song 100 service, mỗi service p99 = 1 s
P(ít nhất 1 lời gọi chậm) = 1 − 0,99¹⁰⁰ ≈ 63%
```

Trang phải chờ lời gọi chậm nhất. Từng service chỉ chậm 1% số lần, nhưng khoảng 63% lượt tải trang gặp ít nhất một lần chậm. Vì thế p99 của service gần với trung vị của cả trang.

## 3. Gộp histogram để tính p99 của nhiều instance

Instance A báo p99 100 ms, instance B báo 300 ms. Trung bình 200 ms không có nghĩa gì, vì A có thể nhận gấp mười lần request của B. Hãy cho mỗi instance xuất histogram qua Micrometer, rồi trong Prometheus cộng các bucket lại trước khi gọi `histogram_quantile`.

Mục tiêu nên ghi kèm mức tải, ví dụ p99 dưới 300 ms ở 1.000 RPS.

## Câu hỏi nối tiếp

- **Đo ở client hay server?** Cả hai. Số ở client có thêm thời gian mạng nên gần trải nghiệm thật hơn.
- **Giảm tail latency thế nào?** Đặt timeout hợp lý, giới hạn hàng đợi, tách việc chậm khỏi việc nhanh.
- **Bẫy:** Lấy trung bình p99 của 10 pod thì một pod đang rất chậm bị chín pod kia che mất, và cảnh báo không kêu.
