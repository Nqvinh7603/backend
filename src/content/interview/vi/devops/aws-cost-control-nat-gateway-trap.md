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

Tắt thứ không ai dùng, thu nhỏ máy cho vừa, rồi mới cam kết dài hạn. Soi riêng NAT gateway vì nó tính tiền theo từng GB.

| Cách | Hợp khi |
|---|---|
| Right-sizing | instance dùng CPU thấp |
| Savings Plans | tải nền ổn định |
| Spot | việc chịu được bị ngắt |
| Lifecycle S3 | dữ liệu ít đọc |

**3 ý phải nói:**

1. Đo trước, thu nhỏ theo metric thật.
2. Savings Plans mua sau cùng.
3. S3 đi qua VPC endpoint, tránh NAT.

## 1. Tìm khoản tốn tiền bằng Cost Explorer

Nhóm chi phí theo service rồi theo tag team và môi trường, bạn sẽ thấy khoản nào đang tăng và thuộc team nào. AWS Budgets báo khi chi vượt mức. Compute Optimizer gợi ý cỡ instance.

## 2. Tắt dev ngoài giờ và right-sizing production

Một tuần có 168 giờ. Dev và staging chỉ bật 12 giờ mỗi ngày làm việc là 60 giờ, bớt được khoảng 64% giờ máy. Dọn luôn snapshot cũ, EBS không gắn máy, log không đặt retention.

Production thì hạ cỡ máy theo CPU, memory thật. Khi tải nền đã ổn định mới mua Savings Plans hoặc Reserved. Batch và worker chạy lại được thì cho sang Spot.

## 3. Giảm phí NAT gateway bằng VPC endpoint

App ở private subnet thường gọi S3 qua NAT gateway. NAT tính theo giờ và thêm từng GB đi qua, nên đọc càng nhiều càng tốn.

Thêm gateway endpoint cho S3 và DynamoDB là traffic đi thẳng, không tốn phí giờ. ECR, SQS, Secrets Manager dùng interface endpoint, tính cả giờ lẫn GB nên chỉ đáng khi traffic lớn. Dữ liệu ra internet, sang AZ hay region khác cũng có phí.

## Câu hỏi nối tiếp

- **Graviton là gì?** Instance ARM của AWS, thường rẻ hơn cho cùng hiệu năng; cần image arm64.
- **Dev có cần NAT ở mỗi AZ?** Không, một NAT dùng chung là đủ.
- **Bẫy:** Mua Savings Plans trước rồi mới thu nhỏ máy thì vẫn trả đủ mức cam kết cho phần không còn dùng.
