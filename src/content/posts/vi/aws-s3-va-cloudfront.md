---
title: "AWS S3 và CloudFront: lưu file, presigned URL từ Spring Boot và CDN phía trước"
description: "S3 bucket, object, key và tính nhất quán; storage class và lifecycle; versioning, mã hoá, Block Public Access và bucket policy; presigned URL để upload/download từ Spring Boot; multipart upload; CloudFront làm CDN trước S3 với origin, cache behavior, invalidation và OAC."
date: 2026-11-20
area: devops-tooling
level: mid
kind: concept
series: backend-advanced
tags: [aws, s3, cloudfront, cdn, presigned-url, spring-boot]
---

Service backend nào cũng phải lưu file: ảnh đại diện, hoá đơn PDF, video. Trên AWS, mặc định là S3 để lưu và CloudFront để phát. Sau bài này bạn giải thích được hai dịch vụ ghép với nhau thế nào và Spring Boot đứng ở đâu trong luồng upload.

:::summary
- S3 lưu **object** trong **bucket**, định danh bằng **key**; không có thư mục thật, chỉ có prefix trong key.
- S3 **nhất quán mạnh**: ghi xong, đọc hoặc list ngay là thấy bản mới.
- Bucket mặc định **riêng tư** và mã hoá sẵn. Đừng mở public.
- **Presigned URL**: Spring Boot ký một URL có hạn, trình duyệt upload/download thẳng với S3.
- File lớn dùng **multipart upload**, kèm lifecycle rule dọn upload dở.
- **CloudFront** cache file ở edge gần người dùng, đọc bucket riêng tư qua **OAC**.
- Bẫy số 1: URL ký bằng role chết theo credential tạm của role, dù bạn đặt hạn 7 ngày.

**Hình dung:** S3 là kho gửi đồ, mỗi món có một mã vé (key); presigned URL là vé dùng trong vài phút; CloudFront là các quầy phát đồ đặt gần nhà khách.
:::

## Sơ đồ tóm tắt

```mermaid
flowchart LR
  B["Trình duyệt"] -->|"1. xin URL upload"| A["Spring Boot (IAM role)"]
  A -->|"2. presigned URL"| B
  B -->|"3. PUT file"| S["S3 bucket riêng tư"]
  B -->|"4. GET ảnh"| C["CloudFront edge"]
  C -->|"5. cache miss, đọc qua OAC"| S
```

::::sheet
### Bucket, object và key
S3 lưu **object** (dữ liệu + metadata) trong **bucket**. Mỗi object có một **key**; "thư mục" chỉ là prefix trong key.

| Khái niệm | Là gì | Ví dụ |
| --- | --- | --- |
| Bucket | Thùng chứa, thuộc một region | `orders-prod-files` |
| Key | Tên đầy đủ của object | `invoices/2026/42.pdf` |
| Object | File, ghi đè nguyên cái | PDF 200 KB |

### Riêng tư theo mặc định
Bucket mới chặn mọi truy cập public và tự mã hoá. Quyền đến từ **IAM policy** của người gọi và **bucket policy** của bucket.

- Block Public Access: luôn để bật
- App dùng IAM role, không dùng access key
- Người ngoài: presigned URL hoặc CloudFront
- Versioning: xoá nhầm vẫn khôi phục được

### Presigned URL
Server ký một URL có hạn bằng credential của mình. Ai cầm URL làm được **một thao tác** trên **một key** tới khi hết hạn.

```mermaid
sequenceDiagram
  participant B as Trình duyệt
  participant A as Spring Boot
  participant S as S3
  B->>A: Xin URL upload
  A-->>B: URL ký, hạn 5 phút
  B->>S: PUT file thẳng lên S3
```

### Ký URL trong Spring Boot
`S3Presigner` của AWS SDK for Java 2.x ký trong bộ nhớ, **không gọi mạng**. Server tự đặt key, không dùng tên file của client.

```java
var put = PutObjectRequest.builder()
    .bucket(bucket).key(key)
    .contentType(type).build();
var signed = presigner.presignPutObject(b -> b
    .signatureDuration(Duration.ofMinutes(5))
    .putObjectRequest(put));
return signed.url().toString();
```

### CloudFront trước S3
CloudFront giữ bản sao ở **edge** gần người dùng. Bucket vẫn riêng tư, chỉ distribution của bạn đọc được nhờ **OAC**.

| Thành phần | Vai trò |
| --- | --- |
| Origin | Nơi lấy file gốc (bucket) |
| Cache behavior | Luật theo đường dẫn, TTL |
| Invalidation | Bỏ bản cache trước hạn |

