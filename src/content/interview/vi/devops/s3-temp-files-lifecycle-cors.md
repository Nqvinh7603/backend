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

Ba thứ: bật **Block Public Access** (chỉ vào qua URL presigned); **CORS** chỉ cho domain của bạn; **lifecycle rule** (luật tự chạy theo tuổi object) **xoá `tmp/` sau 1 ngày**, dọn cả upload dở.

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

## 1. Lifecycle rule viết thế nào?

Giống tủ đồ thất lạc của toà nhà: quá hạn thì bảo vệ dọn, không cần ai nhớ.

```json
{ "Rules": [ { "ID": "tmp-1-day", "Status": "Enabled",
  "Filter": { "Prefix": "tmp/" },
  "Expiration": { "Days": 1 },
  "AbortIncompleteMultipartUpload": { "DaysAfterInitiation": 1 } } ] }
```

Áp bằng `aws s3api put-bucket-lifecycle-configuration --bucket my-uploads --lifecycle-configuration file://lifecycle.json`.

## 2. CORS cần gì?

Trình duyệt chỉ cho JavaScript gọi thẳng S3 khi bucket trả header CORS đúng domain.

```json
{ "CORSRules": [ { "AllowedOrigins": ["https://app.example.com"],
  "AllowedMethods": ["PUT", "GET"],
  "AllowedHeaders": ["*"],
  "ExposeHeaders": ["ETag"], "MaxAgeSeconds": 3000 } ] }
```

Áp bằng `aws s3api put-bucket-cors --bucket my-uploads --cors-configuration file://cors.json`. Dán trên console thì chỉ dán mảng bên trong. Phần ký URL và kiểm file xem [checklist upload presigned](https://steelreed.com/interview/devops/s3-presigned-upload-security-checklist/).

## 3. Còn gì hay quên?

- Tách `tmp/` và `files/` bằng prefix để lifecycle không xoá nhầm file thật.
- Bật mã hoá mặc định (SSE-S3 đã bật sẵn cho bucket mới).
- Versioning đang bật thì Expiration chỉ tạo delete marker; cần thêm luật xoá bản cũ.

## Câu hỏi nối tiếp

- **Bao giờ object thực sự bị xoá?** Sau hạn, S3 xoá bất đồng bộ, có thể trễ; nhưng đã hết tính tiền từ lúc hết hạn.
- **Lỗi CORS khi upload?** Xem request OPTIONS trong DevTools: origin, method, header có khớp luật không.
- **Bẫy:** `AllowedOrigins: ["*"]` cho nhanh, mọi trang web đều gọi được bucket bằng URL của bạn.
