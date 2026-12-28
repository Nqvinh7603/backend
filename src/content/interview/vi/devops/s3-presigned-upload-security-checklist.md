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

Presigned URL ai cầm cũng dùng được tới khi hết hạn. Vì vậy thu hẹp quyền của URL và kiểm lại file sau khi upload.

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

## 1. URL upload nằm lại trong log của app

Filter log in cả response, kèm luôn `X-Amz-Signature`. Ai đọc được log đều PUT vào key đó được nhiều lần cho tới khi URL hết hạn, và S3 không có API thu hồi riêng một URL.

Vì vậy cho URL sống vài phút và che query string trong log. Key do backend đặt nên URL lộ cũng chỉ đụng tới một object.

## 2. Client xin upload ảnh 2 MB rồi gửi file 2 GB

URL không ràng buộc size thì S3 vẫn nhận. Với PUT, ký luôn `Content-Type` và `Content-Length`, gửi khác là bị từ chối. Muốn cho một khoảng, ví dụ tới 5 MB, thì dùng presigned POST với `content-length-range`.

Bucket vẫn bật Block Public Access, CORS chỉ mở cho domain của bạn.

## 3. File lên rồi mới biết bên trong là gì

`HeadObject` cho size thật. Còn `Content-Type` nó trả về là do client khai, nên worker phải đọc magic bytes (mấy byte đầu file) rồi quét virus. File chưa kiểm để ở prefix riêng.

## Câu hỏi nối tiếp

- **Lộ URL rồi thì chặn thế nào?** Xoá object, thêm Deny vào bucket policy, hoặc thu hồi session của role đã ký.
- **Hạn bao lâu?** Vài phút, đủ để bắt đầu upload.
- **Bẫy:** Tin `Content-Type` client gửi rồi phục vụ file cho user khác. File HTML đội lốt ảnh sẽ chạy script trong trình duyệt của họ (XSS).