### Ghi nhớ
- S3 nhất quán mạnh, object ghi đè nguyên cái.
- Chia sẻ bằng presigned URL hoặc CloudFront, không mở public.
- File lớn: multipart, kèm rule dọn upload dở.
### Điểm phỏng vấn
- Upload file lớn thế nào? → Presigned URL, trình duyệt gửi thẳng S3.
- CloudFront đọc bucket riêng tư bằng gì? → OAC cộng bucket policy theo distribution.
- Cập nhật file đã cache? → Tên file có hash, hoặc invalidation.
### Lỗi thường gặp
- Mở public bucket cho tiện, lộ toàn bộ file.
- URL ký bằng role hết hạn sớm hơn hạn đã đặt.
- Quên CORS của bucket nên trình duyệt không PUT được.
::::

## 1. Bucket, object, key và tính nhất quán

**Ý chính:** S3 là kho object, không phải file system: bạn PUT và GET nguyên một object theo key, không sửa được một phần. S3 nhất quán mạnh cho đọc, ghi và list.

- **Bucket** thuộc một region, tên duy nhất trên toàn AWS. Console vẽ "thư mục" từ dấu `/` trong **key**.
- Một lần PUT thường tối đa 5 GB; lớn hơn phải dùng multipart (phần 5).
- **Nhất quán mạnh**: PUT hay DELETE thành công thì GET và LIST ngay sau đó thấy kết quả mới. S3 không khoá object: hai PUT đồng thời vào một key thì bản đến sau thắng.
- **Độ bền**: lớp Standard chép dữ liệu ra ít nhất 3 Availability Zone (trung tâm dữ liệu tách biệt trong một region). Nó không thay cho backup: bạn xoá nhầm thì S3 vẫn xoá, trừ khi bật **versioning** (giữ lại mọi bản cũ của một key).

## 2. Storage class và lifecycle

**Ý chính:** các lớp khác nhau ở giá lưu, giá đọc và thời gian lấy lại. Chọn theo tần suất đọc, rồi để lifecycle rule tự chuyển lớp theo tuổi object.

| Lớp | Hợp với | Đổi lại |
| --- | --- | --- |
| Standard | đọc thường xuyên | giá lưu cao nhất |
| Standard-IA | ít đọc nhưng cần ngay | phí mỗi lần đọc, tính tối thiểu 30 ngày |
| Intelligent-Tiering | không đoán được tần suất | phí theo dõi mỗi object |
| Glacier | lưu trữ nhiều năm | vài lớp phải "restore" trước, mất phút tới giờ |

Lifecycle rule viết theo prefix hoặc tag. Ví dụ: `logs/` sau 30 ngày sang Standard-IA, sau 365 ngày xoá.

## 3. Bảo mật: chặn public, policy và mã hoá

**Ý chính:** request được phép khi IAM policy của người gọi hoặc bucket policy cho phép, và không có Deny nào chặn. Bucket mới đã riêng tư và mã hoá sẵn; đừng phá mặc định đó.

- **IAM policy** gắn vào người gọi: "role này được `s3:PutObject` trên `arn:aws:s3:::orders-prod-files/uploads/*`". Xem bài [IAM](/posts/aws-iam-user-role-policy).
- **Bucket policy** gắn vào bucket: cấp quyền cho account khác, cho CloudFront, hoặc ép chỉ dùng HTTPS.
- **Block Public Access**: công tắc vô hiệu mọi policy làm bucket thành public. Bật sẵn với bucket mới.
- **Mã hoá khi lưu**: mặc định SSE-S3 (S3 giữ khoá). SSE-KMS dùng khoá trong KMS: ghi log được ai giải mã, đổi lại người đọc cần thêm `kms:Decrypt`. Nền tảng ở bài [mã hoá dữ liệu](/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan).

Trong Spring Boot, đừng đặt access key vào `application.yml`. Gắn IAM role cho ECS task hoặc EC2, SDK tự lấy credential tạm:

```java
@Bean S3Client s3() { return S3Client.create(); }      // region + credential từ môi trường
@Bean S3Presigner presigner() { return S3Presigner.create(); }
```

:::pitfall[Mở public bucket để frontend đọc được ảnh]{level=junior}
Tắt Block Public Access rồi thêm policy `"Principal": "*"` làm ảnh hiện lên ngay, nhưng mọi object trong bucket, kể cả hoá đơn và backup, ai có hoặc đoán được URL cũng tải được. Sửa: giữ bucket riêng tư. File công khai phát qua CloudFront + OAC; file riêng phát bằng presigned URL sau khi server kiểm quyền.
:::

