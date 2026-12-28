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
  why: "Tên từ client có thể chứa `../` để ghi ra ngoài thư mục, và đuôi file có thể bị giả. Hãy tự sinh tên và kiểm magic bytes; `MultipartFile` không tự làm sạch tên."
  wrong:
    - "Tên vẫn chứa `../` nên file bị ghi ra ngoài thư mục upload. Đuôi `.png` cũng không chứng minh nội dung là ảnh."
    - "`getOriginalFilename()` trả đúng chuỗi client gửi, kể cả `../`. Spring không làm sạch giúp."
    - "Giới hạn kích thước chỉ chống đầy đĩa. File nhỏ vẫn ghi được vào đường dẫn nguy hiểm."
---

## Trả lời ngắn

Upload nhận `MultipartFile` có giới hạn kích thước, download trả `Resource` kèm `Content-Disposition: attachment`. Server tự đặt tên file, kiểm nội dung thật và luôn stream.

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

## 1. Tên file `../../etc/cron.d/job.png` gây path traversal

`getOriginalFilename()` trả về đúng chuỗi client gửi, kể cả `../`. Ghép chuỗi đó vào thư mục upload là file có thể bị ghi ra ngoài thư mục. Vì vậy hãy lưu theo UUID do server sinh; tên gốc chỉ nên giữ trong DB để hiển thị.

Đuôi `.png` và header `Content-Type` cũng do client đặt. Muốn biết file có thật là ảnh không thì đọc magic bytes, tức vài byte đầu của file, rồi so với danh sách loại được phép.

## 2. Kiểm magic bytes trước khi lưu `MultipartFile`

```java
@PostMapping(value = "/files", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
ResponseEntity<FileResponse> upload(@RequestParam("file") MultipartFile file) throws IOException {
    String type = detector.detect(file.getInputStream());     // magic bytes
    if (!ALLOWED_TYPES.contains(type)) throw new BadRequestException("UNSUPPORTED_TYPE");
    try (InputStream in = file.getInputStream()) { return created(storage.save(in, type)); }
}
```

File được chuyển qua `InputStream`. Gọi `file.getBytes()` sẽ nạp cả file vào heap, vài người upload cùng lúc là có thể hết bộ nhớ. File vượt giới hạn thì trả 413.

## 3. Upload file vài trăm MB bằng presigned URL

File đi qua app thì một thread bị giữ suốt thời gian upload. Với file lớn, cho client xin presigned URL (link tạm có hạn) rồi gửi thẳng lên S3 hoặc MinIO. App nhận thông báo khi xong và kiểm nội dung sau đó, trước khi cho người khác tải.

## Câu hỏi nối tiếp

- **Giới hạn mặc định là bao nhiêu?** `max-file-size` 1 MB, `max-request-size` 10 MB; Nginx có giới hạn riêng.
- **Download có cần kiểm quyền?** Có. Id đoán được mà không kiểm chủ file là lỗi IDOR.
- **Bẫy:** Chỉ kiểm đuôi `.jpg` thì ai cũng qua được bằng cách đổi tên file HTML hay script trước khi gửi.
