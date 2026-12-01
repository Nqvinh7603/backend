---
title: "1 triệu request mỗi ngày là bao nhiêu QPS, và 99,99% availability được chết bao lâu?"
level: junior
access: free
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
---

## Trả lời ngắn

Một ngày có **86.400 ≈ 10⁵ giây**, nên **1 triệu request/ngày ≈ 12 QPS** trung bình, đỉnh lấy ~50 QPS. **99,99%** cho phép khoảng **52 phút downtime mỗi năm** (~4,3 phút/tháng).

```mermaid
flowchart TD
  A["1 triệu request/ngày"] -->|"÷ 10⁵ giây"| B["≈ 12 QPS trung bình"]
  B -->|"× 2–10 lúc đỉnh"| C["~50 QPS để thiết kế"]
  D["99,99% availability"] -->|"0,01% × 525.600 phút"| E["≈ 52 phút/năm"]
```

**3 ý phải nói:**

1. **1 ngày ≈ 10⁵ giây**: X triệu request/ngày ≈ **12·X QPS**; thiết kế cho **đỉnh gấp 2–10 lần** trung bình.
2. **99,9% ≈ 43 phút/tháng**, **99,99% ≈ 4,3 phút/tháng** (~52 phút/năm).
3. Nối tiếp thì **nhân** availability, song song thì trừ xác suất cùng hỏng; mục tiêu là **bậc độ lớn**, không phải số chính xác.

## 1. Đổi request/ngày ra QPS thế nào?

```text
X triệu/ngày ≈ 12·X QPS
100 triệu DAU × 10 request = 10⁹/ngày ≈ 12K QPS, đỉnh ~25–50K
dung lượng = số bản ghi × kích thước × thời gian lưu × replication (thường 3)
```

Luôn tách **trung bình** và **đỉnh**; thiết kế cho đỉnh.

## 2. Số 9 đổi ra bao nhiêu downtime?

| Availability | Downtime/năm | Downtime/tháng |
|---|---|---|
| 99% | 3,65 ngày | ~7,2 giờ |
| 99,9% | 8,76 giờ | ~43 phút |
| 99,95% | 4,4 giờ | ~22 phút |
| 99,99% | 52,6 phút | ~4,3 phút |
| 99,999% | 5,3 phút | ~26 giây |

## 3. Độ trễ và sức chịu nên thuộc

| Thứ | Bậc độ lớn |
|---|---|
| Đọc RAM | ~100 ns |
| SSD random | ~100 µs |
| Round-trip cùng datacenter | ~0,5 ms |
| Liên lục địa | ~150 ms |
| App server, request đơn giản | vài nghìn QPS |
| PostgreSQL | vài nghìn tới chục nghìn query/s |
| Redis | ~100K ops/s mỗi node |

## 4. Availability nhiều thành phần cộng lại thế nào?

- **Nối tiếp nhân với nhau**: ba thành phần 99,9% ≈ 99,7%.
- **Song song dự phòng**: 1 − (1 − 0,999)² = 99,9999% về lý thuyết, nếu lỗi độc lập.

## Câu hỏi nối tiếp

- **Phụ thuộc 5 service 99,9% thì tổng bao nhiêu?** ~99,5%.
- **Làm tròn mạnh tay có sao không?** Không, miễn nói rõ là ước lượng **bậc độ lớn**.
- **Bẫy:** "Ước lượng phải chính xác." Mục tiêu là biết cần 1 hay 100 server, có cần cache không, không phải con số tới hàng đơn vị.

::::deep[Vì sao "nếu lỗi độc lập" quan trọng]
Công thức song song chỉ đúng khi hai bản sao hỏng độc lập. Thực tế chúng hay hỏng cùng lúc: cùng AZ, cùng bản deploy lỗi, cùng config, cùng dependency. Vì thế dự phòng thật cần khác AZ, deploy lệch giờ (canary), và tránh chung một điểm phụ thuộc; nếu không, hai bản 99,9% có thể chỉ cho ~99,9%.
::::
