---
title: "Counter, Gauge, Timer trong Micrometer khác nhau thế nào? Đặt metric và cảnh báo cho một API thanh toán ra sao?"
level: mid
access: pro_only
order: 540
subtopic: jobs-ops
tier: extended
tags: [micrometer, metrics, alerting, observability]
posts: [spring-boot-actuator-va-giam-sat-production, xoa-du-lieu-cu-an-toan]
related: [spring-boot-actuator-endpoints-security, kubernetes-readiness-liveness-probes, distributed-scheduled-jobs-quartz-shedlock]
quiz:
  question: "Bạn thêm tag `userId` vào Timer `payment.latency` cho dễ điều tra. Hệ quả chính là gì?"
  options:
    - "Không sao: Prometheus gộp các giá trị tag thành một series"
    - "Timer mất percentile vì tag không phải số"
    - "Mỗi user sinh một time series, số series bùng nổ làm nặng hệ metric"
    - "Micrometer từ chối tag có hơn 100 giá trị ngay lúc khởi động"
  answer: 2
  why: "Mỗi tổ hợp giá trị tag là một time series riêng, nên `userId` tạo hàng triệu series. Dữ liệu theo user để vào log/trace; tag chỉ dùng giá trị ít như status, endpoint."
  wrong:
    - "Prometheus không gộp gì cả: mỗi tổ hợp giá trị label là một series riêng, được lưu và đánh index riêng."
    - "Tag luôn là chuỗi, và percentile tính từ thời gian đo được nên vẫn còn. Cái thay đổi là số series."
    - "Mặc định Micrometer không giới hạn số giá trị của tag: nó cứ nhận, nên số series phình dần lúc chạy."
---

## Trả lời ngắn

**Counter** chỉ tăng, **Gauge** lên xuống, **Timer** đo thời gian. Tag phải có **ít giá trị**; cảnh báo theo **triệu chứng người dùng thấy**.

```mermaid
flowchart TD
  Q["Cần đo gì?"] -->|"đếm sự kiện"| C["Counter"]
  Q -->|"giá trị lên xuống"| G["Gauge"]
  Q -->|"thời gian, percentile"| T["Timer"]
  C --> A["Alert: tỉ lệ lỗi"]
  T --> L["Alert: latency so SLO"]
```




**3 ý phải nói:**

1. Counter đếm, Gauge đo tức thời, Timer đo thời gian.
2. Không gắn tag `userId`.
3. Cảnh báo theo triệu chứng, không theo CPU.

## 1. Ba loại metric khác nhau thế nào?

Giống bảng điều khiển ô tô: đồng hồ km (Counter, chỉ tăng), kim xăng (Gauge, lên xuống), đồng hồ bấm giờ vòng đua (Timer).

| Loại | Giá trị | Ví dụ |
|---|---|---|
| Counter | Chỉ tăng | Số request, số lỗi |
| Gauge | Lên xuống | Độ dài hàng đợi |
| Timer | Số lần + thời gian | Độ trễ gọi cổng thanh toán |

## 2. Vì sao tag `userId` nguy hiểm?

Mỗi tổ hợp giá trị tag là **một chuỗi số liệu riêng** (time series). `provider` × `outcome` vài chục chuỗi là ổn; thêm `userId` là **hàng triệu chuỗi**, Prometheus phình bộ nhớ. Dữ liệu theo user để vào **log và trace**.

## 3. Cảnh báo cho API thanh toán đặt thế nào?

- **Tỉ lệ lỗi** > 2% trong 5 phút.
- **Độ trễ p99** > 3 giây trong 10 phút.
- **Tỉ lệ thanh toán thành công** giảm mạnh so với cùng giờ tuần trước.
- **Job chết âm thầm**: báo khi lâu không có lần chạy thành công.

## Câu hỏi nối tiếp

- **Percentile tính ở từng pod có gộp được không?** Không; dùng histogram rồi tính ở Prometheus.
- **Thư viện tự thêm tag nhiều giá trị?** Chặn bằng `MeterFilter`.
- **Bẫy:** "Độ trễ trung bình là đủ." Trung bình che nhóm request chậm; người dùng khổ ở p99.
