---
status: hidden
title: "Chạy Spring Boot trên EC2 với Auto Scaling Group và Application Load Balancer thế nào?"
level: mid
access: pro
order: 1290
subtopic: aws
tags: [aws, ec2, auto-scaling, alb]
related: [zero-downtime-rolling-update-graceful-shutdown, twelve-factor-app-spring-boot]
quiz:
  question: "Instance mới trong ASG bị ALB đánh dấu unhealthy và bị thay liên tục, dù app vẫn lên được. Nguyên nhân hay gặp nhất?"
  options:
    - "ALB không hỗ trợ Spring Boot"
    - "Security group của ALB chặn port 443"
    - "Instance có quá nhiều RAM"
    - "Health check grace period ngắn hơn thời gian JVM khởi động"
  answer: 3
  why: "JVM cần thời gian lên. Nếu grace period ngắn, health check chạy khi app chưa sẵn sàng, instance bị coi hỏng và bị giết. Tăng grace period hoặc trỏ health check vào `/actuator/health`."
  wrong:
    - "ALB chỉ thấy HTTP, không quan tâm app viết bằng framework gì."
    - "Health check đi từ ALB tới port của instance. Port 443 là chiều client vào ALB, không liên quan."
    - "Thừa RAM không làm health check fail; thiếu RAM mới gây chuyện."
---

## Trả lời ngắn

EC2 là máy ảo thuê theo nhu cầu. ALB chia request tới các máy, Auto Scaling Group (ASG) giữ đủ số máy và tự thêm bớt.

```mermaid
flowchart TD
  C["Client"] --> L["ALB"]
  L --> A["EC2 (AZ-a)"]
  L --> B["EC2 (AZ-b)"]
  G["ASG: launch template"] -.-> A
  G -.-> B
```

**3 ý phải nói:**

1. Instance sinh ra từ launch template.
2. ALB ngừng gửi request tới máy hỏng.
3. App stateless mới thêm bớt được tự do.

## 1. ASG tạo và đăng ký instance mới

ASG đọc launch template để biết AMI, instance type, security group và user data khởi động app. Nó rải máy qua nhiều AZ, giữ tổng số giữa min và max. Máy được ghi vào target group, ALB gọi `/actuator/health`, đạt thì mới gửi request tới.

ASG mặc định chỉ xét EC2 status check. Muốn nó thay cả máy còn chạy mà app đã chết thì bật health check kiểu ELB.

## 2. Health check grace period và target tracking

Đã bật kiểu ELB thì để ý health check grace period. JVM cần 90 giây mà grace period có 60 giây thì máy dễ bị coi là hỏng và thay, máy sau cũng vậy. Đặt dài hơn thời gian khởi động.

Scale thường dùng target tracking, giữ CPU quanh 60% hoặc số request mỗi máy. Lúc bớt máy, deregistration delay của ALB và graceful shutdown của Spring Boot lo request đang dở.

## 3. Deploy bằng instance refresh và app stateless

Tạo launch template version mới với AMI mới rồi chạy instance refresh, ASG thay dần từng máy. Máy nào cũng có thể biến mất nên session để ở Redis hoặc JWT, file để S3.

## Câu hỏi nối tiếp

- **ALB khác NLB?** ALB ở tầng 7, hiểu HTTP và route theo path, host. NLB ở tầng 4 (TCP), nhanh và có IP tĩnh.
- **Instance mất giữa chừng?** ASG dựng máy khác; dữ liệu phải nằm sẵn ở S3 hoặc RDS.
- **Bẫy:** Health check gọi cả DB thì DB chậm là mọi máy cùng bị coi là hỏng và ASG thay toàn bộ. Còn `/` luôn trả 200 thì app hỏng vẫn nhận traffic. Chỉ kiểm chính app (readiness).
