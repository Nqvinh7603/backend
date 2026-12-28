---
status: hidden
title: "Bucket S3 cho file tạm (upload chờ xử lý, file export): giữ private, cấu hình CORS và tự xoá sau 1 ngày thế nào?"
level: mid
access: pro
order: 1330
subtopic: aws
tags: [aws, s3, lifecycle, cors]
posts: []
related: [s3-presigned-upload-security-checklist, aws-s3-storage-classes-basics, s3-multipart-upload-presigned-parts]
quiz:
  question: "Lifecycle rule xoá `tmp/` sau 1 ngày. Một file export chứa dữ liệu nhạy cảm phải biến mất đúng sau 1 giờ. Làm sao?"
  options:
    - "Đặt lifecycle rule `Days: 0.04` để xoá sau khoảng 1 giờ"
    - "URL presigned hết hạn sau 1 giờ; lifecycle chỉ là dọn rác sau đó"
    - "Lifecycle rule luôn xoá đúng giờ, chỉ cần đặt theo giờ thay vì ngày"
    - "Bật versioning để S3 tự xoá bản cũ sau 1 giờ"
  answer: 1
  why: "Lifecycle tính theo ngày nguyên và chạy bất đồng bộ, có thể trễ hơn hạn. Hạn truy cập chính xác phải do URL presigned (hoặc app tự xoá); lifecycle chỉ để không tích rác và tiền."
  wrong:
    - "`Days` phải là số nguyên dương, nhỏ nhất là 1. Không đặt được giá trị lẻ."
    - "Lifecycle không có đơn vị giờ, và nó chạy bất đồng bộ nên object có thể còn đó sau hạn."
    - "Versioning giữ thêm bản cũ chứ không tự xoá gì. Muốn xoá bản cũ vẫn phải dùng lifecycle, tính theo ngày."
---

## Trả lời ngắn

Bật Block Public Access để chỉ vào được qua URL presigned, CORS chỉ mở cho domain của bạn, và một lifecycle rule (luật xoá theo tuổi object) dọn `tmp/` sau 1 ngày, gồm cả upload dở.

```mermaid
flowchart TD
  W["Web app.example.com"] -->|"PUT qua URL presigned, CORS cho phép"| T["s3://bucket/tmp/"]
  T --> J["Job xử lý xong, chuyển sang files/"]
  T -->|"quá 1 ngày"| X["Lifecycle tự xoá"]
```

**3 ý phải nói:**

1. Bucket private, vào qua URL presigned.
2. CORS chỉ domain của mình.
3. Lifecycle chỉ để dọn rác.

## 1. Tự xoá file tạm bằng lifecycle rule

Người dùng upload ảnh xong rồi đóng tab. Ảnh đã nằm trong `tmp/` nhưng không ai bấm Lưu, nên job không bao giờ chuyển nó sang `files/`. Rule dưới đây dọn những file như vậy, và cả các phần của multipart upload bị bỏ giữa chừng:

```json
{ "Rules": [ { "ID": "tmp-1-day", "Status": "Enabled",
  "Filter": { "Prefix": "tmp/" },
  "Expiration": { "Days": 1 },
  "AbortIncompleteMultipartUpload": { "DaysAfterInitiation": 1 } } ] }
```

Áp bằng `aws s3api put-bucket-lifecycle-configuration --bucket my-uploads --lifecycle-configuration file://lifecycle.json`.

`Days` là số nguyên và S3 làm tròn tới 0 giờ UTC kế tiếp. File upload lúc 10:00 UTC ngày 1 tới 0 giờ ngày 3 mới hết hạn. File cần khoá sau 1 giờ thì cho URL presigned hết hạn sau 1 giờ, hoặc app tự xoá.

## 2. Cấu hình CORS để trình duyệt upload được

Cùng một URL presigned, gọi bằng `curl` thì chạy, còn JavaScript bị trình duyệt chặn vì bucket chưa trả header CORS cho domain của trang.

```json
{ "CORSRules": [ { "AllowedOrigins": ["https://app.example.com"],
  "AllowedMethods": ["PUT", "GET"],
  "AllowedHeaders": ["*"],
  "ExposeHeaders": ["ETag"], "MaxAgeSeconds": 3000 } ] }
```

Áp bằng `aws s3api put-bucket-cors --bucket my-uploads --cors-configuration file://cors.json`. Dán trên console thì chỉ dán mảng bên trong. Phần ký URL xem [checklist upload presigned](https://steelreed.com/interview/devops/s3-presigned-upload-security-checklist/).

## 3. Xoá bản cũ khi bucket bật versioning

Khi bật versioning, `Expiration` chỉ đặt một delete marker lên trên, bản cũ vẫn còn và vẫn tính tiền. Thêm `NoncurrentVersionExpiration` để xoá nốt.

## Câu hỏi nối tiếp

- **Hết hạn là object biến mất ngay?** Không, S3 xoá bất đồng bộ nên có thể trễ, nhưng ngừng tính tiền từ lúc hết hạn.
- **Vẫn lỗi CORS khi upload?** Mở request OPTIONS trong DevTools, so origin, method và header với luật.
- **Bẫy:** Đặt `AllowedOrigins: ["*"]` cho nhanh. Trang web nào có được URL presigned của bạn cũng gọi được bucket từ trình duyệt.
