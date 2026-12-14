---
title: "Resize EC2 không downtime: từ đổi instance type đến instance refresh"
description: "Đổi instance type của một EC2 luôn phải stop máy. Muốn không downtime thì cần ít nhất hai máy sau load balancer: dựng máy mới, chuyển traffic, tắt máy cũ, hoặc để Auto Scaling Group làm việc đó bằng instance refresh. Các bước, lệnh và những chỗ hay rớt request."
date: 2026-12-13
area: devops-tooling
level: mid
access: free
kind: practice
series: backend-advanced
tags: [aws, ec2, auto-scaling, alb, instance-refresh, zero-downtime]
---

:::summary
```mermaid
flowchart LR
  A["1 EC2"] -->|"stop, đổi type, start"| D["Downtime vài phút"]
  B["ALB + nhiều EC2"] -->|"máy mới vào, máy cũ ra"| Z["Không downtime"]
  Z --> I["ASG: instance refresh làm tự động"]
```

- Một EC2 đơn lẻ: đổi type **bắt buộc stop**, nên luôn có downtime.
- Không downtime cần **ít nhất hai máy sau load balancer**.
- Có ASG: sửa **launch template**, chạy **instance refresh**.
- Không rớt request nhờ **health check, drain và graceful shutdown**.

**Đọc tiếp nếu:** app của bạn chạy trên EC2 và sắp phải nâng cấu hình.
:::

## 1. Vấn đề

App chạy trên một `t3.medium`, CPU thường xuyên 90%. Cần lên `m7i.large`. Trên console có nút "Change instance type", nhưng nút đó chỉ bấm được khi máy **đã stop**. Stop là app ngừng phục vụ.

## 2. Ba mức, từ dễ đến chắc

### 2.1 Một máy: chấp nhận vài phút downtime

Stop, đổi type, start. Làm lúc vắng, tạo AMI trước, và gắn **Elastic IP** để IP không đổi.

```bash
aws ec2 stop-instances --instance-ids i-0abc
aws ec2 wait instance-stopped --instance-ids i-0abc
aws ec2 modify-instance-attribute --instance-id i-0abc --instance-type Value=m7i.large
aws ec2 start-instances --instance-ids i-0abc
```

### 2.2 Hai máy sau ALB: đổi bằng tay

Ý tưởng: không sửa máy đang chạy, **dựng máy mới** rồi chuyển traffic.

1. Tạo AMI từ máy cũ, launch máy mới type `m7i.large` từ AMI đó.
2. Đăng ký máy mới vào target group, chờ **healthy**.
3. Deregister máy cũ. ALB ngừng gửi request mới và chờ request đang chạy xong (**deregistration delay**).
4. Soát metric vài phút rồi mới terminate máy cũ.

### 2.3 Auto Scaling Group: để AWS làm

Đổi type trong **launch template**, rồi bảo ASG thay dần toàn bộ máy:

```bash
aws ec2 create-launch-template-version --launch-template-id lt-0abc \
  --source-version 3 --launch-template-data '{"InstanceType":"m7i.large"}'
aws autoscaling start-instance-refresh --auto-scaling-group-name order-api \
  --desired-configuration '{"LaunchTemplate":{"LaunchTemplateId":"lt-0abc","Version":"4"}}' \
  --preferences '{"MinHealthyPercentage":100,"MaxHealthyPercentage":150,"InstanceWarmup":180,"AutoRollback":true}'
```

`MaxHealthyPercentage: 150` cho phép dựng máy mới **trước** khi tắt máy cũ, nên sức tải không giảm. Máy mới không qua health check thì refresh dừng và quay về version cũ.

## 3. Những chỗ hay rớt request

| Chỗ | Triệu chứng | Sửa |
| --- | --- | --- |
| Health check trỏ `/` | máy "healthy" khi app chưa nối được DB | trỏ `/actuator/health` |
| Warmup ngắn hơn lúc JVM khởi động | máy mới bị thay liên tục | `InstanceWarmup` và grace period đủ dài |
| App tắt ngay khi nhận SIGTERM | lỗi 502 lúc thay máy | `server.shutdown=graceful` |
| Session lưu trong RAM | người dùng bị đăng xuất | session ở Redis hoặc JWT |
| Đổi sang Graviton (`m7g`) | máy không boot | đổi cả AMI sang ARM |
| Loại cũ (`t2`, `m4`) sang Nitro (`t3`, `m7i`) | máy không boot hoặc mất mạng | cài driver ENA và NVMe trước; xem tên ổ đĩa trong `fstab` |
| Ổ instance store | mất dữ liệu sau stop rồi start | để dữ liệu trên EBS; backup trước khi stop |

## 4. Bài tập

### Bài 1: ASG một máy

ASG đặt `min = max = desired = 1`. Bạn chạy instance refresh và thấy app vẫn rớt một lúc. Vì sao, sửa thế nào?

::::deep[Lời giải Bài 1]
Max = 1 nên ASG không dựng được máy thứ hai, buộc phải tắt máy cũ trước. Tạm tăng `max` lên 2 và đặt `MaxHealthyPercentage` trên 100 để máy mới lên trước; xong thì trả `max` về 1. Chi tiết: [đổi instance type cho cả ASG](https://steelreed.com/interview/devops/aws-asg-instance-refresh-change-instance-type/).
::::

## Tóm tắt

- Một EC2 thì đổi type luôn phải stop: chọn giờ vắng, có AMI và Elastic IP.
- Không downtime nghĩa là thay máy, không sửa máy: dựng mới, chuyển traffic, tắt cũ.
- Có ASG thì sửa launch template và chạy instance refresh, max healthy trên 100%.
- Health check thật, warmup đủ dài, drain và graceful shutdown giữ cho không rớt request.

Thực hành: [AWS lab trên SteelReed](https://steelreed.com/project/?tab=aws-labs) (chạy lệnh AWS CLI thật, chấm tự động). Câu phỏng vấn liên quan: [đổi cỡ một EC2 an toàn](https://steelreed.com/interview/devops/aws-ec2-resize-instance-safely/) · [instance refresh cho ASG](https://steelreed.com/interview/devops/aws-asg-instance-refresh-change-instance-type/) · [IP client sau ALB và NLB](https://steelreed.com/interview/devops/aws-alb-nlb-client-ip-preservation/).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| instance type | /ˈɪnstəns taɪp/ | cấu hình máy EC2 (CPU, RAM) | "Changing the instance type requires stopping the instance." |
| launch template | /lɔːntʃ ˈtemplət/ | mẫu cấu hình để ASG dựng máy | "We bumped the instance type in a new launch template version." |
| instance refresh | /ˈɪnstəns rɪˈfreʃ/ | ASG thay dần các máy theo cấu hình mới | "An instance refresh replaced the fleet with no downtime." |
| deregistration delay | /diːˌredʒɪˈstreɪʃn dɪˈleɪ/ | thời gian ALB chờ request cũ chạy xong | "The deregistration delay lets in-flight requests finish." |
| graceful shutdown | /ˈɡreɪsfl ˈʃʌtdaʊn/ | tắt app sau khi xử lý xong request đang chạy | "Graceful shutdown avoids 502s during the swap." |
