---
status: hidden
title: "Tạo presigned URL trong Spring Boot bằng AWS SDK v2 thế nào? Vì sao hạn URL bị cắt ngắn khi ký bằng IAM role?"
level: mid
access: pro
order: 1340
subtopic: aws
tags: [aws, s3, presigned-url, spring-boot, sdk-v2]
related: [aws-iam-role-for-ec2-no-access-keys, s3-direct-upload-presigned-put-flow]
posts: [upload-file-spring-boot-s3-presigned-url]
quiz:
  question: "App chạy trên ECS với task role, ký presigned URL hạn 12 giờ nhưng URL chết sau khoảng 6 giờ. Nguyên nhân khả dĩ nhất?"
  options:
    - "S3 giới hạn mọi presigned URL tối đa 6 giờ"
    - "Bucket bật versioning nên URL hết hạn sớm"
    - "Region của S3Presigner khác region của bucket"
    - "URL ký bằng credentials tạm của role nên chết khi session hết hạn"
  answer: 3
  why: "Chữ ký dùng credentials tạm (kèm session token) nên URL hết hiệu lực khi session hết, dù Expires dài hơn. Ký bằng role thì đặt hạn ngắn, vài phút."
  wrong:
    - "Presigned URL ký bằng SigV4 được hạn tối đa 7 ngày. Giới hạn ngắn hơn đến từ credentials dùng để ký."
    - "Versioning chỉ giữ các phiên bản của object, không liên quan tới hạn của URL."
    - "Sai region thì URL lỗi ngay từ lần gọi đầu, không chạy được 6 giờ rồi mới chết."
---

## Trả lời ngắn

`S3Presigner` ký URL ngay trong app bằng credentials của IAM role, nên URL chết khi credentials tạm hết hạn.

```mermaid
flowchart LR
  R["IAM role (credentials tạm)"] --> P["S3Presigner"]
  P --> U["URL + chữ ký"]
  R -. "hết session" .-> X["URL chết"]
```

**3 ý phải nói:**

1. Một bean `S3Presigner`, không access key trong code.
2. Role cần `s3:PutObject` trên đúng prefix.
3. Hạn thực = min(hạn đặt, session còn lại của role).

## 1. Code

```java
@Bean(destroyMethod = "close")
S3Presigner s3Presigner() {
    return S3Presigner.builder().region(Region.AP_SOUTHEAST_1).build();
}

String presignPut(String key, String contentType) {
    PutObjectRequest put = PutObjectRequest.builder()
        .bucket("app-uploads").key(key).contentType(contentType).build();
    PutObjectPresignRequest req = PutObjectPresignRequest.builder()
        .signatureDuration(Duration.ofMinutes(5)).putObjectRequest(put).build();
    return presigner.presignPutObject(req).url().toString();
}

String presignGet(String key) {   // tải về
    GetObjectPresignRequest req = GetObjectPresignRequest.builder()
        .signatureDuration(Duration.ofMinutes(5))
        .getObjectRequest(r -> r.bucket("app-uploads").key(key)).build();
    return presigner.presignGetObject(req).url().toString();
}
```

## 2. Hạn của URL

- Chữ ký SigV4 tối đa 7 ngày, và chỉ khi ký bằng key dài hạn của IAM user.
- Role cho credentials tạm (ECS, EC2 instance profile, Lambda): URL chết khi credentials hết hạn, có thể sớm hơn `signatureDuration`.
- `Content-Type` đã ký vào request thì client phải gửi đúng header đó.

## Câu hỏi nối tiếp

- **Presigner có gọi S3 không?** Không, chỉ tính chữ ký; URL sai quyền chỉ lộ lỗi khi client dùng.
- **Cần quyền gì?** Role của app cần quyền object tương ứng; URL chỉ làm được điều role làm được.
- **Bẫy:** tạo `S3Presigner` mới cho mỗi request, hoặc nhúng access key dài hạn vào app để URL sống lâu hơn.
