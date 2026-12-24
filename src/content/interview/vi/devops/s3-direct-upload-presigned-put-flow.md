---
status: hidden
title: "Upload file lên S3 trực tiếp từ browser hoạt động thế nào? Vì sao không cho file đi qua Spring Boot?"
level: junior
access: pro
order: 1270
subtopic: aws
tags: [aws, s3, presigned-url, upload]
related: [aws-s3-presigned-url-bucket-security, aws-s3-storage-classes-basics]
posts: [upload-file-spring-boot-s3-presigned-url]
quiz:
  question: "Trong luồng upload bằng presigned PUT, bước nào backend KHÔNG làm?"
  options:
    - "Kiểm tra user đăng nhập và đặt key cho file"
    - "Ký presigned URL rồi trả về cho client"
    - "Nhận các byte của file rồi tự chuyển tiếp lên S3"
    - "Lưu metadata của file sau khi upload xong"
  answer: 2
  why: "Điểm chính của presigned URL là client PUT thẳng lên S3. Backend chỉ xác thực, đặt key, ký và lưu metadata; file không đi qua server."
  wrong:
    - "Backend có làm bước này: phải biết ai đang upload và tự đặt key, không để client chọn đường dẫn."
    - "Backend có làm bước này: chỉ nó giữ credentials AWS để ký URL."
    - "Backend có làm bước này: S3 chỉ giữ file, còn file thuộc về ai và dùng ở đâu thì nằm trong DB."
---

## Trả lời ngắn

Presigned URL là link tạm có chữ ký: ai cầm link thì upload đúng một file lên S3 trong thời gian ngắn.

```mermaid
sequenceDiagram
  participant C as Client
  participant A as Backend
  participant S as S3
  C->>A: xin URL upload
  A-->>C: presigned PUT URL + key
  C->>S: PUT file
  C->>A: báo xong
```

**3 ý phải nói:**

1. Backend xác thực, đặt key, ký; client PUT thẳng lên S3.
2. File không đi qua Spring Boot.
3. Upload xong thì xác nhận rồi mới lưu metadata.

## 1. Luồng đầy đủ

1. Client gọi `POST /files/upload-url` (tên file, loại, kích thước).
2. Backend kiểm tra user, tạo key `uploads/{userId}/{uuid}`, ký URL hạn vài phút.
3. Client `PUT` file tới URL đó, kèm đúng `Content-Type` đã ký.
4. Client gọi backend báo xong, hoặc S3 gửi event `ObjectCreated` vào SQS.
5. Backend `HeadObject` kiểm tra file có thật rồi lưu metadata (key, size, owner) vào database.

## 2. Vì sao không stream qua server

- Upload 200 MB giữ một thread và một connection hàng chục giây; vài chục user là hết thread pool.
- Mỗi file đi qua mạng của server hai lần (vào rồi ra S3).
- Scale API chỉ để chở file là tốn tiền; S3 tự gánh tải.

## Câu hỏi nối tiếp

- **Client cần AWS credentials không?** Không, chữ ký đã nằm trong URL.
- **Làm sao biết upload xong?** Client báo, hoặc S3 event; backend kiểm lại bằng `HeadObject`.
- **Bẫy:** lưu metadata ngay khi cấp URL. User không upload thì database có bản ghi ma.
