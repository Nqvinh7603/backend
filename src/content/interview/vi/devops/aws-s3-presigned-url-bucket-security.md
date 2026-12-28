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

## 1. Upload thẳng lên S3 bằng presigned URL

Upload file 200 MB qua Spring Boot thì server nhận 200 MB từ client rồi lại gửi 200 MB lên S3. Nhiều người cùng upload là nghẽn băng thông. Dùng presigned URL thì API chỉ trả một đoạn text, còn file đi thẳng từ trình duyệt lên S3. Nhớ khai CORS trên bucket cho domain web.

## 2. Kiểm soát tên, dung lượng và loại file

Backend tự đặt key, ví dụ một UUID. Lấy luôn tên client gửi thì hai người cùng đặt `avatar.png` là ghi đè nhau.

Chặn file quá lớn thì dùng presigned POST với điều kiện `content-length-range`, S3 sẽ từ chối file vượt mức. Upload xong, sự kiện S3 đẩy sang SQS hoặc Lambda để kiểm có đúng là ảnh không.

## 3. Ảnh công khai qua CloudFront và OAC

Bật Block Public Access ở cả account lẫn bucket. Ảnh cần cho mọi người xem thì đi qua CloudFront, dùng OAC để chỉ CloudFront đọc được bucket. Mã hoá mặc định bằng SSE-S3 hoặc SSE-KMS, bật versioning để lấy lại được file bị ghi đè.

## 4. Presigned URL hết hạn sớm do credentials tạm

Ký hạn 12 giờ mà vài giờ sau link đã hỏng. Backend ký bằng credentials tạm của IAM role, credentials hết hạn thì URL hỏng theo.

## Câu hỏi nối tiếp

- **URL bị lộ thì sao?** Không thu hồi riêng một URL được, nên đặt hạn vài phút.
- **Download riêng tư thì sao?** Kiểm quyền ở backend rồi trả presigned GET, hoặc dùng CloudFront signed URL.
- **Bẫy:** Ký link hạn nhiều ngày cho đỡ phải ký lại. Link bị chuyển tiếp vào nhóm chat thì ai bấm cũng mở được.
