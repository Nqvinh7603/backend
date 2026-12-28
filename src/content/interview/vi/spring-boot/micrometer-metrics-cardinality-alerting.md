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
    - "Mỗi user sinh một time series, số series tăng quá lớn, hệ metric chậm đi"
    - "Micrometer từ chối tag có hơn 100 giá trị ngay lúc khởi động"
  answer: 2
  why: "Mỗi tổ hợp giá trị tag là một time series riêng, nên `userId` tạo hàng triệu series. Dữ liệu theo user để vào log/trace; tag chỉ dùng giá trị ít như status, endpoint."
  wrong:
    - "Prometheus không gộp gì cả: mỗi tổ hợp giá trị label là một series riêng, được lưu và đánh index riêng."
    - "Tag luôn là chuỗi, và percentile tính từ thời gian đo được nên vẫn còn. Cái thay đổi là số series."
    - "Mặc định Micrometer không giới hạn số giá trị của tag: nó cứ nhận, nên số series tăng dần lúc chạy."
---

## Trả lời ngắn

Counter chỉ tăng, Gauge lên xuống, Timer đo số lần và thời gian. Tag chỉ nên có ít giá trị. Cảnh báo theo điều người dùng gặp: lỗi nhiều, chờ lâu.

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

## 1. Counter, Gauge và Timer trong một lần thanh toán

Cổng thanh toán trả lời sau 800 ms và báo lỗi. Timer `payment.latency` ghi thêm một lần gọi dài 800 ms, Counter đếm lỗi tăng 1. Gauge cho biết hàng đợi đối soát đang có bao nhiêu việc.

Cần tốc độ hoặc tổng số thì dùng Counter, cần giá trị ngay lúc này thì dùng Gauge. Timer đã đếm sẵn số lần gọi.

## 2. Tag `userId` làm số time series tăng vọt

Prometheus lưu mỗi tổ hợp giá trị tag thành một time series. 5 `provider` và 4 `outcome` cho 20 tổ hợp. Thêm `userId` của 100.000 người dùng thì có thể lên tới 2 triệu, và series nào cũng tốn bộ nhớ.

Cần điều tra từng người dùng thì ghi `userId` vào log và trace.

## 3. Bốn cảnh báo cho API thanh toán

Các ngưỡng khởi đầu, cần chỉnh theo SLO:

- Tỉ lệ lỗi trên 2% trong 5 phút.
- Độ trễ p99 trên 3 giây trong 10 phút.
- Tỉ lệ thanh toán thành công giảm mạnh so với cùng giờ tuần trước.
- Job đối soát quá lâu chưa có lần chạy thành công.

CPU cao mà thanh toán vẫn nhanh thì chỉ cần theo dõi trên dashboard.

## Câu hỏi nối tiếp

- **Percentile tính ở từng pod có gộp được không?** Không; xuất histogram rồi tính percentile ở Prometheus.
- **Thư viện tự thêm tag nhiều giá trị?** Bỏ tag đó hoặc chặn metric bằng `MeterFilter`.
- **Bẫy:** Chỉ nhìn độ trễ trung bình sẽ bỏ sót nhóm request chậm. 98 request 100 ms và 2 request 10 giây cho trung bình 298 ms, còn p99 là 10 giây.
