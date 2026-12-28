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

WAF đọc nội dung HTTP (tầng 7): URL, header, body. Security group chỉ xét IP, port và giao thức.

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

## 1. `?id=1' OR '1'='1` đi qua port 443

Security group thấy port 443 đúng rule nên cho qua. WAF gắn ở ALB đọc cả URL, và rule SQL injection trả về 403.

## 2. Rule số nhỏ chạy trước

Rule nằm trong web ACL, xếp theo priority. Gặp Allow hoặc Block là dừng, không rule nào chốt thì dùng default action.

Bắt đầu bằng managed rule group, bộ rule AWS viết sẵn. Rồi thêm rate-based rule cho `/login`: IP vượt ngưỡng trong 1, 2, 5 hoặc 10 phút thì bị chặn tới khi giảm.

## 3. Biên tập viên lưu bài thì bị 403

Bài có đoạn HTML, managed rule tưởng là tấn công. Nên bật rule mới theo thứ tự:

1. Thêm rule ở chế độ Count, chỉ đếm.
2. Bật log, xem request khớp trong giờ cao điểm.
3. Rule nào khớp nhầm thì giữ Count hoặc thêm ngoại lệ hẹp.
4. Chuyển sang Block, theo dõi số 403.

## 4. Gắn ở CloudFront thì khoá luôn ALB

Gắn WAF ở CloudFront để chặn sớm; web ACL này phải tạo ở `us-east-1`. ALB còn mở ra internet thì kẻ tấn công gọi thẳng ALB là né được WAF.

## Câu hỏi nối tiếp

- **WAF có chống DDoS không?** Rate rule đỡ được tầng 7. Tầng 3 và 4 đã có AWS Shield Standard, miễn phí.
- **Khách báo 403 lạ?** Tìm request trong log WAF, xem rule nào chặn.
- **Bẫy:** Có WAF rồi để nguyên câu SQL nối chuỗi, payload viết lệch mẫu là có thể lọt. Code vẫn phải dùng query có tham số.
