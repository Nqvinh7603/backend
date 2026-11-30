---
title: "Upload và download file trong Spring Boot thế nào cho an toàn, kể cả file lớn?"
level: mid
access: pro
order: 270
subtopic: web-mvc
tags: [file-upload, multipart, security, spring-mvc]
posts: [thiet-ke-rest-api-nang-cao, thiet-ke-rest-api-spring-boot]
related: [async-job-202-accepted-rest, spring-responseentity-vs-responsestatus, owasp-top-10-spring-boot]
---

## Trả lời ngắn

Upload nhận **`MultipartFile`** qua `@RequestParam("file")`, giới hạn bằng `spring.servlet.multipart.max-file-size` và `max-request-size`. Download trả **`Resource`** kèm header **`Content-Disposition: attachment`**. Phần khó là an toàn: **tự sinh tên file** (không dùng tên client gửi làm đường dẫn), **kiểm nội dung thật** chứ không tin đuôi file, **stream** thay vì đọc cả file vào RAM. File lớn thì cho client **upload thẳng lên object storage** bằng presigned URL.

## 1. Upload tối thiểu viết thế nào?

```java
@PostMapping(value = "/files", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
ResponseEntity<FileResponse> upload(@RequestParam("file") MultipartFile file) throws IOException {
    if (file.isEmpty()) throw new BadRequestException("EMPTY_FILE");
    String type = detector.detect(file.getInputStream());   // magic bytes, không tin Content-Type
    if (!ALLOWED_TYPES.contains(type)) throw new BadRequestException("UNSUPPORTED_TYPE");
    try (InputStream in = file.getInputStream()) {        // stream, không getBytes()
        FileResponse saved = storage.save(in, file.getSize(), type);
        return ResponseEntity.created(URI.create("/files/" + saved.id())).body(saved);
    }
}
```

Vượt giới hạn kích thước: Spring ném `MaxUploadSizeExceededException`; bắt ở advice và trả **413**.

## 2. Phải kiểm những gì?

- **Tên file**: lưu theo id/UUID do server sinh; tên gốc chỉ là metadata. Dùng thẳng `../../etc/passwd` làm đường dẫn là **path traversal**.
- **Loại file**: đọc **magic bytes** (ví dụ bằng Apache Tika), whitelist loại cho phép. `Content-Type` và đuôi file do client tự đặt.
- **Nơi lưu**: object storage (S3, MinIO) hoặc thư mục ngoài web root, không lưu blob lớn vào DB chính.
- **Ảnh, PDF từ người dùng**: cân nhắc quét virus, xoá metadata EXIF (có toạ độ GPS).

## 3. Download viết thế nào?

```java
@GetMapping("/files/{id}")
ResponseEntity<Resource> download(@PathVariable UUID id) {
    StoredFile f = storage.find(id);                       // kiểm quyền sở hữu trước
    return ResponseEntity.ok()
        .contentType(MediaType.parseMediaType(f.contentType()))
        .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
            .filename(f.originalName(), StandardCharsets.UTF_8).build().toString())
        .body(new InputStreamResource(f.open()));         // stream, không nạp cả file
}
```

`ContentDisposition` tự encode tên có dấu tiếng Việt theo RFC 5987. Thêm `X-Content-Type-Options: nosniff` để trình duyệt không tự đoán file thành HTML/JS.

## 4. File vài trăm MB thì sao?

Đi qua app server nghĩa là chiếm một thread và băng thông suốt quá trình upload. Cách tốt hơn:

| Bước | Ai làm |
|---|---|
| Xin presigned URL (có hạn, giới hạn kích thước, loại file) | Client gọi API |
| Upload thẳng lên S3/MinIO | Client |
| Báo xong, kiểm và xử lý (quét, tạo thumbnail) | API, thường qua job bất đồng bộ |

Download cũng vậy: trả presigned GET URL hoặc CDN, thay vì stream qua app.

## Tóm tắt

- Upload: `MultipartFile`, giới hạn kích thước, lỗi quá cỡ trả 413.
- Tự sinh tên file, kiểm magic bytes, whitelist loại.
- Download: `Resource` + `Content-Disposition`, luôn stream.
- File lớn: presigned URL lên object storage.

## Câu hỏi nối tiếp

- **Giới hạn mặc định là bao nhiêu?** `max-file-size` 1 MB, `max-request-size` 10 MB; reverse proxy (Nginx `client_max_body_size`) có giới hạn riêng, phải chỉnh cùng lúc.
- **Download có cần kiểm quyền không?** Có: id đoán được mà không kiểm chủ sở hữu là IDOR; presigned URL nên sống vài phút.
- **Upload nhiều file một lần?** `@RequestParam("files") List<MultipartFile> files`, nhưng giới hạn số lượng.
- **Bẫy:** "Kiểm đuôi `.jpg` là đủ an toàn." Đuôi và `Content-Type` đều do client đặt; phải đọc nội dung.

::::deep[Multipart bên trong và file tạm]
Servlet container ghi phần multipart vượt `spring.servlet.multipart.file-size-threshold` (mặc định 0) ra **thư mục tạm** trước khi controller chạy, nên `MultipartFile` thường là file trên đĩa chứ không phải trong RAM. Container trong Kubernetes cần đủ dung lượng ephemeral cho thư mục tạm, nếu không pod bị evict khi nhiều người upload cùng lúc. Request bị huỷ giữa chừng có thể để lại file tạm; container dọn khi request kết thúc, nhưng hãy giám sát dung lượng `/tmp`.
::::
