---
status: hidden
title: "Đặt CloudFront trước S3 và ALB thế nào? OAC là gì, cache key chọn ra sao, và vì sao invalidation không phải cách deploy?"
level: mid
access: pro
order: 1450
subtopic: aws-deep
tags: [aws, cloudfront, cdn, s3, caching]
posts: []
related: [s3-presigned-vs-cloudfront-signed-vs-public, aws-alb-vs-nlb-vs-api-gateway, http-caching-cache-control-etag]
quiz:
  question: "Frontend deploy bằng cách ghi đè `app.js` rồi invalidation `/*`. Người dùng vẫn lỗi trộn bản cũ và mới vài phút. Sửa gốc thế nào?"
  options:
    - "Invalidation thêm lần nữa sau 5 phút"
    - "Đặt tên file theo hash (`app.3f2a.js`) cache lâu, `index.html` cache ngắn"
    - "Tắt cache CloudFront cho mọi file"
    - "Giảm TTL của `app.js` xuống 0"
  answer: 1
  why: "Invalidation cần thời gian lan ra mọi edge, và browser vẫn giữ bản cũ. Tên theo hash làm mỗi bản là một URL mới nên không bao giờ trộn; chỉ `index.html` cần TTL ngắn. Tắt cache thì mất lợi ích CDN."
  wrong:
    - "Vẫn cùng cơ chế: các edge cập nhật không cùng lúc, và trình duyệt giữ bản cũ mà invalidation không với tới."
    - "Hết trộn bản, nhưng mọi request đều về origin: chậm hơn, tốn hơn, coi như bỏ CDN."
    - "Trang đang mở với `index.html` cũ vẫn tải `app.js` mới giữa lúc deploy, và mọi lần tải đều phải hỏi lại origin."
---

## Trả lời ngắn

**CloudFront** là CDN (máy chủ gần người dùng) giữ bản sao ở **edge**. S3 để private, chỉ CloudFront đọc qua **OAC** (Origin Access Control). ALB chỉ nhận request từ CloudFront. Deploy bằng **tên file theo hash**.

```mermaid
flowchart TD
  U["Người dùng"] --> E["Edge CloudFront"]
  E -->|"/static/*, OAC"| S["S3 private"]
  E -->|"/api/*, không cache"| A["ALB, chỉ nhận CloudFront"]
```

**3 ý phải nói:**

1. Bucket private, đọc qua OAC.
2. Cache key gọn, hit cao.
3. Deploy bằng tên hash, không invalidation.

## 1. Khoá origin thế nào?

Như kho hàng chỉ mở cho xe của công ty giao hàng.

- **S3**: bucket policy cho `cloudfront.amazonaws.com` với điều kiện `AWS:SourceArn` là ARN của distribution. OAC thay OAI cũ.
- **ALB**: security group chỉ mở cho prefix list `com.amazonaws.global.cloudfront.origin-facing`, kèm header bí mật; hoặc dùng **VPC origin** để ALB nằm hẳn trong private subnet.

## 2. Cache key chọn ra sao?

- Chỉ đưa vào key header, cookie, query **thật sự đổi nội dung**. Thêm `User-Agent` là mỗi trình duyệt một bản, hit rate gần 0.
- `/api/*` dùng policy `CachingDisabled`, chỉ cache file tĩnh.
- Origin trả `Cache-Control` đúng; dữ liệu riêng từng user để `private`.

## 3. Vì sao không deploy bằng invalidation?

Invalidation có hạn mức miễn phí mỗi tháng, vượt thì tính tiền theo path (`/*` tính là một). Lan ra mọi edge mất thời gian, browser vẫn giữ bản cũ. File tên hash cache một năm; `index.html` TTL ngắn.

## Câu hỏi nối tiếp

- **Lỡ cache response có dữ liệu user?** Invalidation path đó ngay, rồi sửa policy và `Cache-Control`.
- **Cần WAF?** Gắn ở CloudFront để chặn trước khi tới origin.
- **Bẫy:** để ALB public, kẻ tấn công đi vòng CloudFront và WAF.
