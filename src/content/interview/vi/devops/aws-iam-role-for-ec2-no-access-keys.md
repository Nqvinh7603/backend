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

Gắn IAM role vào EC2 qua instance profile. SDK tự lấy credentials tạm từ metadata service và tự đổi khi gần hết hạn, nên không có key nào trong code hay file cấu hình.

```mermaid
flowchart LR
  E["EC2 + instance profile"] -->|"IMDSv2"| T["Credentials tạm"]
  T --> S["S3"]
```

**3 ý phải nói:**

1. Role gắn vào instance, không gắn vào code.
2. Credentials tạm, tự xoay.
3. Policy chỉ đúng bucket và action cần.

## 1. Thứ tự SDK tìm credentials

```java
S3Client s3 = S3Client.create();
```

Dòng này không truyền key nào. SDK dò lần lượt biến môi trường, profile trên máy, rồi tới role của instance; thứ tự này gọi là default credentials provider chain. Trên EC2 đã gắn role, nó xin credentials tạm từ metadata service.

Cùng dòng code đó, ECS cấp credentials qua task role, EKS qua IRSA hoặc Pod Identity, Lambda qua execution role. Trên máy mình thì `aws sso login` rồi dùng profile.

## 2. Giới hạn quyền role và bắt buộc IMDSv2

App chỉ đọc một bucket thì cho `s3:GetObject` trên bucket đó, đừng cho `s3:*`. Trên instance, bắt buộc IMDSv2: muốn lấy credentials phải xin token trước, nên khó lấy trộm qua lỗi SSRF hơn IMDSv1.

## 3. Hop limit của IMDSv2 khi chạy container

App trong Docker có thể không lấy được credentials. Token của IMDSv2 mặc định chỉ đi được một hop, trừ khi AMI hoặc mặc định của account đặt 2, mà container nằm xa hơn một hop. Tăng hop limit lên 2, hoặc chạy trên ECS với task role. Ở ECS nhớ tách task role (quyền của app) khỏi execution role (kéo image, ghi log).

## 4. Đọc bucket ở account khác bằng AssumeRole

Account B giữ bucket, tạo một role có trust policy tin account A. App ở A gọi `sts:AssumeRole` và nhận credentials tạm của B.

## Câu hỏi nối tiếp

- **Credentials hết hạn giữa chừng?** SDK tự làm mới trước khi hết hạn.
- **Hệ thống ngoài AWS thì sao?** Dùng IAM Roles Anywhere hoặc OIDC, tránh key sống lâu.
- **Bẫy:** Gắn `AdministratorAccess` cho instance để hết AccessDenied. Một lỗi SSRF trong app là mất cả tài khoản.
