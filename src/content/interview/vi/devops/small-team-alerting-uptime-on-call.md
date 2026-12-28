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

Báo theo thứ người dùng thấy (site sập, 5xx, chậm) và thứ sắp gây sập (đĩa, RAM, chứng chỉ). Alert nào không cần ai làm gì thì xoá.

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

## 1. Uptime check từ bên ngoài

App hết connection tới DB, request nào cũng đứng chờ, CPU thì rảnh. Chỉ có alert CPU thì tới khi khách gọi mới biết. Uptime check từ ngoài bắt được ca này.

Dùng Route 53 health check, hoặc Uptime Kuma đặt trên máy khác. Cho nó gọi `/actuator/health` để kiểm cả DB; trang tĩnh vẫn trả 200 khi DB chết.

## 2. Giảm cảnh báo nhiễu

Kênh nhận 200 tin mỗi ngày, phần lớn là "CPU > 70%" rồi tự hết sau một phút. Cả team quen lướt qua, tin thật cũng trôi (alert fatigue). Bắt alert kéo dài mới kêu, như trên 85% suốt 10 phút.

Site sập thì gọi điện bất kể giờ nào, đĩa 85% thì tạo ticket sáng làm. Mỗi tuần rà lại, bỏ alert thừa.

## 3. Chia lịch trực on-call

Mỗi tuần một người trực, một người dự phòng. Ai nhận thì bấm acknowledge; vài phút chưa ai bấm thì gọi người dự phòng.

## Câu hỏi nối tiếp

- **Trên AWS nối thế nào?** CloudWatch alarm → SNS → email, Slack hoặc điện thoại.
- **CPU 20% mà site chậm?** Có thể máy burstable (standard) đã hết credit. Đặt alarm `CPUCreditBalance`.
- **Bẫy:** Chạy công cụ giám sát trên chính server nó canh. Server chết thì nó chết theo, không ai nhận được tin. Đặt ở ngoài, thêm heartbeat: 10 phút im lặng thì báo.
