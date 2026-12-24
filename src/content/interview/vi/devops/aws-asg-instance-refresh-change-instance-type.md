---
title: "App chạy nhiều EC2 sau ALB trong Auto Scaling Group. Đổi instance type cho cả nhóm mà không downtime thế nào?"
level: senior
access: pro
order: 1390
subtopic: aws-ops
tags: [aws, ec2, auto-scaling, alb, instance-refresh, zero-downtime]
posts: [resize-ec2-khong-downtime]
related: [aws-ec2-resize-instance-safely, aws-ec2-auto-scaling-alb-spring-boot, zero-downtime-rolling-update-graceful-shutdown]
quiz:
  question: "ASG có 4 instance, bạn chạy instance refresh với `MinHealthyPercentage = 100` và `MaxHealthyPercentage = 100`. Chuyện gì xảy ra?"
  options:
    - "AWS tự thêm instance mới trước rồi mới tắt instance cũ"
    - "Refresh không chạy được: không được tắt máy nào mà cũng không được thêm máy nào"
    - "Cả 4 instance được thay cùng lúc trong vài giây"
    - "ASG bỏ qua tham số và dùng mặc định 90%"
  answer: 0
  why: "Khi max được đặt tường minh mà không thể giữ cả min lẫn max, ASG dựng một máy mới trước rồi mới tắt máy cũ, tạm vượt desired. Bỏ trống max thì khác: ASG tắt và dựng cùng lúc. Đặt max 110–200 để thay nhiều máy một lượt."
  wrong:
    - "ASG không đứng im: khi không giữ được cả hai mức, nó ưu tiên đủ máy khoẻ và tạm vượt desired để dựng máy mới."
    - "Min 100% nghĩa là không lúc nào được thiếu máy khoẻ, nên không thể thay cả 4 máy cùng lúc."
    - "Giá trị đặt tường minh luôn được dùng; mặc định chỉ áp dụng khi bạn để trống."
---

## Trả lời ngắn

Tạo **launch template version mới** với type mới, rồi chạy **instance refresh**: ASG thay dần máy, máy mới qua **health check của ALB** mới thay tiếp, máy cũ được **drain** rồi tắt.

```mermaid
flowchart TD
  LT["Launch template v4: m7i.large"] --> IR["start-instance-refresh"]
  IR --> N["Dựng máy mới, chờ warmup"]
  N --> H{"ALB health check đạt?"}
  H -->|"đạt"| D["Deregister máy cũ, chờ drain, tắt"]
  D --> N
  H -->|"không"| RB["Dừng hoặc auto rollback"]
```

**3 ý phải nói:**

1. Đổi type ở launch template.
2. Thay dần, giữ đủ máy khỏe.
3. Drain + graceful shutdown.

## 1. Các lệnh?

```bash
aws ec2 create-launch-template-version --launch-template-id lt-0abc \
  --source-version 3 --launch-template-data '{"InstanceType":"m7i.large"}'
aws autoscaling start-instance-refresh --auto-scaling-group-name order-api \
  --desired-configuration '{"LaunchTemplate":{"LaunchTemplateId":"lt-0abc","Version":"4"}}' \
  --preferences '{"MinHealthyPercentage":100,"MaxHealthyPercentage":150,"InstanceWarmup":180,"AutoRollback":true}'
```

`MaxHealthyPercentage` trên 100: dựng máy mới trước, tắt máy cũ sau, nên sức tải không giảm lúc thay.

## 2. Để không rớt request

Giống đổi ca trực: người mới vào, nhận việc xong, người cũ mới về.

- ASG dùng health check kiểu **ELB**, không chỉ EC2 status.
- `InstanceWarmup` lớn hơn thời gian JVM khởi động.
- **Deregistration delay** của target group (mặc định 300 giây) cho request đang chạy xong.
- Spring Boot: `server.shutdown=graceful`.

## 3. Hỏng giữa chừng?

- `AutoRollback: true` (kèm CloudWatch alarm nếu muốn) quay về launch template cũ. Không rollback được nếu ASG đang dùng version `$Latest` hoặc `$Default`.
- `CheckpointPercentages` dừng ở 25% để soát metric trước khi đi tiếp.
- Đổi sang Graviton (ARM) thì cần AMI ARM: đổi cả AMI trong launch template.

## Câu hỏi nối tiếp

- **Chỉ có một EC2, không ASG?** Không đổi type mà không stop được, xem [đổi cỡ một EC2](https://steelreed.com/interview/devops/aws-ec2-resize-instance-safely/).
- **ASG đang min = max = 1?** Đặt `MinHealthyPercentage` 100 và `MaxHealthyPercentage` tường minh: ASG dựng máy mới trước rồi mới tắt máy cũ, tạm vượt cả max của nhóm. Bỏ trống max healthy thì máy duy nhất bị tắt trước.
- **Bẫy:** sửa launch template mà quên trỏ ASG sang version mới (hoặc `$Latest`): refresh dựng lại đúng type cũ.
