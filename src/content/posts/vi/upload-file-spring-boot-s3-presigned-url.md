---
title: "Upload file trong Spring Boot bằng S3 presigned URL"
description: "Cho browser đưa file thẳng lên S3, Spring Boot chỉ ký URL rồi kiểm lại sau khi upload. Có phần chia nhỏ file lớn và cách dò khi gặp lỗi CORS hay SignatureDoesNotMatch."
date: 2026-12-06
area: devops-tooling
level: mid
access: pro
kind: practice
series: backend-advanced
tags: [aws, s3, presigned-url, upload, spring-boot, multipart-upload]
---

:::summary
Backend kiểm tra người dùng, loại file và kích thước, rồi ký một URL chỉ sống vài phút. Browser PUT file thẳng lên S3 bằng URL đó và báo lại khi xong. Backend hỏi S3 xem file có thật chưa rồi mới ghi vào database.
:::

Khách gửi lên app một video 200 MB. Controller nhận bằng `MultipartFile`, nên một thread Tomcat phải chờ nhận đủ 200 MB, có khi vài chục giây, rồi gửi lại từng ấy sang S3. Tomcat mặc định có 200 thread, đông người upload thì cả request không liên quan tới file cũng phải xếp hàng. Ảnh đại diện vài trăm KB cần cắt nhỏ ngay thì vẫn nên dùng `MultipartFile`.

## Presigned URL cho browser gửi file thẳng lên S3

**File lớn hoặc nhiều người gửi cùng lúc thì để browser gửi thẳng lên S3, server chỉ xử lý hai request JSON nhỏ.**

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

Presigned URL là một link S3 mang sẵn chữ ký của backend. Nó chỉ dùng để PUT một object, vào một key đã định, trong vài phút. Bucket vẫn private, browser không phải cầm AWS credentials.

## Tạo presigned URL bằng S3Presigner

**Backend tự đặt key và ký cả loại file lẫn kích thước, nên client không ghi đè file người khác hay gửi file quá cỡ được.**

Với AWS SDK for Java v2, khai `S3Presigner` một lần thành bean, credentials lấy từ IAM role của server.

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

- Lấy tên file của client làm key thì hai người cùng gửi `avatar.png` sẽ đè lên nhau.
- Khai 1 MB rồi gửi 1 GB thì S3 từ chối bằng `403 SignatureDoesNotMatch`.
- S3 chỉ so header. File HTML khai là `image/png` vẫn lên được, nên file cho người khác xem thì phải đọc nội dung kiểm lại.
- Ai cầm URL cũng dùng được và không thu hồi riêng được, nên để hạn 5 phút và đừng ghi vào log. URL ký bằng role còn hết hiệu lực khi phiên của role hết.

## Kiểm tra file đã upload bằng HeadObject

**Client báo "đã upload" thì chưa đáng tin: backend phải kiểm key có thuộc người đó và hỏi S3 xem file có thật không.**

```java
@PostMapping("/files/confirm")
FileDto confirm(@AuthenticationPrincipal UserPrincipal user, @RequestBody ConfirmRequest body) {
    if (!body.key().startsWith("uploads/" + user.id() + "/"))
        throw new ResponseStatusException(HttpStatus.FORBIDDEN);       // key của người khác
    HeadObjectResponse head = s3.headObject(r -> r.bucket(bucket).key(body.key()));  // chưa có file thì ném lỗi
    return files.save(new FileRecord(user.id(), body.key(), head.contentType(), head.contentLength()));
}
```

| Role có quyền | File chưa có thì S3 trả |
| --- | --- |
| `s3:GetObject` và `s3:ListBucket` | 404 |
| Chỉ `s3:GetObject` | 403, dễ tưởng là sai policy |

Bắt cả hai mã và trả "chưa thấy file", đừng để thành lỗi 500. Chỉ cấp `s3:PutObject` và `s3:GetObject` trên `uploads/*`, và bật Block Public Access.

