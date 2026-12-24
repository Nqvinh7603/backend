---
title: "SLI, SLO và error budget là gì? Hết error budget thì team phải làm gì?"
level: senior
access: pro
order: 890
subtopic: sre
tags: [sre, slo, error-budget, alerting]
posts: [spring-boot-actuator-va-giam-sat-production]
related: [prometheus-grafana-slo-alerting, alertmanager-routing-grouping-inhibition, small-team-alerting-uptime-on-call]
quiz:
  question: "SLO là 99,9% request thành công trong 30 ngày. Giữa tháng, sự cố đã tiêu 80% error budget. Theo error budget policy, làm gì hợp lý nhất?"
  options:
    - "Tạm dừng tính năng rủi ro, ưu tiên việc tăng độ ổn định cho tới khi budget hồi lại"
    - "Không làm gì, cuối tháng budget tự reset"
    - "Hạ SLO xuống 99% cho đỡ vi phạm"
    - "Cấm deploy vĩnh viễn"
  answer: 0
  why: "Error budget là phần lỗi được phép. Gần hết thì làm theo policy đã thống nhất: giảm rủi ro, sửa nguyên nhân cho tới khi budget hồi. Tự ý hạ SLO làm mất ý nghĩa cam kết."
  wrong:
    - "Chỉ còn 20% budget cho nửa tháng; cứ ra tính năng rủi ro như cũ thì rất dễ vỡ SLO trước khi budget hồi."
    - "99% cho phép lỗi gấp 10 lần; SLO chỉ nên đổi khi nhu cầu người dùng đổi, không phải để né vi phạm."
    - "Policy chỉ hãm thay đổi rủi ro tới khi budget hồi; cấm hẳn thì cả bản sửa lỗi cũng không ra được."
---

## Trả lời ngắn

**SLI**: số đo thật (tỉ lệ request thành công). **SLO**: mục tiêu, ví dụ 99,9% trong 30 ngày. **Error budget** = 100% − SLO. Sắp hết budget thì **ưu tiên ổn định**.

| SLO 30 ngày | Error budget | Tương đương downtime |
|---|---|---|
| 99% | 1% | ~7 giờ 12 phút |
| 99,9% | 0,1% | ~43 phút |
| 99,95% | 0,05% | ~22 phút |
| 99,99% | 0,01% | ~4 phút |

**3 ý phải nói:**

1. SLO theo trải nghiệm người dùng, không 100%.
2. Budget là phần rủi ro được phép tiêu.
3. Policy viết trước, product cũng đồng ý.

## 1. Cảnh báo theo tốc độ đốt budget

Như tiền tiêu vặt tháng: tiêu chậm thì thoải mái, giữa tháng đã hết 80% thì phải thắt lưng.

Đừng báo mỗi khi lỗi vượt 0,1% trong một phút. Báo theo **burn rate**: đốt nhanh gấp 14,4 lần (hết budget trong khoảng 2 ngày) thì gọi người; gấp 1 đến 3 lần thì tạo ticket.

```promql
(sum(rate(http_server_requests_seconds_count{status=~"5.."}[1h]))
 / sum(rate(http_server_requests_seconds_count[1h]))) / 0.001 > 14.4
```

Nối `and` với cùng biểu thức trên `[5m]` để alert tắt sớm khi hết lỗi.

## 2. Error budget policy gồm gì?

- Còn dưới 25% budget: đóng băng tính năng lớn, chỉ deploy bản sửa lỗi.
- Một sự cố tiêu hơn 20% budget: bắt buộc viết postmortem.
- Ai được duyệt ngoại lệ (CTO, trưởng product).

## Câu hỏi nối tiếp

- **SLA khác SLO?** SLA là hợp đồng với khách, vi phạm thì đền; SLO nội bộ đặt chặt hơn SLA.
- **Viết postmortem thế nào?** Xem [Postmortem không đổ lỗi](https://steelreed.com/interview/behavioral/blameless-postmortem-action-items/).
- **SLO 99,95% mà khách vẫn kêu?** SLI gộp mọi endpoint, health check làm loãng lỗi thanh toán: tách SLI theo luồng chính.
- **Bẫy:** "SLO càng cao càng tốt." Mỗi số 9 thêm vào tốn gấp nhiều lần và làm chậm mọi lần deploy.
