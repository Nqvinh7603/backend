---
status: hidden
title: "AWS CLI: những lệnh nào bạn thực sự dùng hằng ngày, và đăng nhập thế nào cho an toàn?"
level: junior
access: pro
order: 1280
subtopic: aws
tags: [aws, aws-cli, s3, ec2]
posts: []
related: [aws-iam-user-role-policy, aws-iam-role-for-ec2-no-access-keys, aws-cloudwatch-logs-metrics-alarms]
quiz:
  question: "Bạn chạy `aws s3 ls` và thấy bucket của một khách hàng khác, không phải môi trường mình định dùng. Lệnh nào cần chạy đầu tiên để biết mình đang là ai?"
  options:
    - "`aws sts get-caller-identity`"
    - "`aws configure list-buckets`"
    - "`aws iam whoami --verbose`"
    - "`aws s3 ls --show-account`"
  answer: 0
  why: "`aws sts get-caller-identity` in ra account và ARN của danh tính đang dùng. Ba lệnh kia không tồn tại; nhầm profile là lỗi hay gặp khi máy có nhiều tài khoản."
  wrong:
    - "`aws configure` không có lệnh con `list-buckets`; `aws configure list` cũng chỉ cho thấy profile và key, không cho thấy account."
    - "IAM không có lệnh `whoami`; hỏi danh tính đang dùng là việc của STS."
    - "`aws s3 ls` không có cờ `--show-account`; nó chỉ liệt kê bucket và object."
---

## Trả lời ngắn

AWS CLI gọi API của AWS từ terminal. Đăng nhập bằng SSO hoặc role, không giữ access key lâu dài. Trước lệnh nguy hiểm, xem lại mình đang là ai.

| Việc | Lệnh |
|---|---|
| Mình là ai | `aws sts get-caller-identity` |
| Copy file | `aws s3 cp`, `aws s3 sync` |
| Xem máy | `aws ec2 describe-instances` |
| Đọc log | `aws logs tail <group> --follow` |
| Vào máy không SSH | `aws ssm start-session --target <id>` |

**3 ý phải nói:**

1. SSO hoặc role, không key lâu dài.
2. Luôn ghi rõ profile và region.
3. `--query`, `--output` để lọc kết quả.

## 1. Đăng nhập AWS CLI bằng SSO

Access key kiểu cũ nằm dạng chữ thường trong `~/.aws/credentials`, ai chép được file đó thì dùng được tới khi có người thu hồi. Với SSO, máy bạn chỉ giữ credential tạm, vài giờ là hết hạn.

```bash
aws configure sso --profile prod     # một lần: hỏi URL SSO, account, role
aws sso login --profile prod         # mỗi ngày: mở trình duyệt đăng nhập
aws sts get-caller-identity --profile prod
```

Lệnh thứ ba in ra account và ARN đang dùng, liếc số account là biết đúng môi trường chưa. Trên EC2 thì gắn role vào máy, còn CI thì lấy role qua OIDC, khỏi cần đăng nhập.

## 2. Lọc kết quả bằng `--query` và `--output`

`describe-instances` trả về rất nhiều trường cho mỗi máy. Thường bạn chỉ cần ID, loại máy và trạng thái:

```bash
aws ec2 describe-instances --profile prod --region ap-southeast-1 \
  --query 'Reservations[].Instances[].[InstanceId,InstanceType,State.Name]' \
  --output table
```

`--query` dùng cú pháp JMESPath và lọc ngay trong CLI, nên việc đơn giản thì khỏi cần `jq`.

## 3. Chạy `--dryrun` trước lệnh xoá

`aws s3 sync --delete` xoá mọi file ở đích mà nguồn không có và không hỏi lại, nên gõ nhầm nguồn là mất dữ liệu. Chạy `--dryrun` trước để xem danh sách, `aws s3 rm --recursive` cũng vậy. Trước `terminate-instances` hay các lệnh `delete-*`, chạy lại `get-caller-identity` với profile đó.

## Câu hỏi nối tiếp

- **Key lâu dài bị lộ thì sao?** Vô hiệu nó ngay trong IAM, xem CloudTrail nó đã làm gì, rồi chuyển hẳn sang SSO.
- **Đặt region mặc định ở đâu?** `region` của profile trong `~/.aws/config`, hoặc biến `AWS_REGION`.
- **Bẫy:** Để profile `default` trỏ vào production thì hôm nào quên gõ `--profile`, lệnh thử nghiệm chạy thẳng lên production.