Khách đóng tab thì `confirm` không tới, bucket còn một file mà database không biết. Khi cần quét virus hoặc file mồ côi nhiều lên, để S3 gửi event `ObjectCreated` vào SQS cho một worker kiểm và lưu metadata.

## Multipart upload cho file trên 100 MB

**Từ khoảng 100 MB thì chia file thành nhiều part, để rớt mạng chỉ phải gửi lại part hỏng.**

Mỗi part ít nhất 5 MiB, trừ part cuối, và nhiều nhất 10.000 part.

1. Backend gọi `createMultipartUpload` để lấy `uploadId`.
2. Với mỗi part, backend ký một `UploadPartPresignRequest` (bucket, key, `uploadId`, `partNumber`) bằng `presignUploadPart`.
3. Client PUT các part, song song được, và giữ `ETag` trong header của từng response.
4. Backend gọi `completeMultipartUpload` với danh sách `partNumber` và `ETag`.

Upload bỏ dở vẫn tính tiền mà danh sách object không hiện. Thêm lifecycle rule `AbortIncompleteMultipartUpload` sau 7 ngày ngay từ đầu.

## Tìm nguyên nhân lỗi CORS và 403 khi upload lên S3

**Thử bằng `curl` trước: `curl` gửi được mà browser không gửi được thì gần như chắc là CORS.**

| Bạn thấy | Xem chỗ này |
| --- | --- |
| Browser báo CORS khi PUT | CORS của bucket phải cho origin của bạn, method `PUT` và header `Content-Type` |
| `403 SignatureDoesNotMatch` | `Content-Type` hoặc size lúc gửi khác lúc ký |
| `403 Request has expired` | URL quá hạn, hoặc đồng hồ của máy ký bị lệch |
| URL hết hiệu lực sớm hơn hạn đã đặt | phiên của IAM role đã hết |
| Gửi đủ part mà không Complete được | client không đọc được `ETag`, CORS thiếu `ExposeHeaders: ETag` |

## Bài tập

### Bài 1: Tìm lỗi trong endpoint tạo presigned URL do AI viết

AI viết đoạn dưới đây và báo "an toàn vì đã dùng presigned URL". Tìm ít nhất ba lỗi.

```java
String key = "uploads/" + body.fileName();
PutObjectRequest put = PutObjectRequest.builder().bucket(bucket).key(key).build();
return presigner.presignPutObject(r -> r
    .signatureDuration(Duration.ofDays(7)).putObjectRequest(put)).url().toString();
```

::::deep[Lời giải Bài 1]
- Key lấy từ tên file của client, nên ai cũng có thể chọn đúng tên để đè lên file người khác. Phải là `uploads/{userId}/{uuid}`.
- Hạn 7 ngày: URL lộ ra là dùng được cả tuần. Nếu ký bằng role thì URL còn hết hiệu lực trước 7 ngày, khi phiên của role hết. Nên đặt 5 phút.
- Không ký `Content-Type` và size, nên đẩy file gì, to cỡ nào cũng được, kể cả một trang HTML.
- Không kiểm người dùng, và không có bước nào xem file đã lên thật chưa.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| presigned URL | /priːˈsaɪnd ˌjuː ɑːr ˈɛl/ | link tạm có chữ ký | "The client uploads straight to S3 with a presigned URL." |
| bucket | /ˈbʌkɪt/ | "thùng" chứa object của S3 | "The bucket is private; Block Public Access is on." |
| multipart upload | /ˈmʌltipɑːrt ˈʌplɒd/ | upload chia thành nhiều part | "For files over 100 MB we use multipart upload." |
| expiry | /ɪkˈspaɪəri/ | thời điểm hết hạn | "We keep the expiry to five minutes." |
| lifecycle rule | /ˈlaɪfsaɪkl ruːl/ | luật tự chuyển hoặc xoá object | "A lifecycle rule aborts incomplete multipart uploads." |
