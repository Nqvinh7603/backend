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

**Session Manager** (thuộc AWS Systems Manager) mở shell qua **SSM Agent**, agent **tự gọi ra** AWS. Không port 22, không bastion (máy nhảy), không khoá SSH; **IAM** quyết ai vào, **CloudTrail** ghi ai mở phiên.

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

## 1. Cần gì để chạy?

Như lễ tân gọi điện ra cho bạn, thay vì để cửa sau mở.

- SSM Agent (có sẵn trên Amazon Linux, Ubuntu AMI).
- Instance profile có `AmazonSSMManagedInstanceCore`.
- Đường ra HTTPS tới `ssm` và `ssmmessages`: NAT hoặc **interface VPC endpoint**. Agent cũ hơn 3.3.40 cần thêm `ec2messages`.
- Máy của bạn: AWS CLI kèm **Session Manager plugin**, thiếu là `start-session` báo lỗi.

## 2. Tunnel tới RDS thế nào?

```bash
aws ssm start-session --target i-0abc123 \
  --document-name AWS-StartPortForwardingSessionToRemoteHost \
  --parameters host=db.xxx.rds.amazonaws.com,portNumber=5432,localPortNumber=5432
psql -h localhost -p 5432 -U app    # DB vẫn private, không mở gì thêm
```

## 3. Khi nào vẫn dùng SSH?

- Tool cần SSH thật (Ansible, `scp`): chạy SSH **xuyên qua** Session Manager, vẫn không mở port.
- Không cài được agent: **EC2 Instance Connect Endpoint** cho SSH vào private subnet không cần bastion.

## Câu hỏi nối tiếp

- **Giới hạn ai vào máy nào?** IAM policy theo tag instance, ví dụ chỉ `Env=dev`.
- **Log có lộ secret?** Có thể; mã hoá bằng KMS. Phiên port forwarding và SSH không có log nội dung, chỉ có dòng CloudTrail.
- **Bẫy:** gắn role SSM nhưng quên đường ra cho agent, máy không bao giờ online.
