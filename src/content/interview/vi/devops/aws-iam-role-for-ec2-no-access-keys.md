---
status: hidden
title: "App trên EC2 cần đọc S3 thì cấp quyền thế nào mà không để access key trong code?"
level: mid
access: pro
order: 1310
subtopic: aws
tags: [aws, iam, security, ec2]
related: [secrets-management-ci-kubernetes, aws-iam-user-role-policy]
quiz:
  question: "App Java trên EC2 gọi S3 bằng AWS SDK, instance đã gắn role. Cần viết gì trong code để có credentials?"
  options:
    - "Đọc access key từ file `.env` trong repo"
    - "Hard-code key vào biến cấu hình, mã hoá base64"
    - "Không cần gì: SDK tự lấy credentials tạm từ instance profile"
    - "Gọi `aws configure` mỗi lần app khởi động"
  answer: 2
  why: "Default credentials provider chain của SDK tự lấy credentials tạm của role từ metadata service và tự làm mới. Key trong file hoặc base64 vẫn là key cố định, dễ lộ."
  wrong:
    - "Key trong repo là key tĩnh, ai đọc được repo cũng dùng được; đã có role thì không cần key nào."
    - "Base64 ai cũng giải ngược được, không phải mã hoá; key vẫn là key tĩnh nằm trong code."
    - "`aws configure` là lệnh của CLI, ghi key tĩnh ra file trên máy; SDK không cần nó khi instance đã có role."
---

## Trả lời ngắn

Gắn **IAM role** vào EC2 qua instance profile. SDK tự lấy credentials tạm từ metadata service và tự đổi, không có key nào trong code hay file cấu hình.

```mermaid
flowchart LR
  E["EC2 + instance profile"] -->|"IMDSv2"| T["Credentials tạm"]
  T --> S["S3"]
```

**3 ý phải nói:**

1. Role gắn vào instance, không gắn vào code.
2. Credentials tạm, tự xoay.
3. Policy chỉ đúng bucket và action cần.

## 1. Hoạt động thế nào

- SDK chạy **default credentials provider chain**: biến môi trường, profile, rồi role của instance.
- Dịch vụ khác tương tự: ECS dùng task role, EKS dùng IRSA hoặc Pod Identity, Lambda dùng execution role.
- Chạy local: `aws sso login` và dùng profile, không copy key.

## 2. Làm cho đúng

- Policy hẹp: `s3:GetObject` trên một bucket, không `s3:*`.
- Bắt buộc IMDSv2. Lỗi SSRF trong app sẽ không lấy được credentials dễ dàng như IMDSv1.
- Container trên EC2 không lấy được credentials sau khi bật IMDSv2: hop limit mặc định là 1 (trừ khi AMI hoặc mặc định của account đặt 2). Tăng lên 2, hoặc dùng task role.
- Ở ECS, tách task role (quyền của app) khỏi execution role (kéo image, ghi log).

## 3. Truy cập chéo tài khoản

Role ở account B có trust policy tin account A. App ở A gọi `sts:AssumeRole` để lấy credentials tạm của B.

## Câu hỏi nối tiếp

- **Credentials hết hạn giữa chừng?** SDK tự làm mới trước khi hết hạn.
- **Cần key cho hệ thống ngoài AWS?** Dùng IAM Roles Anywhere hoặc OIDC, tránh key sống lâu.
- **Bẫy:** gắn `AdministratorAccess` cho instance để hết AccessDenied. Một lỗi SSRF là mất cả tài khoản.
