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

Presigned URL của S3 hợp với vài file cho từng user; nhiều file hoặc cần cache thì đặt CloudFront phía trước và ký URL hoặc cookie.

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

## 1. Vì sao CloudFront cho video

- Cache ở edge: giảm độ trễ và phí request vào S3.
- Ký bằng key pair (key group) riêng, không phụ thuộc credentials tạm nên hạn tuỳ ý.
- Video HLS có hàng trăm file `.ts`; một cookie cấp quyền cho cả path.

## 2. Luồng cấp quyền

1. Học viên mua khoá, backend kiểm tra quyền.
2. Backend ký cookie (`CloudFront-Policy`, `CloudFront-Signature`, `CloudFront-Key-Pair-Id`) cho path `/courses/123/*`, hạn vài giờ.
3. Player tải `.m3u8` và `.ts` kèm cookie; CloudFront kiểm chữ ký rồi phục vụ từ cache.

## Câu hỏi nối tiếp

- **Thu hồi quyền thế nào?** Hạn ngắn và ký lại theo phiên; muốn chặn ngay một file thì xoá object **và invalidate** bản cache trên CloudFront. Gỡ key khỏi key group thì mọi URL ký bằng key đó đều hỏng.
- **Chia sẻ link?** Signed URL có thể ràng buộc IP trong policy, nhưng đừng coi đó là DRM.
- **Bẫy:** để bucket public vì "đã có CloudFront", hoặc dùng presigned S3 URL cho video HLS rồi hỏi vì sao không cache.
