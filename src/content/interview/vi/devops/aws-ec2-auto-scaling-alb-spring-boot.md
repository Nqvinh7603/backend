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

EC2 là máy ảo thuê theo nhu cầu, tính tiền theo giây. **ALB** chia request tới nhiều instance, **Auto Scaling Group** (ASG) giữ đủ số instance và tự tăng giảm.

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
2. ALB health check loại instance hỏng.
3. App stateless thì thêm bớt instance tự do.

## 1. Các mảnh ghép

- **Launch template**: AMI, instance type, security group, user data khởi động app.
- **ASG** trải nhiều subnet ở nhiều AZ, đặt min, desired, max.
- **Target group** của ALB gọi health check, ví dụ `/actuator/health`.
- ASG mặc định chỉ xét EC2 status check. Bật health check kiểu **ELB** thì instance rớt health check của ALB mới bị thay.

## 2. Scale thế nào

- Target tracking: giữ CPU ở khoảng 60% hoặc số request mỗi instance.
- JVM khởi động chậm nên đặt warm-up và health check grace period đủ dài.
- Scale in phải graceful: deregistration delay của ALB cộng graceful shutdown của Spring Boot.

## 3. Deploy bản mới

Instance refresh thay dần instance theo AMI hoặc launch template mới. Session đưa ra Redis hoặc JWT để instance nào cũng phục vụ được.

## Câu hỏi nối tiếp

- **ALB khác NLB?** ALB chạy tầng 7 (HTTP, route theo path và host), NLB chạy tầng 4 (TCP), nhanh và có IP tĩnh.
- **Instance mất giữa chừng?** Không lưu dữ liệu trên disk của instance; đưa lên S3 hoặc RDS.
- **Bẫy:** health check quá nông (`/` luôn trả 200) thì app hỏng vẫn nhận traffic; quá sâu (kiểm cả DB) thì DB chậm một nhịp là mọi instance rớt cùng lúc và ASG thay cả đội. Chỉ kiểm chính app (readiness).
