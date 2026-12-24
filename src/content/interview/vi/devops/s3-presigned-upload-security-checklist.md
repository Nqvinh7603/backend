---
status: hidden
title: "Làm sao bảo mật presigned upload URL? Giới hạn kích thước, loại file và xử lý URL bị lộ thế nào?"
level: mid
access: pro
order: 1320
subtopic: aws
tags: [aws, s3, presigned-url, security]
related: [s3-direct-upload-presigned-put-flow, aws-s3-presigned-url-bucket-security]
posts: [upload-file-spring-boot-s3-presigned-url]
quiz:
  question: "Presigned URL upload bị lộ trong log. Điều nào đúng?"
  options:
    - "Gọi API của S3 để thu hồi riêng URL đó"
    - "Không thu hồi từng URL được; hạn ngắn làm nó chết nhanh, thêm cách xoá object hoặc chặn bằng policy"
    - "URL chỉ dùng được một lần nên không sao"
    - "Đổi tên bucket là mọi URL cũ mất hiệu lực"
  answer: 1
  why: "S3 không có API thu hồi từng presigned URL và URL không tự dùng một lần. Cách phòng là hạn ngắn, không log URL, và xoá object hoặc thu hồi session của role ký khi cần."
  wrong:
    - "S3 không có API thu hồi một presigned URL; URL sống tới khi hết hạn hoặc credentials ký nó mất hiệu lực."
    - "Presigned URL dùng lại được nhiều lần cho tới khi hết hạn."
    - "Bucket S3 không đổi tên được; chỉ có cách tạo bucket mới rồi chép dữ liệu sang."
---

## Trả lời ngắn

Presigned URL ai cầm cũng dùng được tới khi hết hạn, nên phải thu hẹp quyền và kiểm tra lại file sau khi upload.

| Rủi ro | Cách chặn |
|---|---|
| URL bị lộ | hạn vài phút, không log URL |
| Ghi đè file người khác | key `uploads/{userId}/{uuid}` do backend đặt |
| File quá lớn hoặc sai loại | ký `Content-Type`, `Content-Length` hoặc POST policy |
| File độc hại | quét sau khi upload |

**3 ý phải nói:**

1. Hạn ngắn, key do backend đặt.
2. Giới hạn size bằng `content-length-range` hoặc ký `Content-Length`.
3. File đã upload vẫn chưa tin cậy: kiểm tra và quét.

## 1. Thu hẹp quyền của URL

- Ký `Content-Type` vào PUT: client gửi loại khác thì S3 từ chối.
- Muốn giới hạn khoảng size, dùng presigned POST với điều kiện `content-length-range` và `starts-with` cho key.
- Bucket bật Block Public Access, CORS chỉ cho domain của bạn.

## 2. Sau khi upload

- `HeadObject` kiểm size và `Content-Type` thật, không tin con số client báo.
- Quét virus hoặc kiểm magic bytes bằng Lambda hoặc worker; file chưa qua kiểm tra để ở prefix riêng.
- Không log URL: query string chứa `X-Amz-Signature` và token.

## Câu hỏi nối tiếp

- **Thu hồi URL thế nào?** Không thu hồi từng URL được. Xoá object, thêm Deny vào bucket policy, hoặc thu hồi session của role đã ký.
- **Hạn bao lâu?** Vài phút là đủ để bắt đầu upload.
- **Bẫy:** tin `Content-Type` hoặc tên file của client rồi phục vụ lại file đó cho user khác. Đó là đường dẫn tới XSS.