## 4. Presigned URL: upload và download từ Spring Boot

**Ý chính:** server ký một URL chứa sẵn chữ ký và hạn dùng; client dùng nó gọi thẳng S3. Server chỉ kiểm quyền và ký, không tốn băng thông hay bộ nhớ cho file.

```java
@PostMapping("/files/upload-url")
UploadUrl uploadUrl(@RequestBody UploadRequest req, @AuthenticationPrincipal Jwt jwt) {
  String key = "uploads/%s/%s".formatted(jwt.getSubject(), UUID.randomUUID());
  PutObjectRequest put = PutObjectRequest.builder()
      .bucket(bucket).key(key).contentType(req.contentType()).build();
  PresignedPutObjectRequest signed = presigner.presignPutObject(b -> b
      .signatureDuration(Duration.ofMinutes(5)).putObjectRequest(put));
  return new UploadUrl(key, signed.url().toString());
}
```

- URL mang quyền của **người ký**: role của service phải có `s3:PutObject` trên key đó. Nó là bearer token: ai có URL đều dùng được, nhiều lần, tới khi hết hạn.
- **Server đặt key** để client không ghi đè file của người khác.
- Upload xong, server `HeadObject` kiểm kích thước và loại file rồi mới lưu key vào DB. Các kiểm tra khác giống bài [upload file với Spring MVC](/posts/upload-file-spring-mvc).
- Trình duyệt PUT sang domain của S3 là cross-origin: bucket cần cấu hình **CORS** cho origin của frontend.

:::tradeoff[Upload qua server hay presigned URL]{level=mid}
- **Qua server**: đơn giản, validate ngay trong request. Đổi lại file đi hai chặng, chiếm thread, bộ nhớ, băng thông; load balancer thường giới hạn kích thước body.
- **Presigned URL**: server nhẹ, upload được file nhiều GB. Đổi lại cần CORS và validate diễn ra **sau** khi file đã nằm trên S3.
- File vài MB, ít lượt: qua server. File lớn hoặc nhiều lượt: presigned URL.
:::

:::pitfall[Presigned URL hết hạn sớm vì ký bằng credential tạm]{level=senior}
URL ký bằng IAM user sống tối đa 7 ngày. Service chạy bằng IAM role thì dùng credential tạm, và URL chết cùng credential đó; tài liệu AWS ghi credential của ECS task thường xoay sau 1–6 giờ. Triệu chứng: link tải "hạn 3 ngày" trong email trả 403 sau vài giờ. Sửa: gửi link về API của bạn; API kiểm quyền rồi redirect sang một URL mới ký, hạn vài phút.
:::

## 5. Multipart upload cho file lớn

**Ý chính:** chia file thành nhiều part, upload song song, part nào lỗi chỉ gửi lại part đó. AWS khuyên cân nhắc từ khoảng 100 MB.

Ba bước: `CreateMultipartUpload` trả `uploadId` → `UploadPart` cho từng part (5 MiB đến 5 GiB, tối đa 10.000 part) → `CompleteMultipartUpload` kèm danh sách ETag của các part. Từ server, `S3TransferManager` của SDK làm cả ba bước; từ trình duyệt, server ký presigned URL cho từng part.

Part của một upload chưa complete vẫn **bị tính tiền** nhưng không hiện trong danh sách object. Luôn thêm lifecycle rule `AbortIncompleteMultipartUpload`.

## 6. CloudFront: CDN phía trước S3

**Ý chính:** CloudFront là CDN, mạng máy chủ cache đặt ở nhiều nơi (edge). Edge gần người dùng nhất trả file từ cache; chưa có thì lấy từ origin rồi giữ lại theo TTL.

- **Distribution**: một cấu hình CloudFront với domain `dxxxx.cloudfront.net`; gắn domain riêng bằng chứng chỉ TLS của ACM ([DNS và TLS](/posts/mang-may-tinh-cho-backend-tcp-dns-tls)).
- **Origin**: nguồn nội dung gốc, ví dụ bucket S3 hoặc load balancer của API.
- **Cache behavior**: luật theo mẫu đường dẫn (`/images/*` về S3, `/api/*` về ALB không cache), kèm TTL và những header, query string thuộc cache key.
- **OAC** (Origin Access Control): CloudFront ký request tới S3; bucket policy chỉ cho service CloudFront với đúng ARN distribution của bạn. Không ai đi vòng qua CDN được.
- **Nội dung riêng tư**: signed URL hoặc signed cookie của CloudFront, khác presigned URL của S3.

Edge giống một [reverse proxy có cache](/posts/reverse-proxy-nginx-routing) nhân bản ra khắp thế giới.

