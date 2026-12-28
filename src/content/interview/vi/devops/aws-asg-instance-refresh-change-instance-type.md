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

Tạo version launch template mới với type mới, rồi chạy instance refresh. Máy mới qua health check của ALB thì máy cũ mới được rút ra và tắt.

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
3. Drain cộng graceful shutdown.

## 1. Đổi instance type bằng instance refresh

Lệnh đầu chép version 3 của launch template thành version mới (ở đây là 4), chỉ khác instance type. Lệnh sau bảo ASG thay máy theo version đó.

```bash
aws ec2 create-launch-template-version --launch-template-id lt-0abc \
  --source-version 3 --launch-template-data '{"InstanceType":"m7i.large"}'
aws autoscaling start-instance-refresh --auto-scaling-group-name order-api \
  --desired-configuration '{"LaunchTemplate":{"LaunchTemplateId":"lt-0abc","Version":"4"}}' \
  --preferences '{"MinHealthyPercentage":100,"MaxHealthyPercentage":150,"InstanceWarmup":180,"AutoRollback":true}'
```

Với 4 máy, max 150% cho phép chạy tạm tới 6 máy, còn min 100% giữ luôn đủ 4 máy khỏe, nên sức tải không tụt.

## 2. Health check và graceful shutdown để không rớt request

ASG mặc định chỉ xem EC2 còn sống, nên phải bật health check kiểu ELB để biết app đã trả lời được chưa. `InstanceWarmup` đặt dài hơn thời gian JVM khởi động.

Ở đầu tắt máy, deregistration delay của target group (mặc định 300 giây) chờ request đang dở. Spring Boot cũng phải tắt êm: từ bản 3.4 `server.shutdown=graceful` là mặc định, bản cũ hơn thì tự khai.

## 3. Auto rollback và checkpoint khi refresh lỗi

`AutoRollback: true` đưa nhóm về cấu hình cũ khi refresh thất bại, gắn thêm CloudWatch alarm cũng được. Nó không chạy nếu ASG đang dùng version `$Latest` hoặc `$Default`.

Muốn tự soát giữa chừng thì đặt `CheckpointPercentages` ở 25%, tức dừng sau máy đầu tiên trong 4 máy. Sang Graviton (ARM) thì đổi cả AMI.

## Câu hỏi nối tiếp

- **Chỉ có một EC2, không ASG?** Phải stop máy mới đổi được type, xem [đổi cỡ một EC2](https://steelreed.com/interview/devops/aws-ec2-resize-instance-safely/).
- **ASG đang min = max = 1?** Đặt `MinHealthyPercentage` 100 và ghi rõ `MaxHealthyPercentage`: ASG dựng máy mới trước, nhóm tạm có 2 máy, nên nâng max lên 2 cho chắc. Bỏ trống `MaxHealthyPercentage` thì máy duy nhất bị tắt cùng lúc dựng máy mới.
- **Bẫy:** Sửa launch template xong mà ASG vẫn trỏ version cũ thì refresh vẫn dựng lại type cũ.
