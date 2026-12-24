---
title: "Làm sao giảm hoá đơn AWS? NAT gateway và data transfer là cái bẫy gì?"
level: senior
access: pro_only
order: 1410
subtopic: aws-ops
tags: [aws, cost, finops]
related: [aws-vpc-subnet-security-group, aws-ec2-auto-scaling-alb-spring-boot]
quiz:
  question: "Hoá đơn tăng vì app trong private subnet tải nhiều dữ liệu từ S3 qua NAT gateway. Cách sửa rẻ nhất?"
  options:
    - "Mua thêm NAT gateway cho mỗi AZ"
    - "Chuyển app sang public subnet"
    - "Nén dữ liệu bằng tay trước khi upload"
    - "Thêm S3 gateway endpoint để traffic đi thẳng, không qua NAT"
  answer: 3
  why: "Gateway endpoint cho S3 không tốn phí giờ và đưa traffic S3 qua mạng nội bộ AWS, không tính phí xử lý của NAT. Thêm NAT chỉ làm tiền tăng lên, public subnet làm lộ instance."
  wrong:
    - "Mỗi NAT gateway tính thêm phí theo giờ, còn phí xử lý theo GB cho traffic S3 vẫn y nguyên."
    - "Tránh được NAT nhưng instance lộ ra internet. Gateway endpoint cũng bỏ được phí NAT mà subnet vẫn private."
    - "Nén chỉ bớt được một phần dung lượng. Mỗi GB còn lại vẫn đi qua NAT và vẫn bị tính phí xử lý."
---

## Trả lời ngắn

Hoá đơn tăng vì trả tiền cho thứ chạy mà không ai dùng. Giảm theo thứ tự: tắt cái thừa, thu nhỏ cho vừa, rồi mới cam kết dài hạn.

| Cách | Hợp khi |
|---|---|
| Right-sizing | instance dùng CPU thấp |
| Savings Plans | tải nền ổn định |
| Spot | việc chịu được bị ngắt |
| Lifecycle S3 | dữ liệu ít đọc |

**3 ý phải nói:**

1. Đo trước, right-size theo metric thật.
2. Cam kết Savings Plans sau khi đã thu nhỏ.
3. NAT gateway và data transfer tính theo GB.

## 1. Đo trước

Gắn tag theo team và môi trường, xem Cost Explorer, đặt AWS Budgets để được báo sớm. Compute Optimizer gợi ý cỡ instance.

## 2. Giảm chi phí

- Right-size, tắt dev và staging ngoài giờ.
- Savings Plans hoặc Reserved cho tải nền ổn định. Spot cho batch và worker.
- Dọn snapshot cũ, EBS không gắn, log không retention.

## 3. Chi phí ẩn

- **NAT gateway** tính theo giờ và theo mỗi GB đi qua. App ở private subnet kéo S3, ECR, DynamoDB qua NAT sẽ rất tốn: dùng **VPC endpoint**. Gateway endpoint của S3 và DynamoDB không tốn phí giờ. Interface endpoint (ECR, SQS, Secrets Manager) thì tính theo giờ và theo GB, nên chỉ đáng khi traffic đủ lớn.
- Data transfer ra internet, giữa AZ và giữa region đều có phí.

## Câu hỏi nối tiếp

- **Graviton là gì?** Instance ARM của AWS, thường rẻ hơn cho cùng hiệu năng; cần image arm64.
- **Dev có cần NAT riêng?** Dùng chung một NAT cho dev, không cần mỗi AZ một cái.
- **Bẫy:** mua Savings Plans trước khi right-size. Bạn cam kết trả tiền cho cỡ máy thừa.
