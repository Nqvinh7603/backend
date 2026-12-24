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

AWS CLI gọi API của AWS từ terminal. Đăng nhập bằng **SSO** hoặc **role**, không giữ access key lâu dài. Ghi rõ **`--profile`**, **`--region`**, và kiểm **mình là ai** trước lệnh nguy hiểm.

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
3. `--query` và `--output` để lọc kết quả.

## 1. Đăng nhập thế nào?

Giống thẻ ra vào tạm: quẹt mỗi sáng, hết giờ tự hết hạn, mất thẻ cũng không sao lâu.

```bash
aws configure sso --profile prod     # một lần: hỏi URL SSO, account, role
aws sso login --profile prod         # mỗi ngày: mở trình duyệt đăng nhập
aws sts get-caller-identity --profile prod
```

Trên EC2 hoặc CI thì dùng role gắn vào máy (hoặc OIDC), không cần lệnh nào.

## 2. Lọc kết quả thế nào?

```bash
aws ec2 describe-instances --profile prod --region ap-southeast-1 \
  --query 'Reservations[].Instances[].[InstanceId,InstanceType,State.Name]' \
  --output table
```

`--query` dùng cú pháp JMESPath, chạy ngay trong CLI; khỏi cần `jq` cho việc đơn giản.

## 3. Lệnh nào cần cẩn thận?

- `aws s3 sync --delete` xoá file đích không có ở nguồn; chạy `--dryrun` trước.
- `aws s3 rm --recursive` không hỏi lại.
- Lệnh `terminate-instances`, `delete-*`: kiểm profile một lần nữa.

## Câu hỏi nối tiếp

- **Key lâu dài bị lộ thì sao?** Vô hiệu ngay trong IAM, xem CloudTrail nó đã làm gì, rồi chuyển hẳn sang SSO.
- **Đặt region mặc định?** `region` trong profile ở `~/.aws/config`, hoặc biến `AWS_REGION`.
- **Bẫy:** quên `--profile`, CLI dùng profile `default` trỏ vào production.
