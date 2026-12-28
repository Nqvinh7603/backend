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

Target tracking giữ metric quanh mức đích, ví dụ CPU 50%. Step thêm nhiều máy khi vượt xa ngưỡng. Scheduled nâng số máy trước giờ đã biết.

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

## 1. Scheduled scaling cho giờ cao điểm biết trước

Mở bán lúc 20:00, traffic gấp năm trong hai phút, nhưng alarm phải gom vài điểm dữ liệu mới kêu. Sau đó EC2 boot, JVM khởi động, health check đạt, cộng lại thường mất 3–6 phút. Target tracking và step đều chờ metric tăng nên cùng trễ.

Đợt sale tối nào cũng mở lúc 20:00 thì đặt scheduled action nâng min lên từ 19:45. Target tracking vẫn bật để lo phần sau. Tải lặp theo ngày, tuần thì predictive scaling tự học rồi nâng trước.

## 2. Instance warm-up cho JVM khởi động chậm

JVM lúc khởi động ăn nhiều CPU. Tính luôn số đó thì ASG tưởng còn thiếu và gọi thêm máy nữa. Instance warm-up là khoảng thời gian metric của máy mới chưa được tính, nên đặt nó dài hơn lúc khởi động. Min thì giữ đủ gánh tải nền, và cho scale-in chậm hơn scale-out.

## 3. Scale-in protection và lifecycle hook khi bớt máy

Worker đang chạy job dài thì bật scale-in protection để ASG không chọn máy đó. Nó chỉ chặn scale-in: máy unhealthy hay Spot bị thu hồi vẫn mất.

Lifecycle hook lúc terminate giữ máy lại vài phút để xong việc và đẩy nốt log. Với API sau ALB, deregistration delay (mặc định 300 giây) chờ request dở chạy xong.

## Câu hỏi nối tiếp

- **Scale theo CPU hay request?** API chủ yếu chờ I/O thì dùng `RequestCountPerTarget`; worker thì lấy độ dài queue chia số máy.
- **Spot trong ASG?** Dùng mixed instances policy với nhiều loại máy, phần nền để On-Demand.
- **Bẫy:** Để min = 1 rồi trông vào target tracking thì máy duy nhất sập là dịch vụ đứng hẳn.
