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

## 1. Quy tắc cần nhớ

- Mỗi part từ 5 MiB (trừ part cuối), tối đa 10.000 part, mỗi part tối đa 5 GiB, nên object tối đa khoảng 48,8 TiB.
- Client đọc `ETag` ở response header nên CORS của bucket phải `ExposeHeaders: ETag`.
- Part upload song song được và gửi lại độc lập; đó là lý do chọn multipart cho file trên vài trăm MB.
- Backend nên `ListParts` hoặc `HeadObject` kiểm tra trước khi ghi metadata.

## 2. Dọn upload dở dang

Part đã upload mà chưa Complete vẫn chiếm dung lượng và bị tính tiền, nhưng không hiện trong danh sách object. Thêm lifecycle rule:

```json
{ "ID": "abort-mpu", "Status": "Enabled", "Filter": {},
  "AbortIncompleteMultipartUpload": { "DaysAfterInitiation": 7 } }
```

## Câu hỏi nối tiếp

- **Từ bao nhiêu MB nên dùng multipart?** AWS gợi ý từ khoảng 100 MB; dưới đó một PUT là đủ.
- **Thấy part mồ côi ở đâu?** `ListMultipartUploads`, hoặc S3 Storage Lens.
- **Bẫy:** quên lifecycle rule, hoặc quên expose `ETag` trong CORS nên client không lấy được ETag để Complete.
