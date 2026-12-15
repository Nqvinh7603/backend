---
title: "Upload file trong Spring Boot bằng S3 presigned URL"
description: "Vì sao không nên cho file đi qua Spring Boot; luồng presigned PUT từ browser lên S3 (xin URL, upload, xác nhận); controller với AWS SDK v2 kiểm tra loại và size, key theo user; checklist bảo mật; multipart upload cho file lớn; các lỗi hay gặp như CORS, sai Content-Type, lệch giờ và hạn URL dài hơn session của role."
date: 2026-12-06
area: devops-tooling
level: mid
access: pro
kind: practice
series: backend-advanced
tags: [aws, s3, presigned-url, upload, spring-boot, multipart-upload]
---

:::summary
```mermaid
sequenceDiagram
  participant C as Client
  participant A as Spring Boot
  participant S as S3
  C->>A: xin URL (type, size)
  A-->>C: presigned PUT URL + key
  C->>S: PUT file
  C->>A: confirm(key)
  A->>S: HeadObject
```

- Upload qua server giữ thread, RAM và băng thông; presigned URL cho client PUT thẳng lên S3.
- Backend kiểm tra user, type, size, tự đặt key `uploads/{userId}/{uuid}` rồi ký URL hạn vài phút.
- Upload xong, client gọi confirm; backend `HeadObject` kiểm tra rồi mới lưu metadata.
- File lớn dùng multipart upload, kèm lifecycle rule huỷ upload dở dang.
- Lỗi hay gặp: CORS, `Content-Type` ký khác lúc gửi, lệch giờ, hạn URL dài hơn session của role.

**Đọc tiếp nếu:** app đang nhận file qua `MultipartFile`, hoặc bạn sắp duyệt code AI viết phần upload.
:::

## 1. Vấn đề

App nhận ảnh qua `MultipartFile`. Một video 200 MB giữ một thread Tomcat và một connection hàng chục giây. Vài chục user cùng upload là hết thread pool, API chậm cho mọi người, băng thông server tốn gấp đôi (vào rồi ra S3).

## 2. Ý chính

**Presigned URL** là link tạm có chữ ký: ai cầm link thì upload đúng một object, đúng key, trong thời gian ngắn. Bucket vẫn private, client không cần AWS credentials.

### 2.1 Luồng nào?

1. Client gọi backend, gửi tên, `Content-Type` và size.
2. Backend kiểm tra user, type, size; tạo key; ký URL hạn 5 phút.
3. Client `PUT` file thẳng lên URL, kèm đúng `Content-Type`.
4. Client gọi `confirm(key)`; backend `HeadObject`, rồi lưu metadata vào database.

### 2.2 Chọn cách nào?

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `MultipartFile` qua server | file nhỏ (vài trăm KB), cần xử lý ngay | file lớn hoặc nhiều user cùng lúc |
| Presigned PUT | ảnh, tài liệu, video vừa | cần giới hạn khoảng size (dùng POST policy) |
| Presigned POST + policy | cần `content-length-range` | muốn code đơn giản nhất |
| Multipart + presigned part | file trên khoảng 100 MB, cần resume | file nhỏ |

## 3. Trong Spring Boot

Dùng AWS SDK for Java v2; `S3Presigner` là một bean, credentials lấy từ IAM role.

```java
@PostMapping("/files/upload-url")
UploadUrl create(@AuthenticationPrincipal UserPrincipal user, @Valid @RequestBody UploadRequest body) {
    if (!ALLOWED.contains(body.contentType()) || body.size() > MAX_SIZE)
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
    String key = "uploads/" + user.id() + "/" + UUID.randomUUID();   // không dùng tên file của client
    PutObjectRequest put = PutObjectRequest.builder().bucket(bucket).key(key)
        .contentType(body.contentType()).contentLength(body.size()).build();
    PresignedPutObjectRequest signed = presigner.presignPutObject(r -> r
        .signatureDuration(Duration.ofMinutes(5)).putObjectRequest(put));
    return new UploadUrl(key, signed.url().toString());
}
```

`Content-Type` và `Content-Length` đã ký vào URL: client gửi khác thì S3 trả `403 SignatureDoesNotMatch`.

::::deep[Endpoint confirm: kiểm tra file có thật rồi mới lưu]
```java
@PostMapping("/files/confirm")
FileDto confirm(@AuthenticationPrincipal UserPrincipal user, @RequestBody ConfirmRequest body) {
    if (!body.key().startsWith("uploads/" + user.id() + "/"))
        throw new ResponseStatusException(HttpStatus.FORBIDDEN);       // key của người khác
    HeadObjectResponse head = s3.headObject(r -> r.bucket(bucket).key(body.key()));  // 404 nếu chưa upload
    return files.save(new FileRecord(user.id(), body.key(), head.contentType(), head.contentLength()));
}
```
Thay vì client báo, có thể để S3 gửi event `ObjectCreated` vào SQS rồi worker lưu metadata và quét virus.
::::

