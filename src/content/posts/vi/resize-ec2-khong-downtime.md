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

App chạy trên một máy `t3.medium`, CPU thường xuyên 90%. Bạn muốn lên `m7i.large`, mở console, tìm được mục "Change instance type" và thấy nó không bấm được. Phải stop máy trước. Mà stop là app ngừng phục vụ.

## Kiểm tra driver, AMI và ổ đĩa trước khi đổi instance type

Làm việc này trước khi đụng tới máy đang chạy. Từ `t3` sang `m7i` thì yên tâm, cả hai đều là x86 và cùng nền Nitro. Từ đời cũ như `t2`, `m4` sang Nitro thì phải cài driver ENA và NVMe từ trước, rồi xem `fstab` có ghi cứng tên ổ đĩa không, vì tên ổ sẽ đổi. Thiếu thì máy có thể không boot hoặc lên mà không có mạng. Còn sang Graviton (`m7g`) là đổi sang chip ARM, phải dùng AMI ARM và dựng máy mới.

Xem luôn máy có ổ instance store không. Dữ liệu trên loại ổ này mất sạch khi stop, chỉ ổ EBS là còn.

## Đổi instance type khi chỉ có một máy EC2

Với app nội bộ hoặc web ít khách ban đêm, chọn giờ vắng rồi dừng máy vài phút là cách hợp lý. Tạo một AMI để khôi phục được nếu hỏng, rồi kiểm tra máy đã gắn Elastic IP chưa. Không có Elastic IP thì sau khi start máy nhận IP công khai mới, còn DNS vẫn trỏ vào IP cũ không còn là của bạn.

```bash
aws ec2 stop-instances --instance-ids i-0abc
aws ec2 wait instance-stopped --instance-ids i-0abc
aws ec2 modify-instance-attribute --instance-id i-0abc --instance-type Value=m7i.large
aws ec2 start-instances --instance-ids i-0abc
```

Máy lên rồi thì mở app bằng tên miền thật để kiểm tra. Chữ "running" trên console chỉ cho biết máy đã bật, chưa cho biết app đã chạy.

## Thay máy EC2 sau ALB mà không downtime

Khi không được phép ngừng dù chỉ vài phút, hãy để yên máy đang chạy và dựng một máy khác bên cạnh.

1. Tạo AMI từ máy cũ, launch máy `m7i.large` từ AMI đó.
2. Đăng ký máy mới vào target group, chờ tới khi báo healthy.
3. Deregister máy cũ. ALB thôi gửi request mới và chờ request đang chạy xong, khoảng chờ này gọi là deregistration delay, mặc định 300 giây.
4. Xem lỗi và độ trễ vài phút, ổn thì terminate máy cũ.

Ở bước 1 cần chú ý: lệnh `create-image` mặc định reboot máy để ảnh đĩa nhất quán. Chạy nó trên máy duy nhất đang phục vụ là bạn tự gây downtime. Thêm `--no-reboot`, và chấp nhận rằng dữ liệu chưa kịp ghi xuống đĩa sẽ không có trong ảnh.

## Đổi launch template và chạy instance refresh cho ASG

Auto Scaling Group (ASG) dựng máy theo launch template. Bạn tạo một version mới với type mới, rồi yêu cầu nó thay dần các máy đang có:

```bash
aws ec2 create-launch-template-version --launch-template-id lt-0abc \
  --source-version 3 --launch-template-data '{"InstanceType":"m7i.large"}'
aws autoscaling start-instance-refresh --auto-scaling-group-name order-api \
  --desired-configuration '{"LaunchTemplate":{"LaunchTemplateId":"lt-0abc","Version":"4"}}' \
  --preferences '{"MinHealthyPercentage":100,"MaxHealthyPercentage":150,"InstanceWarmup":180,"AutoRollback":true}'
```

Hai số 100 và 150 bảo ASG luôn giữ đủ máy khoẻ và được dựng dư ra trong lúc thay. Bỏ trống cả hai thì mặc định là tắt máy cũ cùng lúc với dựng máy mới, nên trong một lúc nhóm có ít máy phục vụ hơn bình thường.

Máy mới không qua health check thì ASG thử lại tới một giờ mới coi là thất bại, lúc đó `AutoRollback` mới đưa nhóm về version cũ. Lần đầu làm, hãy theo dõi tới khi máy đầu tiên healthy. Rollback cũng không chạy được nếu nhóm đang trỏ vào `$Latest` hay `$Default` thay vì một số version cụ thể.

## Sửa lỗi 502 khi thay máy: graceful shutdown và health check

Thay máy đúng các bước trên mà vẫn thấy vài lỗi 502 thì thường là do app tắt quá nhanh, request đang chạy dở bị cắt. Spring Boot từ 3.4 mặc định chờ request xong mới tắt; bản cũ hơn thì đặt `server.shutdown=graceful`.

Lỗi ngược lại là máy mới nhận request quá sớm. Health check trỏ vào `/` có thể trả 200 trong khi app chưa nối được database, nên trỏ vào `/actuator/health`. Với ASG, nhớ bật health check kiểu ELB, mặc định nó chỉ nhìn trạng thái của chính EC2. Lúc đó có một rủi ro mới: `/actuator/health` tính cả database, database chết một lúc là ASG tưởng mọi máy đều hỏng và thay hết. Có nhiều máy rồi thì nên tách một health group không gồm database cho ASG kiểm tra.

Nếu máy mới lên rồi bị thay liên tục, hãy đo xem JVM khởi động mất bao lâu, `InstanceWarmup` và grace period phải dài hơn khoảng đó. Khách bị đăng xuất hàng loạt là do session nằm trong RAM của máy vừa tắt, hãy đưa nó ra Redis.

Muốn gõ thử các lệnh này thì có [AWS lab trên SteelReed](https://steelreed.com/project/?tab=aws-labs). Khi đi phỏng vấn, chủ đề này hay được hỏi thành hai câu: [đổi cỡ một EC2 an toàn](https://steelreed.com/interview/devops/aws-ec2-resize-instance-safely/) và [đổi type cho cả nhóm sau ALB](https://steelreed.com/interview/devops/aws-asg-instance-refresh-change-instance-type/).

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
