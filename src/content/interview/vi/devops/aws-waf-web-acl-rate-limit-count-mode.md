---
title: "AWS WAF chặn được gì mà security group không chặn được? Bật rule mới thế nào để không chặn nhầm khách?"
level: mid
order: 1460
subtopic: aws-deep
access: pro
tags: [aws, waf, security, alb, cloudfront]
related: [aws-vpc-subnet-security-group, aws-alb-vs-nlb-vs-api-gateway, cloudfront-alb-s3-oac-caching-invalidation]
quiz:
  question: "Bạn sắp thêm managed rule group vào web ACL của ALB đang chạy prod. Bước an toàn nhất?"
  options:
    - "Bật Block ngay vì rule do AWS viết nên không chặn nhầm"
    - "Đặt default action là Block rồi mở dần"
    - "Thay hết security group bằng WAF"
    - "Chạy ở chế độ Count, xem log và metric, rồi mới chuyển sang Block"
  answer: 3
  why: "Rule có sẵn vẫn có thể khớp nhầm request hợp lệ, như form chứa đoạn HTML. Count chỉ đếm, không chặn, nên thấy được request nào sẽ bị chặn trước khi bật thật."
  wrong:
    - "Managed rule vẫn có thể khớp nhầm request hợp lệ, như form chứa đoạn HTML. Bật Block ngay là chặn luôn khách thật."
    - "Default action Block chặn mọi request không khớp rule Allow nào, tức gần như cả site ngay lập tức."
    - "WAF chỉ lọc HTTP ở ALB. Security group vẫn cần để chặn theo IP và port cho mọi traffic khác."
---

## Trả lời ngắn

**WAF** đọc nội dung HTTP (tầng 7): URL, header, body. **Security group** chỉ xét IP, port và giao thức.

| | Security group | AWS WAF |
|---|---|---|
| Nhìn vào | IP, port | request HTTP |
| Chặn SQL injection | không | có |
| Giới hạn số request | không | có, rate-based rule |
| Gắn vào | EC2, ALB, RDS... | CloudFront, ALB, API Gateway REST... |

**3 ý phải nói:**

1. Tầng 7, không thay security group.
2. Managed rule trước, rule riêng sau.
3. Count trước, Block sau.

## 1. Web ACL hoạt động thế nào?

Như bảo vệ cầm danh sách việc phải kiểm: kiểm từ trên xuống, gặp Allow hoặc Block là dừng.

- Rule chạy theo **priority**, số nhỏ trước. Không rule nào chốt thì dùng **default action**.
- **Managed rule group**: bộ rule AWS viết sẵn cho lỗi web phổ biến, SQL injection.
- **Rate-based rule**: một IP vượt ngưỡng trong cửa sổ 1, 2, 5 hoặc 10 phút thì bị chặn tới khi giảm.

## 2. Bật rule mới an toàn thế nào?

1. Thêm rule ở chế độ **Count**.
2. Bật log, xem request khớp trong giờ cao điểm.
3. Rule nào khớp nhầm thì giữ Count hoặc thêm ngoại lệ hẹp.
4. Chuyển Block, theo dõi số 403.

## 3. Đặt ở đâu?

Có CloudFront thì gắn ở CloudFront để chặn sớm; web ACL này phải tạo ở `us-east-1`. Nhớ chặn đường đi thẳng vào ALB, nếu không kẻ tấn công vòng qua WAF.

## Câu hỏi nối tiếp

- **WAF có chống DDoS không?** Rate rule đỡ được tầng 7. Tầng 3 và 4 là việc của AWS Shield; bản Standard có sẵn, miễn phí.
- **Khách báo 403 lạ?** Tìm request trong log WAF, xem rule nào chặn.
- **Bẫy:** coi WAF là bản vá. Code vẫn phải dùng query có tham số.
