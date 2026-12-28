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
  question: "App chạy trên ECS với task role, ký presigned URL hạn 12 giờ nhưng URL hết hiệu lực sau khoảng 6 giờ. Nguyên nhân khả dĩ nhất?"
  options:
    - "S3 giới hạn mọi presigned URL tối đa 6 giờ"
    - "Bucket bật versioning nên URL hết hạn sớm"
    - "Region của S3Presigner khác region của bucket"
    - "URL ký bằng credentials tạm của role nên hỏng khi session hết hạn"
  answer: 3
  why: "Chữ ký dùng credentials tạm (kèm session token) nên URL hết hiệu lực khi session hết, dù Expires dài hơn. Ký bằng role thì đặt hạn ngắn, vài phút."
  wrong:
    - "Presigned URL ký bằng SigV4 được hạn tối đa 7 ngày. Giới hạn ngắn hơn đến từ credentials dùng để ký."
    - "Versioning chỉ giữ các phiên bản của object, không liên quan tới hạn của URL."
    - "Sai region thì URL lỗi ngay từ lần gọi đầu, không chạy được 6 giờ rồi mới hỏng."
---

## Trả lời ngắn

`S3Presigner` ký URL ngay trong app bằng credentials của IAM role. Credentials đó là loại tạm, nên chúng hết hạn thì URL cũng mất hiệu lực.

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

## 1. Ký presigned URL bằng bean `S3Presigner`

Hàm `presignPut` chỉ tính chữ ký trong bộ nhớ rồi trả về một chuỗi URL, không gọi tới S3. SDK tự lấy credentials từ role của máy hay task, nên code không có access key nào.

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

Vì chưa hỏi S3 nên role thiếu quyền thì hàm vẫn trả URL bình thường, tới lúc client dùng mới nhận 403. Client PUT cũng phải gửi đúng `Content-Type` đã ký, lệch là lỗi chữ ký.

## 2. Hạn URL phụ thuộc session của IAM role

Trên ECS với task role, URL đặt hạn 12 giờ có thể hỏng sau khoảng 6 giờ. URL mang theo session token của role, và S3 kiểm cả token lẫn hạn ghi trên URL. Token hết hạn trước thì URL hỏng trước, dù `signatureDuration` còn mấy tiếng. EC2 instance profile và Lambda cũng vậy.

SigV4 cho tối đa 7 ngày, nhưng muốn tới đó phải ký bằng key dài hạn của IAM user, thứ không nên để trong app. Cách gọn hơn là đặt hạn vài phút và cấp URL mới mỗi khi client cần.

## Câu hỏi nối tiếp

- **URL có làm được nhiều hơn role không?** Không. Role chỉ đọc được `reports/` thì URL nó ký cũng chỉ tải được từ đó.
- **Vì sao để `S3Presigner` làm bean dùng chung?** Tạo mới cho mỗi request là dựng lại bộ lấy credentials mỗi lần, tốn công và dễ quên đóng.
- **Bẫy:** Nhúng access key dài hạn vào app để URL sống lâu. Key lộ thì người ta có toàn bộ quyền của user đó cho tới khi bạn khoá key.
