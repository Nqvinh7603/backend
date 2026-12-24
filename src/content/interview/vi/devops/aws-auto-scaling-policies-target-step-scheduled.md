---
status: hidden
title: "Auto Scaling trên AWS: target tracking, step hay scheduled? Warm-up, scale-in protection và lifecycle hook dùng khi nào?"
level: mid
access: pro
order: 1440
subtopic: aws-deep
tags: [aws, auto-scaling, ec2, capacity]
posts: []
related: [aws-ec2-auto-scaling-alb-spring-boot, kubernetes-hpa-autoscaling-spring-boot, aws-multi-az-high-availability]
quiz:
  question: "Flash sale 20:00 mỗi tối, traffic gấp 5 lần trong 2 phút. Target tracking theo CPU vẫn để lỗi 5 phút đầu. Thêm gì?"
  options:
    - "Hạ ngưỡng CPU xuống 20%"
    - "Tắt health check grace period"
    - "Scheduled action nâng min lên lúc 19:45"
    - "Đổi sang step scaling với một bước"
  answer: 2
  why: "Target tracking phản ứng sau khi metric đã tăng, còn JVM mất vài phút mới nhận traffic. Biết trước giờ cao điểm thì scheduled action nâng sẵn số máy; target tracking lo phần dao động còn lại."
  wrong:
    - "Vẫn là phản ứng sau khi tải đã tăng, nên vẫn trễ. Đổi lại phải chạy thừa máy cả ngày."
    - "Grace period cho máy mới thời gian khởi động trước khi bị health check. Bỏ nó thì máy chưa kịp lên đã bị thay."
    - "Step scaling cũng chờ alarm kêu rồi mới thêm máy, nên vài phút đầu vẫn thiếu máy."
---

## Trả lời ngắn

**Target tracking** giữ metric quanh mức đích (CPU 50%): mặc định. **Step** thêm nhiều máy khi vượt ngưỡng xa. **Scheduled** nâng số máy trước giờ cao điểm. Cách nào cũng **trễ** vài phút.

```mermaid
flowchart TD
  K{"Tải có biết trước?"} -->|"có, theo giờ"| S["Scheduled + target tracking"]
  K -->|"không"| T["Target tracking"]
  T --> J{"Tăng vọt, cần bước lớn?"}
  J -->|"có"| ST["Thêm step scaling"]
```

**3 ý phải nói:**

1. Mặc định là target tracking.
2. Tải theo lịch thì scale trước.
3. Đặt warm-up đủ dài cho JVM.

## 1. Vì sao scale chậm hơn bạn nghĩ?

Như gọi thêm nhân viên khi quán đã đông: người mới mất 10 phút thay đồng phục. Alarm cần vài điểm dữ liệu, EC2 boot, JVM khởi động, health check pass. Tổng 3–6 phút.

## 2. Các núm chỉnh

- **Instance warm-up**: thời gian chưa tính metric của máy mới, tránh thêm máy dồn dập.
- **Predictive scaling**: AWS học chu kỳ ngày, tuần và scale trước.
- Giữ **min** đủ gánh tải nền; scale-in chậm hơn scale-out.

## 3. Scale-in an toàn thế nào?

- **Scale-in protection**: đánh dấu máy đang chạy job dài, ASG không chọn để tắt. Chỉ chặn scale-in: máy unhealthy hay Spot bị thu hồi vẫn mất.
- **Lifecycle hook** khi terminate: giữ máy vài phút để xong job, đẩy log.
- ALB **deregistration delay** (mặc định 300 s) cho request dở chạy xong.

## Câu hỏi nối tiếp

- **Scale theo CPU hay request?** API I/O-bound: `RequestCountPerTarget`; worker hàng đợi: độ dài queue chia số máy.
- **Spot trong ASG?** Mixed instances policy, nhiều loại máy, giữ phần nền On-Demand.
- **Bẫy:** min = 1 và chỉ dựa target tracking, máy duy nhất sập là đứng hẳn.