::::deep[File lớn: multipart upload]
Từ khoảng 100 MB, chia file thành các part (5 MiB trở lên, tối đa 10.000 part).

1. Backend `createMultipartUpload` lấy `uploadId`.
2. Với mỗi part, ký `UploadPartPresignRequest` (bucket, key, `uploadId`, `partNumber`) bằng `presignUploadPart`.
3. Client PUT từng part, song song, và giữ `ETag` ở response header (CORS phải `ExposeHeaders: ETag`).
4. Backend gọi `completeMultipartUpload` với danh sách `partNumber` + `ETag`.

Part chưa Complete vẫn tính tiền: thêm lifecycle rule `AbortIncompleteMultipartUpload` sau 7 ngày.
::::

## 4. Làm việc với AI

**Giao cho AI:** viết controller, cấu hình CORS và lifecycle, test với Testcontainers hoặc LocalStack.

**Tự kiểm trong code AI viết:**

- [ ] Key do backend tạo (`uploads/{userId}/{uuid}`), không lấy từ tên file client gửi.
- [ ] Hạn URL vài phút; không log URL (query chứa `X-Amz-Signature`).
- [ ] `Content-Type` và size được ký, và kiểm lại bằng `HeadObject`.
- [ ] Role chỉ có `s3:PutObject` và `s3:GetObject` (`HeadObject` cần quyền này) trên đúng prefix; bucket bật Block Public Access.
- [ ] Endpoint confirm kiểm key thuộc về user, không lưu metadata khi chưa có file.
- [ ] Có CORS (`PUT`, `Content-Type`, `ETag`) và lifecycle huỷ multipart dở dang.

**Lỗi hay gặp:**

| Triệu chứng | Nguyên nhân |
| --- | --- |
| Browser báo CORS khi PUT | bucket chưa cho origin, method `PUT`, header `Content-Type` |
| `403 SignatureDoesNotMatch` | `Content-Type` hoặc header đã ký khác lúc gửi |
| `403 Request has expired` hoặc URL chết sớm | máy lệch giờ, hoặc hạn dài hơn session của IAM role |
| Part nhiều, không Complete được | client không đọc được `ETag` (thiếu `ExposeHeaders`) |

## 5. Bài tập

### Bài 1: Duyệt endpoint upload AI viết

AI viết endpoint dưới đây và báo "an toàn vì đã dùng presigned URL". Tìm ít nhất ba lỗi.

```java
String key = "uploads/" + body.fileName();
PutObjectRequest put = PutObjectRequest.builder().bucket(bucket).key(key).build();
return presigner.presignPutObject(r -> r
    .signatureDuration(Duration.ofDays(7)).putObjectRequest(put)).url().toString();
```

::::deep[Lời giải Bài 1]
- Key lấy từ tên file của client: ghi đè file người khác, hoặc `../`; phải là `uploads/{userId}/{uuid}`.
- Hạn 7 ngày: URL lộ là dùng được cả tuần, và với role thì cũng không sống nổi 7 ngày; để 5 phút.
- Không ký `Content-Type` và size: ai cũng đẩy file bất kỳ, rất lớn, rồi phục vụ lại như HTML.
- Không kiểm user, không có bước confirm kiểm file sau khi upload.
::::

## Tóm tắt

- Presigned URL cho client PUT thẳng lên S3; server chỉ kiểm tra và ký.
- Key do backend đặt, hạn vài phút, ký `Content-Type` và size.
- Xác nhận bằng `HeadObject` rồi mới lưu metadata.
- File lớn: multipart upload và lifecycle huỷ upload dở.
- URL không thu hồi từng cái được, nên giữ hạn ngắn và không log URL.

Đọc thêm: [CI/CD cho backend Spring Boot](/posts/ci-cd-pipeline-cho-backend).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| presigned URL | /priːˈsaɪnd ˌjuː ɑːr ˈɛl/ | link tạm có chữ ký | "The client uploads straight to S3 with a presigned URL." |
| bucket | /ˈbʌkɪt/ | "thùng" chứa object của S3 | "The bucket is private; Block Public Access is on." |
| multipart upload | /ˈmʌltipɑːrt ˈʌplɒd/ | upload chia thành nhiều part | "For files over 100 MB we use multipart upload." |
| expiry | /ɪkˈspaɪəri/ | thời điểm hết hạn | "We keep the expiry to five minutes." |
| lifecycle rule | /ˈlaɪfsaɪkl ruːl/ | luật tự chuyển hoặc xoá object | "A lifecycle rule aborts incomplete multipart uploads." |
