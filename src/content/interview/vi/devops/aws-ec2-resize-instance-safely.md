---
status: hidden
title: "Cần nâng EC2 từ t3.small lên t3.large: làm thế nào an toàn, giữ nguyên địa chỉ IP và kiểm gì sau khi xong?"
level: mid
access: pro
order: 1360
subtopic: aws-ops
tags: [aws, ec2, operations, migration]
posts: []
related: [aws-cli-daily-commands, route53-records-ttl-server-migration, aws-ec2-auto-scaling-alb-spring-boot]
quiz:
  question: "Bạn stop rồi start EC2 để đổi instance type. Sau đó domain không vào được, dù app chạy bình thường. Nguyên nhân hay gặp nhất?"
  options:
    - "Đổi instance type làm mất toàn bộ dữ liệu trên ổ EBS gốc"
    - "Security Group bị reset về mặc định sau khi đổi type"
    - "Private IP đổi nên Nginx không còn nghe đúng địa chỉ"
    - "Public IP tự cấp đã đổi; cần Elastic IP hoặc cập nhật DNS"
  answer: 3
  why: "Public IPv4 tự cấp đổi sau mỗi lần stop/start; Elastic IP thì giữ nguyên. EBS, Security Group và private IP không đổi khi đổi type."
  wrong:
    - "Dữ liệu trên EBS vẫn còn sau stop/start; chỉ instance store mới mất."
    - "Security Group gắn với network interface của instance; stop/start hay đổi type không đụng tới nó."
    - "Private IP trong VPC giữ nguyên qua stop/start, nên Nginx vẫn nghe như cũ."
---

## Trả lời ngắn

Tắt máy, đổi type, bật lại, mất vài phút downtime. Trước đó tạo AMI hoặc snapshot và xem máy có Elastic IP (IP cố định) chưa. Bật lại rồi thì kiểm app, DNS và CI runner.

```mermaid
flowchart TD
  A["AMI hoặc snapshot EBS"] --> S["Stop instance"]
  S --> T["Đổi instance type"]
  T --> R["Start instance"]
  R --> V["Kiểm: IP, app, runner, cảnh báo"]
```

**3 ý phải nói:**

1. Backup trước, làm lúc vắng.
2. Không Elastic IP thì IP đổi.
3. Kiểm service chạy lại sau boot.

## 1. Các lệnh đổi instance type theo thứ tự

AWS chỉ cho đổi type khi máy đã tắt hẳn, vì thế có lệnh `wait` ở giữa. Để ý lệnh đầu tiên: `create-image` mặc định cũng reboot máy, nên giờ vắng tính từ đây.

```bash
aws ec2 create-image --instance-id i-0abc --name pre-resize-2026-12-11  # mặc định reboot để ảnh nhất quán
aws ec2 stop-instances --instance-ids i-0abc
aws ec2 wait instance-stopped --instance-ids i-0abc
aws ec2 modify-instance-attribute --instance-id i-0abc --instance-type Value=t3.large
aws ec2 start-instances --instance-ids i-0abc
```

## 2. Dữ liệu và IP sau khi stop/start

| Thứ | Sau stop/start |
|---|---|
| Ổ EBS, Security Group, private IP | giữ nguyên |
| Public IP tự cấp | đổi |
| Elastic IP | giữ nguyên |
| Ổ instance store | mất dữ liệu |

Từ x86 (t3) sang ARM Graviton (t4g) thì phải dựng máy mới. Từ t2 hay m4 lên máy Nitro (t3, m5) thì cần sẵn driver ENA và NVMe, thiếu là không boot.

## 3. Kiểm tra app và cấu hình heap sau khi đổi

Chạy `systemctl status order-api`, rồi gọi health check qua domain thật để kiểm luôn DNS. Nếu máy có GitLab Runner hay GitHub runner thì chạy thử một job.

RAM tăng nhưng `-Xmx` cố định thì heap vẫn như cũ, phải tự nâng. Xem lại cả ngưỡng cảnh báo CPU trên CloudWatch.

## Câu hỏi nối tiếp

- **Không muốn downtime?** Dựng máy lớn hơn từ AMI rồi chuyển DNS hoặc load balancer sang, xem [đổi server bằng Route 53](https://steelreed.com/interview/devops/route53-records-ttl-server-migration/).
- **Máy T chậm dần dù tải không đổi?** Hết CPU credit ở chế độ `standard` (mặc định của t2); xem `CPUCreditBalance`. T3 mặc định `unlimited`: không bị bóp CPU nhưng tính thêm tiền khi vượt mức nền.
- **Start báo `InsufficientInstanceCapacity`?** AZ tạm hết type đó, máy vẫn stopped. Thử lại hoặc chọn type khác.
- **Bẫy:** Quên kiểm Elastic IP. Máy lên bình thường nhưng DNS vẫn trỏ vào IP cũ, và IP đó có thể đã cấp cho người khác.