::::deep[Đào sâu: delete marker của versioning và cách làm mới cache]
:::til[Xoá object khi bật versioning chỉ thêm delete marker]{level=mid}
Bật versioning thì mỗi lần PUT cùng key tạo một version mới. DELETE không kèm version ID chỉ đặt một **delete marker**: GET trả 404 nhưng dữ liệu còn nguyên, xoá marker là khôi phục. Hệ quả: dung lượng tăng âm thầm, cần lifecycle rule xoá version cũ sau N ngày. Versioning đã bật thì chỉ tạm dừng được, không tắt hẳn.
:::

:::tradeoff[Invalidation hay tên file có version]{level=mid}
- **Invalidation** (`/images/*`): bảo CloudFront bỏ bản cache trước hạn. Không đổi URL, nhưng mất một lúc mới lan hết các edge, dùng nhiều thì tính tiền, và không xoá được cache của trình duyệt.
- **Tên file có hash** (`app.3f9a1c.js`): file mới là URL mới, TTL rất dài, rollback là trỏ lại tên cũ. Đổi lại build phải sinh tên và cập nhật chỗ tham chiếu.
- Tài nguyên tĩnh dùng tên có hash; invalidation dành cho `index.html` và sự cố.
:::
::::

## Bài tập

**Đề.** Thiết kế phần lưu file cho một app: ảnh đại diện (≤ 5 MB, ai cũng xem được) và video bài giảng (tới 2 GB, chỉ người đã mua xem được). Service là Spring Boot trên ECS. Nêu bucket, quyền, luồng upload, luồng xem và các rule cần có.

::::deep[Lời giải: bucket riêng tư, presigned URL, CloudFront và OAC]
Chưa chạy trên tài khoản AWS thật; đây là thiết kế và policy viết theo tài liệu.

1. **Một bucket riêng tư**, Block Public Access bật, hai prefix `avatars/` và `videos/`.
2. **Quyền**: task role của ECS có `s3:PutObject`, `s3:GetObject` trên `arn:aws:s3:::app-media/*`. Không có access key trong cấu hình.
3. **Upload ảnh**: API trả presigned PUT hạn 5 phút, key `avatars/<userId>/<uuid>.jpg`. Xong thì server `HeadObject` kiểm kích thước và `Content-Type`, rồi lưu key.
4. **Upload video**: multipart. Server gọi `CreateMultipartUpload`, ký URL cho từng part (ví dụ 20 part × 100 MB), client gửi song song và trả ETag, server gọi `CompleteMultipartUpload`.
5. **Xem**: một distribution, origin là bucket qua OAC. `/avatars/*` cache dài, key có uuid nên đổi ảnh là URL mới. `/videos/*` bắt buộc signed URL của CloudFront; API kiểm đã mua rồi mới ký URL hạn ngắn.
6. **Rule**: huỷ multipart dở sau 7 ngày; CORS cho phép `PUT` từ origin của frontend và expose header `ETag`.

Bucket policy cho OAC:

```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Principal": { "Service": "cloudfront.amazonaws.com" },
    "Action": "s3:GetObject",
    "Resource": "arn:aws:s3:::app-media/*",
    "Condition": { "StringEquals": {
      "AWS:SourceArn": "arn:aws:cloudfront::111122223333:distribution/E123EXAMPLE"
    } }
  }]
}
```
::::

## Ghi nhớ

- Giải thích được bucket, object, key và vì sao "thư mục" chỉ là prefix.
- Biết vì sao không mở public bucket và hai cách thay thế: presigned URL, CloudFront + OAC.
- Vẽ được luồng upload bằng presigned URL, nêu server kiểm gì trước và sau.
- Biết khi nào cần multipart và vì sao phải dọn upload dở.

## Câu hỏi phỏng vấn

:::interview[S3 là gì và khác ổ đĩa (EBS) thế nào?]{level=junior}
**S3 là kho object truy cập qua HTTP API: lưu và đọc nguyên một file theo key, dung lượng gần như không giới hạn; EBS là ổ đĩa gắn vào một máy EC2, có file system và ghi được từng block.**

S3 hợp với file người dùng upload, backup, log, tài nguyên tĩnh, và nhiều service cùng đọc được. Service chạy nhiều instance không nên lưu file upload trên đĩa cục bộ mà đưa lên S3 ([12-factor](/posts/twelve-factor-app)).
:::

:::interview[S3 có nhất quán không? Ghi xong đọc ngay có thấy không?]{level=junior}
**Có. S3 nhất quán mạnh: sau khi PUT hoặc DELETE thành công, mọi GET và LIST đều thấy kết quả mới.**

