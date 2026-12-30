---
title: "Resize EC2 không downtime: từ đổi instance type đến instance refresh"
description: "Đổi cỡ một EC2 thì phải dừng máy, không có cách nào khác. Muốn khách không thấy gì, bạn dựng máy mới bên cạnh rồi chuyển traffic sang, hoặc để Auto Scaling Group làm bằng instance refresh. Bài có đủ lệnh và những chỗ hay rớt request."
date: 2026-12-13
area: devops-tooling
level: mid
access: free
kind: practice
series: backend-advanced
tags: [aws, ec2, auto-scaling, alb, instance-refresh, zero-downtime]
---

:::summary
Đổi type của một EC2 bắt buộc phải stop, nên chỉ có một máy thì chắc chắn có vài phút app ngừng chạy. Muốn tránh thì đặt load balancer phía trước, dựng máy mới, chờ nó khoẻ rồi mới rút máy cũ ra. Có Auto Scaling Group thì instance refresh làm việc đó giúp bạn.
:::

App chạy trên một máy `t3.medium`, CPU thường xuyên 90%. Bạn muốn lên `m7i.large`, mở console, tìm được mục "Change instance type" và thấy nó không bấm được. Phải stop máy trước, mà stop là app ngừng phục vụ.

## Kiểm tra driver, AMI và ổ đĩa trước khi đổi instance type

**Xem máy cũ và máy mới có cùng loại chip và cùng nền Nitro không, vì thiếu driver thì máy có thể không boot.**

| Chuyển từ, sang | Việc phải làm |
| --- | --- |
| `t3` sang `m7i` | Không cần gì thêm, cùng x86 và Nitro |
| `t2`, `m4` sang Nitro | Cài trước driver ENA và NVMe, xem `fstab` có ghi cứng tên ổ đĩa không, vì tên sẽ đổi |
| Sang Graviton (`m7g`) | Chip ARM: dùng AMI ARM, dựng máy mới |

Dữ liệu trên ổ instance store mất sạch khi stop, chỉ ổ EBS là còn.

## Đổi instance type khi chỉ có một máy EC2

**App nội bộ hay web vắng khách ban đêm thì dừng máy vài phút vào giờ vắng là cách hợp lý.**

Tạo AMI trước để khôi phục được nếu hỏng, và kiểm tra máy có Elastic IP. Không có thì máy nhận IP công khai mới, còn DNS vẫn trỏ vào IP cũ.

```bash
aws ec2 stop-instances --instance-ids i-0abc
aws ec2 wait instance-stopped --instance-ids i-0abc
aws ec2 modify-instance-attribute --instance-id i-0abc --instance-type Value=m7i.large
aws ec2 start-instances --instance-ids i-0abc
```

Máy lên rồi thì mở app bằng tên miền thật. Chữ "running" chỉ cho biết máy đã bật, chưa cho biết app đã chạy.

## Thay máy EC2 sau ALB mà không downtime

**Không được ngừng thì để yên máy cũ, dựng máy mới bên cạnh, chờ healthy rồi mới rút máy cũ ra.**

1. Tạo AMI từ máy cũ, launch máy `m7i.large` từ AMI đó.
2. Đăng ký máy mới vào target group, chờ healthy.
3. Deregister máy cũ. ALB chờ request đang chạy xong, mặc định 300 giây (deregistration delay).
4. Xem lỗi và độ trễ vài phút, ổn thì terminate máy cũ.

Lệnh `create-image` mặc định reboot máy. Chạy nó trên máy duy nhất đang phục vụ thì phải thêm `--no-reboot`, và chấp nhận dữ liệu chưa kịp ghi xuống đĩa sẽ không có trong ảnh.

## Đổi launch template và chạy instance refresh cho ASG

**Với Auto Scaling Group (ASG), tạo version launch template mới rồi chạy instance refresh để nó thay dần các máy.**

