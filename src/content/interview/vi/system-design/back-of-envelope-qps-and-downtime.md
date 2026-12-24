---
title: "1 triệu request mỗi ngày là bao nhiêu QPS, và 99,99% availability được chết bao lâu?"
level: junior
access: pro
order: 310
subtopic: estimation
tags: [estimation, availability]
posts: [uoc-luong-back-of-the-envelope]
related: [littles-law-capacity-estimation, estimation-to-design-decisions, design-url-shortener]
quiz:
  question: "Hệ thống nhận 5 triệu request mỗi ngày. QPS trung bình khoảng bao nhiêu?"
  options:
    - "Khoảng 5.000 QPS"
    - "Khoảng 500 QPS"
    - "Khoảng 60 QPS"
    - "Khoảng 5 QPS"
  answer: 2
  why: "Một ngày ≈ 86.400 ≈ 10⁵ giây, nên 5 × 10⁶ / 10⁵ ≈ 50, chính xác hơn là ~58 QPS. Ra 500 hay 5.000 là nhầm bậc độ lớn khi chia sai số giây trong ngày."
  wrong:
    - "5.000 QPS tương đương khoảng 430 triệu request mỗi ngày, gấp hơn 80 lần con số đề cho."
    - "500 QPS tương đương khoảng 43 triệu request mỗi ngày, lệch gần một bậc độ lớn."
    - "5 QPS chỉ được khoảng 430 nghìn request mỗi ngày, thiếu hơn 10 lần."
---

## Trả lời ngắn

Một ngày có **86.400 ≈ 10⁵ giây**, nên **1 triệu request/ngày ≈ 12 QPS** trung bình, đỉnh ~50 QPS. **99,99%** cho phép khoảng **52 phút downtime mỗi năm** (~4,3 phút/tháng).

```mermaid
flowchart TD
  A["1 triệu request/ngày"] -->|"÷ 10⁵ giây"| B["≈ 12 QPS trung bình"]
  B -->|"× 2–10 lúc đỉnh"| C["~50 QPS để thiết kế"]
  D["99,99% availability"] -->|"0,01% × 525.600 phút"| E["≈ 52 phút/năm"]
```




**3 ý phải nói:**

1. X triệu/ngày ≈ 12·X QPS.
2. Thiết kế cho đỉnh, gấp 2–10 lần.
3. Cần bậc độ lớn, không cần chính xác.

## 1. Đổi request/ngày ra QPS thế nào?

Giống ước số người đi chợ: không cần đếm từng người, chỉ cần biết là trăm hay vạn.

```text
X triệu/ngày ≈ 12·X QPS
5 triệu/ngày ≈ 5 × 10⁶ / 10⁵ ≈ 50, chính xác ~58 QPS
```

**QPS** là số request mỗi giây. Luôn tách **trung bình** và **đỉnh**.

## 2. Số 9 đổi ra bao nhiêu downtime?

| Availability | Downtime/năm | Downtime/tháng |
|---|---|---|
| 99% | 3,65 ngày | ~7,2 giờ |
| 99,9% | 8,76 giờ | ~43 phút |
| 99,99% | 52,6 phút | ~4,3 phút |

## 3. Nhiều thành phần cộng lại thế nào?

- **Nối tiếp thì nhân**: ba thành phần 99,9% ≈ 99,7%.
- **Song song dự phòng**: tốt hơn nhiều, nếu hai bản hỏng **độc lập**.

## Câu hỏi nối tiếp

- **Phụ thuộc 5 service 99,9%?** Khoảng 99,5%.
- **Con số nên thuộc?** Redis ~100K ops/s mỗi node; app server vài nghìn QPS.
- **Bẫy:** "Ước lượng phải chính xác." Mục tiêu là biết cần 1 hay 100 server.
