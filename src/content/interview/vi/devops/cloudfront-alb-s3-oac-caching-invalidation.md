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

CloudFront là CDN, giữ bản sao ở edge gần người dùng. S3 để private, đọc qua OAC (Origin Access Control). ALB chỉ nhận CloudFront.

```mermaid
flowchart TD
  U["Người dùng"] --> E["Edge CloudFront"]
  E -->|"/static/*, OAC"| S["S3 private"]
  E -->|"/api/*, không cache"| A["ALB, chỉ nhận CloudFront"]
```

**3 ý phải nói:**

1. Bucket private, đọc qua OAC.
2. Cache key gọn thì hit cao.
3. Deploy bằng tên hash, không invalidation.

## 1. Gọi thẳng vào origin phải bị chặn

Dán URL S3 của `app.js` vào trình duyệt, cấu hình đúng thì nhận `403 AccessDenied`. Bucket policy chỉ cho `cloudfront.amazonaws.com` đọc, kèm điều kiện `AWS:SourceArn` là ARN của distribution. Đó là OAC, bản thay cho OAI cũ.

ALB cũng phải khoá. Security group chỉ mở cho prefix list `com.amazonaws.global.cloudfront.origin-facing`. Danh sách này gồm cả CloudFront của khách hàng AWS khác, nên thêm một header bí mật. Làm mới thì chọn VPC origin, ALB nằm hẳn trong private subnet.

## 2. `User-Agent` làm hit rate về gần 0

Cache key quyết định hai request có dùng chung một bản sao không. Đưa `User-Agent` vào key là mỗi phiên bản trình duyệt một bản. Chỉ thêm header, cookie, query thật sự đổi nội dung.

Với `/api/*` thì dùng policy `CachingDisabled`. Response có dữ liệu riêng của user nên trả thêm `Cache-Control: private`.

## 3. Ghi đè `app.js` rồi invalidation

Các edge không xoá bản cũ cùng lúc, còn bản trong trình duyệt thì invalidation không với tới. Thế là có người nhận HTML mới với JS cũ. Quá hạn mức miễn phí mỗi tháng, invalidation còn tính tiền theo path (`/*` tính là một).

Đặt tên theo hash, như `app.3f2a.js`, thì mỗi bản là một URL riêng, cache một năm cũng được. Tải file hash lên trước, `index.html` lên sau và để TTL ngắn. Giữ file cũ ít lâu cho người đang mở trang.

## Câu hỏi nối tiếp

- **Lỡ cache response có dữ liệu user?** Invalidation ngay, rồi sửa policy và `Cache-Control`.
- **Cần WAF?** Gắn ở CloudFront để chặn trước khi tới origin.
- **Bẫy:** Gắn WAF ở CloudFront mà ALB vẫn public thì kẻ tấn công gọi thẳng ALB, WAF không thấy request nào.
