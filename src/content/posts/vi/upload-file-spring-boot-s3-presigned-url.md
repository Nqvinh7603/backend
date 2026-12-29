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

Khách gửi lên app một video 200 MB. Controller nhận bằng `MultipartFile`, nên một thread Tomcat phải chờ nhận đủ 200 MB đó, mạng nhà khách chậm thì mất vài chục giây. Nhận xong, server lại gửi 200 MB đó sang S3. Tomcat mặc định có 200 thread, gặp lúc đông người upload thì cả những request không liên quan tới file cũng phải xếp hàng.

Với ảnh đại diện vài trăm KB cần cắt nhỏ ngay, `MultipartFile` vẫn gọn nhất, cứ dùng. Khi file lớn hơn hoặc nhiều người gửi cùng lúc, nên để browser gửi file thẳng lên S3.

## Presigned URL cho browser gửi file thẳng lên S3

Presigned URL là một link S3 mang sẵn chữ ký của backend, chỉ dùng để PUT một object, vào một key đã định, trong vài phút. Bucket vẫn private, browser không phải cầm AWS credentials.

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

Server giờ chỉ xử lý hai request JSON nhỏ. Video 200 MB không đi qua nó nữa.

## Tạo presigned URL bằng S3Presigner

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

Key do backend tự đặt. Nếu lấy tên file của client thì hai người cùng gửi `avatar.png` sẽ đè lên nhau. Muốn giữ tên gốc để hiển thị thì lưu nó vào một cột trong database.

`Content-Type` và `Content-Length` nằm trong phần được ký, nên khai 1 MB rồi gửi 1 GB sẽ bị S3 từ chối bằng `403 SignatureDoesNotMatch`. Nhờ vậy chỗ kiểm `MAX_SIZE` ở đầu hàm mới có tác dụng. Tuy nhiên S3 chỉ so header, không mở file ra xem: một file HTML khai là `image/png` vẫn lên được. File sẽ cho người khác xem thì phải đọc nội dung kiểm lại sau khi upload.

Ai cầm được URL cũng dùng được, mà bạn không thu hồi riêng một URL được, nên để hạn 5 phút và đừng ghi URL vào log. Đặt hạn dài cũng ít tác dụng: URL ký bằng role sẽ hết hiệu lực khi phiên của role hết.

## Kiểm tra file đã upload bằng HeadObject

Upload xong, client gọi `confirm` để báo cho backend. Backend không nên tin ngay, vì client có thể báo khi file chưa lên, hoặc gửi key của người khác.

```java
@PostMapping("/files/confirm")
FileDto confirm(@AuthenticationPrincipal UserPrincipal user, @RequestBody ConfirmRequest body) {
    if (!body.key().startsWith("uploads/" + user.id() + "/"))
        throw new ResponseStatusException(HttpStatus.FORBIDDEN);       // key của người khác
    HeadObjectResponse head = s3.headObject(r -> r.bucket(bucket).key(body.key()));  // chưa có file thì ném lỗi
    return files.save(new FileRecord(user.id(), body.key(), head.contentType(), head.contentLength()));
}
```

Chỗ hay mất thời gian là quyền của role. `HeadObject` cần `s3:GetObject`. Khi file chưa có, S3 chỉ trả 404 nếu role có thêm `s3:ListBucket`. Thiếu quyền đó thì bạn nhận 403 và dễ mất thời gian soát policy, trong khi thật ra file chưa được upload. Bắt cả hai mã này và trả cho client câu "chưa thấy file", đừng để thành lỗi 500. `s3:PutObject` và `s3:GetObject` cũng chỉ nên cấp trên `uploads/*`, và bucket phải bật Block Public Access.

Khách đóng tab ngay sau khi upload thì `confirm` không bao giờ tới, trong bucket còn lại một file mà database không biết tới. Mới làm thì chấp nhận được. Khi cần quét virus, hoặc thấy file mồ côi nhiều lên, hãy để S3 gửi event `ObjectCreated` vào SQS rồi một worker kiểm file và lưu metadata.

## Multipart upload cho file trên 100 MB

Một lần PUT mà rớt mạng ở MB thứ 190 thì phải gửi lại từ đầu. Từ khoảng 100 MB nên dùng multipart upload: file chia thành nhiều part, part nào hỏng thì gửi lại đúng part đó. Mỗi part ít nhất 5 MiB, trừ part cuối, và nhiều nhất 10.000 part.

1. Backend gọi `createMultipartUpload` để lấy `uploadId`.
2. Với mỗi part, backend ký một `UploadPartPresignRequest` (bucket, key, `uploadId`, `partNumber`) bằng `presignUploadPart`.
3. Client PUT các part, chạy song song được, và giữ lại `ETag` trong header của từng response.
4. Backend gọi `completeMultipartUpload` với danh sách `partNumber` và `ETag`.

Upload bỏ dở không tự biến mất. Các part đã gửi vẫn nằm trong bucket và vẫn tính tiền, mà danh sách object thì không hiện chúng. Thêm lifecycle rule `AbortIncompleteMultipartUpload` sau 7 ngày ngay từ lúc viết tính năng.

## Tìm nguyên nhân lỗi CORS và 403 khi upload lên S3

Thử nhanh bằng `curl` trước: `curl` gửi được mà browser không gửi được thì gần như chắc là CORS.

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
