---
status: hidden
title: "Upload file lớn lên S3 bằng multipart upload và presigned URL cho từng part thế nào? Part dở dang tốn tiền ra sao?"
level: senior
access: pro
order: 1370
subtopic: aws
tags: [aws, s3, multipart-upload, presigned-url]
related: [s3-direct-upload-presigned-put-flow, aws-s3-storage-classes-basics]
posts: [upload-file-spring-boot-s3-presigned-url]
quiz:
  question: "Upload 8 GB bị đứt ở part thứ 300. Cách xử lý hợp lý nhất?"
  options:
    - "Upload lại part lỗi bằng URL part tương ứng, rồi mới CompleteMultipartUpload"
    - "Upload lại cả file từ đầu bằng một PUT"
    - "Gọi CompleteMultipartUpload ngay với các part đã có"
    - "Tăng hạn presigned URL lên 7 ngày"
  answer: 0
  why: "Mỗi part upload độc lập nên chỉ gửi lại part lỗi. Complete chỉ gọi khi đủ part, và hạn URL dài không giúp gì cho part đã đứt."
  wrong:
    - "Một PUT chỉ nhận tối đa 5 GB, và các part đã lên xong không cần gửi lại."
    - "Complete lúc này sẽ ghép ra một object thiếu phần còn lại của file, tức là file hỏng."
    - "Hạn URL dài không gửi lại được part đã đứt. Nó chỉ để link ghi sống lâu hơn mức cần."
---

## Trả lời ngắn

File lớn cắt thành nhiều part, mỗi part PUT bằng một presigned URL riêng, rồi backend ghép bằng `CompleteMultipartUpload`.

```mermaid
sequenceDiagram
  participant C as Client
  participant A as Backend
  participant S as S3
  C->>A: bắt đầu upload
  A->>S: CreateMultipartUpload
  S-->>A: uploadId
  A-->>C: URL cho part 1..N
  C->>S: PUT từng part (nhận ETag)
  C->>A: danh sách partNumber + ETag
  A->>S: CompleteMultipartUpload
```

**3 ý phải nói:**

1. Backend tạo `uploadId`, ký URL cho từng part.
2. Client giữ `ETag` từng part để Complete.
3. Lifecycle rule huỷ upload dở, không thì part mồ côi vẫn tính tiền.

## 1. Gửi lại part lỗi rồi gọi `CompleteMultipartUpload`

File 8 GiB cắt mỗi part 16 MiB thì được 512 part. Rớt mạng ở part 300, client chỉ gửi lại 16 MiB đó. URL của part hết hạn thì xin backend ký cái mới với cùng `uploadId` và số part. Một PUT đơn không cứu được ca này, vì nó chỉ nhận tới 5 GB và đứt là gửi lại từ đầu.

Khi đủ 512 part, client gửi danh sách `partNumber` kèm `ETag` để backend gọi Complete. Gọi sớm lúc còn thiếu thì S3 vẫn ghép, ra một file hỏng. Nên đối chiếu bằng `ListParts` trước, Complete xong thì `HeadObject` rồi mới lưu metadata.

## 2. Giới hạn kích thước và số lượng part

- Mỗi part từ 5 MiB tới 5 GiB, riêng part cuối được nhỏ hơn.
- Tối đa 10.000 part, nên object lớn nhất khoảng 48,8 TiB.
- `ETag` nằm ở response header, browser chỉ đọc được khi CORS của bucket có `ExposeHeaders: ETag`.

## 3. Tự huỷ upload dở bằng lifecycle rule

User đóng tab giữa chừng thì 299 part đã gửi vẫn nằm trên S3. Chừng đó là khoảng 4,7 GiB, S3 tính tiền mỗi tháng mà danh sách object không hiện ra. Thêm lifecycle rule để S3 tự huỷ upload dở sau 7 ngày:

```json
{ "ID": "abort-mpu", "Status": "Enabled", "Filter": {},
  "AbortIncompleteMultipartUpload": { "DaysAfterInitiation": 7 } }
```

## Câu hỏi nối tiếp

- **Từ bao nhiêu MB nên dùng multipart?** AWS gợi ý từ khoảng 100 MB; dưới đó một PUT là đủ.
- **Thấy part mồ côi ở đâu?** `ListMultipartUploads`, hoặc S3 Storage Lens.
- **Bẫy:** Quên expose `ETag` trong CORS thì mọi part đều lên thành công mà client không có gì để gửi cho bước Complete.
