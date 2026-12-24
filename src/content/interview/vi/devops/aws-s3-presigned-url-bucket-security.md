---
status: hidden
title: "Cho user upload ảnh lên S3 an toàn thế nào? Presigned URL là gì, tránh lộ bucket ra sao?"
level: senior
access: pro
order: 1350
subtopic: aws
tags: [aws, s3, security, presigned-url]
related: [aws-iam-role-for-ec2-no-access-keys]
quiz:
  question: "User upload file 200 MB qua API Spring Boot làm server nghẽn băng thông. Cách nào hợp lý nhất?"
  options:
    - "Backend ký presigned URL ngắn hạn, client PUT thẳng lên S3"
    - "Đặt bucket public để client tự ghi"
    - "Cấp access key S3 cho mỗi client"
    - "Tăng số instance của API để chịu tải upload"
  answer: 0
  why: "Presigned URL cho client ghi một object trong thời gian ngắn mà bucket vẫn private và file không đi qua server. Bucket public hay key cho client đều lộ quyền ghi."
  wrong:
    - "Bucket public thì ai trên internet cũng ghi và ghi đè file được, không riêng user của bạn."
    - "Access key đã nằm trong client là coi như lộ. Ai lấy được là có quyền ghi lâu dài lên bucket."
    - "File vẫn đi qua server, nên chỉ là trả thêm tiền cho cùng một nút thắt băng thông."
---

## Trả lời ngắn

Presigned URL là link tạm do backend ký, cho client làm đúng một việc (đọc hoặc ghi một object) trong thời gian ngắn. Bucket vẫn private.

```mermaid
sequenceDiagram
  participant C as Client
  participant A as API
  participant S as S3
  C->>A: xin URL upload
  A-->>C: presigned PUT URL
  C->>S: PUT file
```

**3 ý phải nói:**

1. Backend ký, client gọi thẳng S3.
2. URL có hạn, gắn một key và một method.
3. Bật Block Public Access cho bucket.

## 1. Luồng upload

- File không đi qua Spring Boot, tiết kiệm băng thông và CPU.
- Key do backend đặt (UUID), không tin tên file client gửi.
- Giới hạn kích thước và loại file bằng presigned POST với điều kiện `content-length-range`.
- Sau khi upload, sự kiện S3 đẩy vào SQS hoặc Lambda để kiểm tra file.

## 2. Khoá bucket

- Bật **Block Public Access** ở mức account và bucket.
- Mã hoá mặc định (SSE-S3 hoặc SSE-KMS), bật versioning.
- Cho đọc công khai qua CloudFront (OAC), không mở bucket.
- Cấu hình CORS cho domain web của bạn.

## 3. URL hết hạn thế nào

URL ký bằng credentials tạm thì chết khi credentials hết hạn, dù hạn ghi trong URL dài hơn.

## Câu hỏi nối tiếp

- **URL bị lộ thì sao?** Không thu hồi từng URL được, nên đặt hạn vài phút.
- **Download riêng tư thì sao?** Presigned GET, hoặc CloudFront signed URL.
- **Bẫy:** để bucket public "cho dễ", hoặc ký URL hạn nhiều ngày. Ai có link đều dùng được.
