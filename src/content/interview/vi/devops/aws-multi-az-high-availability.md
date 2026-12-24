---
title: "Thiết kế hệ thống chịu được một AZ sập trên AWS thế nào? Khi AZ sập thì cái gì hỏng?"
level: senior
access: max
order: 1400
subtopic: aws-ops
tags: [aws, high-availability, multi-az]
related: [aws-rds-multi-az-vs-read-replica, aws-vpc-subnet-security-group]
quiz:
  question: "Hệ thống chạy 2 AZ, mỗi AZ dùng khoảng 70% công suất. Một AZ sập thì điều gì xảy ra?"
  options:
    - "AZ còn lại phải gánh 140% tải và quá tải"
    - "Mọi thứ tiếp tục bình thường vì đã Multi-AZ"
    - "ALB tự nhân đôi số instance ngay lập tức"
    - "RDS tự chuyển sang region khác"
  answer: 0
  why: "Chạy Multi-AZ chưa đủ: còn phải dự phòng công suất. Với 2 AZ, mỗi AZ chỉ nên dùng dưới 50% công suất. ASG cần thời gian tạo thêm, và RDS không tự chuyển region."
  wrong:
    - "Multi-AZ chỉ bảo đảm còn nơi để chạy; 70% cộng 70% thì vượt sức của một AZ."
    - "ALB chỉ chia request, không tạo instance; thêm máy là việc của Auto Scaling group và mất vài phút."
    - "RDS Multi-AZ failover sang standby ở AZ khác trong cùng region, không tự sang region khác."
---

## Trả lời ngắn

AZ là một cụm data center tách biệt trong region. Mỗi tầng chạy ở ít nhất hai AZ thì mất một AZ vẫn chạy được.

```mermaid
flowchart TD
  L["ALB"] --> A["AZ-a: App + RDS primary"]
  L --> B["AZ-b: App + RDS standby"]
```

**3 ý phải nói:**

1. ALB, ASG hoặc ECS, RDS đều trải nhiều AZ.
2. Dự phòng đủ công suất khi mất một AZ.
3. Thứ nào chỉ ở một AZ là điểm chết đơn.

## 1. Từng tầng

- ALB và ASG hoặc ECS: subnet ở nhiều AZ.
- RDS Multi-AZ failover. S3 và DynamoDB đã trải nhiều AZ sẵn.
- ElastiCache cần replica ở AZ khác.
- NAT gateway: mỗi AZ một cái (hoặc một regional NAT gateway), nếu không, AZ còn lại mất đường ra internet.

## 2. Khi một AZ sập

- Instance trong AZ đó mất; ALB ngừng gửi traffic tới (health check).
- ASG tạo bù ở AZ còn lại, mất vài phút. Lúc AZ sập, ai cũng xin máy cùng lúc nên có thể không đủ: chạy sẵn đủ máy (static stability) chắc hơn trông vào scale.
- RDS failover khoảng một đến hai phút: có lỗi tạm, connection đứt, app cần retry.
- Công suất: 2 AZ thì mỗi AZ phải gánh được 100% tải; 3 AZ thì mỗi AZ gánh khoảng 50%.

## 3. Vượt AZ

Region sập rất hiếm. Muốn chịu cả việc đó thì phải multi-region, đắt và phức tạp. Chốt RTO và RPO trước khi chọn.

## Câu hỏi nối tiếp

- **Test thế nào?** Fault Injection Service hoặc tập failover RDS định kỳ.
- **Multi-AZ có tốn thêm?** Có: instance dự phòng và data transfer giữa các AZ.
- **Bẫy:** "Có ASG là HA" nhưng ASG chỉ gắn một subnet. Mất AZ đó là mất hết.