Trước cuối 2020, ghi đè và xoá chỉ nhất quán cuối cùng, nên tài liệu cũ còn nhắc. Điều S3 không có là khoá: hai PUT đồng thời vào một key thì bản sau thắng.
:::

:::interview[Presigned URL hoạt động thế nào và rủi ro là gì?]{level=mid}
**Server dùng credential của mình ký một URL gồm bucket, key, method và hạn dùng; S3 kiểm chữ ký và thực hiện request với quyền của người ký.**

Ký là phép tính cục bộ, không gọi S3. Rủi ro: URL là bearer token, lộ là người khác dùng được tới khi hết hạn; client có thể upload file sai loại hay quá lớn. Giảm rủi ro: hạn vài phút, server đặt key, kiểm lại bằng `HeadObject` sau khi upload.
:::

:::interview[Người dùng upload video 2 GB. Bạn thiết kế thế nào?]{level=mid}
**Không đưa file qua service: dùng multipart upload với presigned URL cho từng part, trình duyệt gửi thẳng lên S3.**

Server tạo upload, ký URL cho từng part, client gửi song song và gửi lại part lỗi, rồi server complete bằng danh sách ETag. Kèm theo: CORS, lifecycle rule huỷ upload dở, và xử lý nặng (chuyển mã) chạy bất đồng bộ qua hàng đợi như ở bài [ECS, Lambda, SQS](/posts/aws-trien-khai-spring-boot-ecs-lambda-sqs).
:::

:::interview[Làm sao phát file trong bucket riêng tư qua CloudFront?]{level=mid}
**Dùng Origin Access Control: CloudFront ký request tới S3, và bucket policy chỉ cho service CloudFront với điều kiện đúng ARN của distribution.**

Bucket giữ nguyên Block Public Access, nên không ai đọc thẳng S3 để né CDN. Nội dung chỉ dành cho một số người thì thêm signed URL hoặc signed cookie của CloudFront, do API cấp sau khi kiểm quyền.
:::

:::interview[Bạn vừa deploy frontend mới nhưng người dùng vẫn thấy bản cũ. Vì sao và sửa thế nào?]{level=mid}
**Vì edge của CloudFront và trình duyệt còn giữ bản cache chưa hết TTL. Sửa tận gốc bằng tên file có hash; `index.html` thì TTL ngắn hoặc invalidation.**

JS và CSS đặt tên theo hash nội dung, cache dài hạn. `index.html` trỏ tới các tên đó nên phải được lấy mới: `Cache-Control` ngắn, hoặc invalidation `/index.html` trong bước deploy.
:::

:::interview[Hoá đơn S3 tăng dần dù số file không tăng. Bạn kiểm tra gì?]{level=senior}
**Tìm những thứ chiếm chỗ mà không hiện trong danh sách object: version cũ, delete marker, và part của multipart upload chưa complete.**

- Versioning bật mà không có rule xoá version cũ: mỗi lần ghi đè giữ thêm một bản.
- Multipart dở: thêm `AbortIncompleteMultipartUpload`.
- Object ít đọc vẫn ở Standard: lifecycle sang IA hoặc Glacier, lưu ý phí đọc.
- Tiền truyền dữ liệu ra internet: phát qua CloudFront thay vì đọc thẳng S3.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| bucket | /ˈbʌk.ɪt/ | thùng chứa object | "Each environment has its own private bucket." |
| object key | /ˈɑːb.dʒekt kiː/ | tên đầy đủ của object | "Folders in S3 are just key prefixes." |
| presigned URL | /priːˈsaɪnd/ | URL đã ký, có hạn | "The browser uploads straight to S3 with a presigned URL." |
| multipart upload | /ˌmʌl.tiˈpɑːrt/ | upload chia nhiều phần | "With multipart upload, a failed part is retried alone." |
| lifecycle rule | /ˈlaɪf.saɪ.kəl ruːl/ | luật tự chuyển lớp, xoá | "A lifecycle rule aborts incomplete uploads after seven days." |
| edge location | /edʒ loʊˈkeɪ.ʃən/ | điểm cache gần người dùng | "CloudFront serves the file from the nearest edge location." |
| origin | /ˈɔːr.ə.dʒɪn/ | nguồn nội dung gốc | "The bucket is the origin, and only CloudFront can read it." |
| invalidation | /ɪnˌvæl.əˈdeɪ.ʃən/ | xoá cache trước hạn | "We avoid invalidations by hashing file names." |

---

Ghi chép tự tổng hợp từ tài liệu chính thức và kinh nghiệm thực tế.
