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

Đổi type là **stop → đổi type → start**, mất vài phút. Trước: **tạo AMI hoặc snapshot**, kiểm **Elastic IP** (IP cố định). Sau: kiểm app, DNS và **CI runner** đã chạy lại chưa.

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

## 1. Các lệnh?

Giống chuyển nhà: chụp ảnh đồ đạc trước, giữ nguyên số nhà, dọn xong kiểm lại điện nước.

```bash
aws ec2 create-image --instance-id i-0abc --name pre-resize-2026-12-11  # mặc định reboot để ảnh nhất quán
aws ec2 stop-instances --instance-ids i-0abc
aws ec2 wait instance-stopped --instance-ids i-0abc
aws ec2 modify-instance-attribute --instance-id i-0abc --instance-type Value=t3.large
aws ec2 start-instances --instance-ids i-0abc
```

## 2. Cái gì giữ, cái gì mất?

| Thứ | Sau stop/start |
|---|---|
| Ổ EBS, Security Group, private IP | giữ nguyên |
| Public IP tự cấp | **đổi** |
| Elastic IP | giữ nguyên |
| Ổ instance store | **mất dữ liệu** |

Không đổi được từ x86 (t3) sang ARM Graviton (t4g) theo cách này: phải dựng máy mới. Từ t2/m4 lên máy Nitro (t3, m5) cần driver ENA và NVMe, thiếu là không boot.

## 3. Kiểm gì sau khi start?

- `systemctl status order-api`, health check qua domain thật.
- CI runner (GitLab Runner, GitHub runner) đã online lại, job thử chạy được.
- RAM mới: tăng `-Xmx` nếu muốn app dùng thêm RAM.
- Cảnh báo CloudWatch theo CPU còn đúng ngưỡng không.

## Câu hỏi nối tiếp

- **Không muốn downtime?** Dựng máy mới từ AMI với type lớn hơn, chuyển DNS hoặc load balancer sang, xem [đổi server bằng Route 53](https://steelreed.com/interview/devops/route53-records-ttl-server-migration/).
- **Máy T chậm dần dù tải không đổi?** Hết CPU credit ở chế độ `standard` (mặc định của t2); xem `CPUCreditBalance`. T3 mặc định `unlimited`: không bị bóp CPU nhưng tính thêm tiền khi vượt mức nền.
- **Start báo `InsufficientInstanceCapacity`?** AZ tạm hết type đó, máy vẫn stopped: thử lại hoặc chọn type khác.
- **Bẫy:** quên rằng không có Elastic IP thì DNS trỏ vào IP cũ, đã thuộc về người khác.
