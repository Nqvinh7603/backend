---
status: hidden
title: "Vào EC2 trong private subnet: dùng SSM Session Manager hay SSH qua bastion? Mở tunnel tới RDS thế nào mà không mở port 22?"
level: mid
access: pro
order: 1410
subtopic: aws-deep
tags: [aws, ssm, ssh, security]
posts: []
related: [ssh-hardening-ufw-fail2ban, aws-vpc-subnet-security-group, aws-iam-role-for-ec2-no-access-keys]
quiz:
  question: "Instance trong private subnet không có NAT, không có VPC endpoint, đã gắn role SSM. Session Manager báo instance không online. Vì sao?"
  options:
    - "Security group chưa mở port 22 inbound"
    - "Session Manager chỉ chạy với instance có public IP"
    - "Thiếu cặp khoá SSH trên instance"
    - "SSM Agent không gọi ra được endpoint của SSM: cần NAT hoặc interface endpoint"
  answer: 3
  why: "Agent tự gọi ra ngoài tới ssm và ssmmessages qua HTTPS 443. Không có đường ra (NAT hoặc VPC endpoint) thì instance không đăng ký được. Session Manager không cần port 22, public IP hay khoá SSH."
  wrong:
    - "Session Manager không dùng SSH. Agent tự gọi ra qua HTTPS 443 nên không cần mở inbound nào."
    - "Instance private vẫn dùng được, miễn agent có đường ra tới SSM qua NAT hoặc VPC endpoint."
    - "Session Manager xác thực bằng IAM, không dùng cặp khoá SSH."
---

## Trả lời ngắn

SSM Agent trên máy tự gọi ra AWS, Session Manager mở shell qua kết nối đó. Khỏi cần port 22, bastion (máy nhảy) hay khoá SSH.

| | Bastion + SSH | Session Manager |
|---|---|---|
| Port inbound | 22 trên bastion | không |
| Ai được vào | ai giữ khoá | IAM policy |
| Ghi lại | tự lo | CloudTrail; log lệnh ra S3/CloudWatch nếu bật |
| Phải vá, trông | bastion | không có máy thêm |

**3 ý phải nói:**

1. Không port 22, không khoá SSH.
2. Quyền theo IAM, CloudTrail ghi lại.
3. Agent cần đường ra 443.

## 1. Sửa lỗi `TargetNotConnected` của Session Manager

Gõ `aws ssm start-session` thì nhận `TargetNotConnected`, trong khi console EC2 vẫn báo running. AWS không tự gọi vào máy: agent phải gọi ra và đăng ký trước. Vậy nên kiểm ba thứ trên máy đó:

- SSM Agent đang chạy (có sẵn trên AMI Amazon Linux và Ubuntu).
- Instance profile có `AmazonSSMManagedInstanceCore`.
- HTTPS 443 ra được `ssm` và `ssmmessages`, qua NAT hoặc interface VPC endpoint. Agent cũ hơn 3.3.40 cần thêm `ec2messages`.

Còn laptop của bạn cần AWS CLI kèm Session Manager plugin, thiếu plugin thì `start-session` cũng lỗi.

## 2. Mở tunnel tới RDS bằng SSM port forwarding

```bash
aws ssm start-session --target i-0abc123 \
  --document-name AWS-StartPortForwardingSessionToRemoteHost \
  --parameters host=db.xxx.rds.amazonaws.com,portNumber=5432,localPortNumber=5432
psql -h localhost -p 5432 -U app    # DB vẫn private, không mở gì ra internet
```

Kết nối tới RDS đi ra từ EC2, nên security group của RDS phải cho EC2 đó vào port 5432.

## 3. Khi nào vẫn cần SSH

Ansible và `scp` nói chuyện bằng SSH thật. Cho SSH chạy xuyên qua Session Manager là dùng được, vẫn không mở port. Máy nào không cài được agent thì dùng EC2 Instance Connect Endpoint để SSH vào private subnet, cũng khỏi cần bastion.

## Câu hỏi nối tiếp

- **Giới hạn ai vào máy nào?** IAM policy theo tag instance, ví dụ chỉ cho `Env=dev`.
- **Log phiên có lộ secret không?** Có thể, nên mã hoá bằng KMS. Phiên port forwarding và SSH không có log nội dung, chỉ có dòng CloudTrail.
- **Bẫy:** Gắn role SSM xong mà subnet không có NAT hay endpoint thì máy không bao giờ online, và mở port 22 cũng chẳng giúp gì.
