---
title: "Upload và download file trong Spring Boot thế nào cho an toàn, kể cả file lớn?"
level: mid
access: pro
order: 370
subtopic: web-mvc
tier: extended
tags: [file-upload, multipart, security, spring-mvc]
posts: [thiet-ke-rest-api-nang-cao, thiet-ke-rest-api-spring-boot]
related: [async-job-202-accepted-rest, spring-responseentity-vs-responsestatus, owasp-top-10-spring-boot]
quiz:
  question: "Người dùng upload file tên `../../etc/cron.d/job.png`. Cách lưu an toàn là gì?"
  options:
    - "Giữ nguyên tên nhưng kiểm đuôi file phải là `.png`"
    - "Tự sinh tên file (UUID) và kiểm magic bytes của nội dung"
    - "Lưu theo tên client vì `MultipartFile` đã tự làm sạch đường dẫn"
    - "Chỉ cần chặn file lớn hơn `max-file-size` là đủ"
  answer: 1
  why: "Tên từ client có thể chứa `../` để ghi ra ngoài thư mục, và đuôi file nói dối được. Hãy tự sinh tên và kiểm magic bytes; `MultipartFile` không tự làm sạch tên."
  wrong:
    - "Tên vẫn chứa `../` nên file bị ghi ra ngoài thư mục upload. Đuôi `.png` cũng không chứng minh nội dung là ảnh."
    - "`getOriginalFilename()` trả đúng chuỗi client gửi, kể cả `../`. Spring không làm sạch giúp."
    - "Giới hạn kích thước chỉ chống đầy đĩa. File nhỏ vẫn ghi được vào đường dẫn nguy hiểm."
---

## Trả lời ngắn

Upload nhận **`MultipartFile`** có giới hạn kích thước; download trả **`Resource`** kèm **`Content-Disposition: attachment`**. Phần khó là an toàn: **tự sinh tên file**, **kiểm nội dung thật**, **stream**.

```mermaid
flowchart TD
  U["Upload MultipartFile"] -->|"vượt max-file-size"| X["Trả 413"]
  U --> K["Kiểm magic bytes<br/>whitelist loại"]
  K --> N["Tự sinh tên file"]
  N --> S["Lưu vào storage"]
  S -->|"download, luôn stream"| D["Resource + Content-Disposition"]
```




**3 ý phải nói:**

1. Tự sinh tên file, không dùng tên client.
2. Kiểm magic bytes, không tin đuôi file.
3. File lớn: upload thẳng lên storage.

## 1. Phải kiểm những gì?

Giống nhận bưu kiện lạ: không tin nhãn dán bên ngoài, phải mở ra xem bên trong thật là gì.

- **Tên file**: lưu theo UUID do server sinh. Dùng tên `../../etc/cron.d/job.png` làm đường dẫn là ghi file ra ngoài thư mục (path traversal).
- **Loại file**: đọc **magic bytes** (vài byte đầu của file), whitelist loại cho phép; đuôi file và `Content-Type` do client tự đặt.
- **Kích thước**: quá giới hạn trả **413**.

## 2. Upload viết thế nào?

```java
@PostMapping(value = "/files", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
ResponseEntity<FileResponse> upload(@RequestParam("file") MultipartFile file) throws IOException {
    String type = detector.detect(file.getInputStream());     // magic bytes
    if (!ALLOWED_TYPES.contains(type)) throw new BadRequestException("UNSUPPORTED_TYPE");
    try (InputStream in = file.getInputStream()) { return created(storage.save(in, type)); }
}
```

## 3. File vài trăm MB thì sao?

Đi qua app nghĩa là giữ một thread suốt lúc upload. Tốt hơn: client xin **presigned URL** (link tạm có hạn) rồi **upload thẳng lên S3/MinIO**; app chỉ xử lý sau đó.

## Câu hỏi nối tiếp

- **Giới hạn mặc định?** `max-file-size` 1 MB, `max-request-size` 10 MB; Nginx có giới hạn riêng.
- **Download có cần kiểm quyền?** Có; id đoán được mà không kiểm chủ là lỗi IDOR.
- **Bẫy:** "Kiểm đuôi `.jpg` là đủ." Đuôi do client đặt; phải đọc nội dung.
