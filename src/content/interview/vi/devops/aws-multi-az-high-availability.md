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

## 1. Vài phút đầu sau khi AZ-a mất

Health check hỏng, ALB thôi gửi request sang AZ-a. RDS chuyển sang standby ở AZ-b trong khoảng một đến hai phút, connection cũ đứt hết, app phải retry. Auto Scaling group bắt đầu tạo máy bù ở AZ-b, cũng mất vài phút.

## 2. Mỗi AZ đang chạy 70% thì không đủ

Hai AZ cùng ở mức 70%, mất một bên thì bên kia phải gánh 140% và quá tải. Hai AZ thì mỗi bên phải gánh được toàn bộ tải, tức bình thường dùng dưới 50%. Ba AZ thì mỗi bên chỉ cần gánh được nửa tổng tải.

Đừng trông vào việc tạo thêm máy: lúc đó ai cũng xin, AWS có thể không còn đủ. Chạy sẵn đủ máy chắc hơn, cách này gọi là static stability.

## 3. Những chỗ hay nằm ở một AZ

- NAT gateway: mỗi AZ một cái, hoặc một regional NAT gateway. Chỉ có một cái ở AZ-a thì AZ-b mất luôn đường ra internet.
- ElastiCache: cần replica ở AZ khác.
- ALB, ASG, ECS: khai subnet ở nhiều AZ.
- RDS: bật Multi-AZ.

S3 và DynamoDB đã trải nhiều AZ sẵn.

## 4. Cả region sập

Rất hiếm, và muốn chịu được thì phải chạy multi-region, đắt hơn nhiều. Chốt trước được ngừng bao lâu (RTO), được mất bao nhiêu dữ liệu (RPO).

## Câu hỏi nối tiếp

- **Test thế nào?** Dùng Fault Injection Service hoặc tập failover RDS định kỳ.
- **Multi-AZ có tốn thêm?** Có: instance dự phòng và data transfer giữa các AZ.
- **Bẫy:** Có Auto Scaling group nhưng chỉ gắn một subnet. Subnet nằm trong đúng một AZ, AZ đó sập là mất hết.
