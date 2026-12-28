---
title: "Phục vụ file private từ S3: dùng presigned URL, CloudFront signed URL/cookie hay bucket public? Khoá học video chọn gì?"
level: senior
access: pro_only
order: 1380
subtopic: aws
tags: [aws, s3, cloudfront, presigned-url, cdn]
related: [aws-s3-presigned-url-bucket-security, s3-presigned-upload-security-checklist]
posts: [upload-file-spring-boot-s3-presigned-url]
quiz:
  question: "Khoá học video HLS gồm hàng trăm file .ts, chỉ học viên đã mua được xem, cần cache toàn cầu. Chọn gì?"
  options:
    - "Bucket public, giấu đường dẫn"
    - "Presigned GET URL cho từng file .ts"
    - "CloudFront với signed cookies, bucket private qua OAC"
    - "Cho API Spring Boot đọc S3 và stream lại"
  answer: 2
  why: "Signed cookies cấp quyền cho nhiều file bằng một lần ký, CloudFront cache ở edge và OAC giữ bucket private. Bucket public không kiểm soát được ai xem; stream qua API tốn tải và không cache."
  wrong:
    - "Ai có link là xem và chia sẻ được, không có bước nào kiểm người đó đã mua hay chưa."
    - "Phải ký hàng trăm URL và sửa playlist cho từng người xem; presigned URL của S3 cũng không qua CDN."
    - "Mọi byte video đi qua app server, tốn băng thông và thread, lại không có cache ở edge."
---

## Trả lời ngắn

Vài file riêng cho từng user thì presigned URL của S3 là đủ. Nhiều file hoặc cần cache thì đặt CloudFront phía trước, ký URL hoặc cookie.

| Cách | Hợp khi | Điểm yếu |
|---|---|---|
| Bucket public | tài sản công khai | ai cũng tải |
| S3 presigned URL | upload, vài file tải riêng | khó cache, ký từng file |
| CloudFront signed URL | một file có cache, kiểm soát hạn | vẫn ký từng file |
| CloudFront signed cookies | nhiều file (HLS, cả khoá học) | cần cùng domain hoặc cấu hình cookie |

**3 ý phải nói:**

1. Bucket luôn private, CloudFront đọc qua OAC.
2. Một file: signed URL; nhiều file như HLS: signed cookies.
3. Upload vẫn dùng presigned PUT.

## 1. Dùng signed cookies cho video HLS

HLS cắt video thành đoạn ngắn. Đoạn 6 giây thì bài 10 phút có 100 file `.ts`, khoá 50 bài có 5.000 file. Ký presigned URL từng file thì phải viết lại playlist cho mỗi người xem, lại không qua CDN.

Vì vậy dùng CloudFront kèm signed cookies. Một bộ cookie mở được cả path, video cache ở edge gần học viên. Chữ ký dùng key pair riêng (khai trong key group) nên không chết theo credentials tạm của role.

## 2. Luồng cấp signed cookies cho học viên

1. Học viên mở khoá 123, backend kiểm đã mua chưa.
2. Backend ký ba cookie `CloudFront-Policy`, `CloudFront-Signature`, `CloudFront-Key-Pair-Id` cho path `/courses/123/*`, hạn vài giờ.
3. Player tải `.m3u8` và `.ts` kèm cookie. CloudFront kiểm chữ ký rồi trả từ cache.

Để trình duyệt gửi được cookie, đặt video ở subdomain của web, như `video.example.com`.

## Câu hỏi nối tiếp

- **Thu hồi quyền thế nào?** Để hạn ngắn. Chặn ngay một file thì xoá object và invalidate cache. Gỡ key khỏi key group là hỏng mọi thứ ký bằng key đó.
- **Học viên chia sẻ link thì sao?** Policy ràng buộc được IP, nhưng không thay được DRM.
- **Bẫy:** Có CloudFront mà vẫn để bucket public. Ai biết địa chỉ S3 là tải thẳng, khỏi qua bước kiểm chữ ký.
