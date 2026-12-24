---
status: hidden
title: "Team nhỏ, vài server: nên cảnh báo những gì, đặt uptime check ra sao và tránh bị cảnh báo dồn dập thế nào?"
level: senior
access: max
order: 880
subtopic: sre
tags: [monitoring, alerting, on-call, cloudwatch, uptime]
posts: []
related: [prometheus-grafana-slo-alerting, aws-cloudwatch-logs-metrics-alarms, tls-certificate-errors-chain-expiry]
quiz:
  question: "Kênh cảnh báo nhận 200 tin mỗi ngày, phần lớn là \"CPU > 70%\" tự hết sau 1 phút. Việc nên làm?"
  options:
    - "Bỏ hoặc sửa alert đó: chỉ cảnh báo khi kéo dài và cần người làm gì đó"
    - "Tắt âm kênh cảnh báo để team tập trung làm việc"
    - "Nâng cấp server để CPU không bao giờ vượt 70%"
    - "Thêm người trực để chia đều 200 tin mỗi ngày"
  answer: 0
  why: "Alert không cần hành động làm team quen bỏ qua, rồi bỏ lỡ alert thật (alert fatigue). Thêm điều kiện kéo dài (5 phút) hoặc xoá hẳn. Tắt âm kênh là bỏ lỡ cả sự cố thật."
  wrong:
    - "Tắt âm thì sự cố thật cũng trôi qua trong im lặng."
    - "CPU 70% trong 1 phút không phải sự cố; nâng cấp là tốn tiền để chiều một alert đặt sai."
    - "Nhiễu vẫn nguyên 200 tin, chỉ có thêm người học cách bỏ qua chúng."
---

## Trả lời ngắn

Cảnh báo theo **thứ người dùng thấy** (site sập, 5xx, chậm) và **thứ sắp gây sập** (đĩa, RAM, chứng chỉ, backup). Alert nào không cần ai làm gì thì **xoá**.

| Loại | Alert | Ngưỡng ví dụ |
| --- | --- | --- |
| Người dùng thấy | uptime check từ ngoài | 2 lần lỗi liên tiếp |
| Người dùng thấy | tỉ lệ 5xx, p95 latency | > 2% hoặc > 1 s trong 5 phút |
| Sắp sập | đĩa, RAM; CPU credit (máy burstable) | > 85%; gần 0 |
| Sắp sập | chứng chỉ, tuổi backup | < 14 ngày, > 26 giờ |

**3 ý phải nói:**

1. Báo theo triệu chứng.
2. Mỗi alert có việc làm và runbook.
3. Chỉ gọi người khi người dùng bị ảnh hưởng.

## 1. Uptime check đặt thế nào?

Giống chuông báo khói: đặt ở chỗ khói đi qua, không đặt trong bếp lúc nấu ăn.

- Gọi từ **bên ngoài** (Route 53 health check, Uptime Kuma), không từ chính server.
- Gọi endpoint có kiểm DB (`/actuator/health`), không chỉ trang tĩnh.

## 2. Tránh cảnh báo dồn dập?

- Thêm **thời gian kéo dài**: "> 85% trong 10 phút".
- Chia mức: **gọi người** (site sập) và **ticket** (đĩa 85%, xử lý giờ hành chính).
- Mỗi tuần xem lại: alert nào kêu mà không ai làm gì thì sửa hoặc xoá.

## 3. Trực sự cố (on-call) cho team nhỏ?

- Trực luân phiên theo tuần, có người dự phòng.
- Bấm **acknowledge** để người khác biết đã có người nhận.

## Câu hỏi nối tiếp

- **Trên AWS nối thế nào?** CloudWatch alarm → SNS → email, Slack hoặc điện thoại.
- **Alert chính hệ thống giám sát chết?** Dùng heartbeat: không nhận tín hiệu trong 10 phút thì báo.
- **CPU 20% mà site chậm?** Máy burstable chế độ standard hết credit: đặt alarm `CPUCreditBalance`.
- **Bẫy:** chỉ đặt alert CPU; app treo do hết connection DB mà CPU vẫn 5%.