```bash
aws ec2 create-launch-template-version --launch-template-id lt-0abc \
  --source-version 3 --launch-template-data '{"InstanceType":"m7i.large"}'
aws autoscaling start-instance-refresh --auto-scaling-group-name order-api \
  --desired-configuration '{"LaunchTemplate":{"LaunchTemplateId":"lt-0abc","Version":"4"}}' \
  --preferences '{"MinHealthyPercentage":100,"MaxHealthyPercentage":150,"InstanceWarmup":180,"AutoRollback":true}'
```

- Hai số 100 và 150 giữ đủ máy khoẻ và cho dựng dư ra. Bỏ trống thì máy cũ bị tắt cùng lúc với dựng máy mới, nên có lúc thiếu máy.
- Máy mới không qua health check thì ASG thử tới một giờ rồi `AutoRollback` mới chạy. Lần đầu hãy theo dõi tới khi máy đầu tiên healthy.
- Nhóm phải trỏ vào một số version cụ thể. Trỏ vào `$Latest` hay `$Default` thì rollback không chạy được.

## Sửa lỗi 502 khi thay máy: graceful shutdown và health check

**Lỗi 502 khi thay máy thường do app cũ tắt quá nhanh hoặc máy mới nhận request quá sớm.**

| Dấu hiệu | Cách sửa |
| --- | --- |
| Request đang chạy bị cắt | Spring Boot từ 3.4 mặc định chờ xong mới tắt. Bản cũ đặt `server.shutdown=graceful` |
| Máy mới nhận request khi chưa nối được database | Health check trỏ vào `/actuator/health`. ASG thì bật thêm health check kiểu ELB, vì mặc định nó chỉ nhìn trạng thái EC2 |
| Database chết một lúc, ASG thay hết máy | Tách một health group không gồm database cho ASG |
| Máy mới bị thay liên tục | `InstanceWarmup` và grace period phải dài hơn thời gian JVM khởi động |
| Khách bị đăng xuất hàng loạt | Đưa session từ RAM ra Redis |

Muốn gõ thử thì có [AWS lab trên SteelReed](https://steelreed.com/project/?tab=aws-labs). Hai câu phỏng vấn hay gặp: [đổi cỡ một EC2 an toàn](https://steelreed.com/interview/devops/aws-ec2-resize-instance-safely/) và [đổi type cho cả nhóm sau ALB](https://steelreed.com/interview/devops/aws-asg-instance-refresh-change-instance-type/).

## Bài tập

### Bài 1: Instance refresh gây downtime khi ASG có một máy

ASG đặt `min = max = desired = 1`. Bạn chạy instance refresh, không truyền `--preferences`, và app ngừng một lúc. Vì sao, sửa thế nào?

::::deep[Lời giải Bài 1]
Không truyền gì thì ASG tắt máy cũ cùng lúc với dựng máy mới. Nhóm có đúng một máy nên trong lúc máy mới khởi động không còn máy nào phục vụ.

Đặt `MinHealthyPercentage` là 100 và ghi rõ `MaxHealthyPercentage`, ví dụ 200. Khi đó ASG dựng máy mới trước, chờ nó khoẻ rồi mới tắt máy cũ, trong lúc thay thì nhóm tạm có hai máy. Muốn chắc hơn thì nâng `max` lên 2 trước khi chạy, xong trả về 1. Xem thêm [đổi instance type cho cả ASG](https://steelreed.com/interview/devops/aws-asg-instance-refresh-change-instance-type/).
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| instance type | /ˈɪnstəns taɪp/ | cấu hình máy EC2 (CPU, RAM) | "Changing the instance type requires stopping the instance." |
| launch template | /lɔːntʃ ˈtemplət/ | mẫu cấu hình để ASG dựng máy | "We bumped the instance type in a new launch template version." |
| instance refresh | /ˈɪnstəns rɪˈfreʃ/ | ASG thay dần các máy theo cấu hình mới | "An instance refresh replaced the fleet with no downtime." |
| deregistration delay | /diːˌredʒɪˈstreɪʃn dɪˈleɪ/ | thời gian ALB chờ request cũ chạy xong | "The deregistration delay lets in-flight requests finish." |
| graceful shutdown | /ˈɡreɪsfl ˈʃʌtdaʊn/ | tắt app sau khi xử lý xong request đang chạy | "Graceful shutdown avoids 502s during the swap." |
