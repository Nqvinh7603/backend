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

Presigned URL là link tạm có chữ ký: ai cầm link thì PUT được file vào đúng một key trên S3, cho tới khi link hết hạn.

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

## 1. Vì sao không cho file đi qua Spring Boot

Mạng nhà 50 Mbps cần 32 giây để đẩy hết video 200 MB. Suốt thời gian đó Tomcat giữ một thread, mà mặc định nó có 200, nên 200 người cùng upload là các API khác phải xếp hàng. File còn đi qua mạng của server hai lần, một lần vào, một lần ra S3. Thêm máy API chỉ để chở file thì phí, S3 tự gánh được phần này.

## 2. Các bước upload thẳng lên S3 bằng presigned URL

1. Client gọi `POST /files/upload-url`, gửi tên file, loại, kích thước.
2. Backend kiểm tra user, tạo key `uploads/{userId}/{uuid}`, ký URL hạn vài phút.
3. Client `PUT` file tới URL đó, kèm đúng `Content-Type` đã ký.
4. Client báo xong, hoặc S3 gửi event `ObjectCreated` vào SQS.
5. Backend gọi `HeadObject` xem file có thật, đúng kích thước không, rồi lưu key, size, owner vào database.

Upload từ browser thì bucket phải mở CORS cho domain của web với method `PUT`. Thiếu nó, browser chặn request dù chữ ký đúng.

## Câu hỏi nối tiếp

- **Client cần AWS credentials không?** Không, chữ ký đã nằm trong URL.
- **Client báo xong rồi, sao còn gọi `HeadObject`?** Vì client có thể báo sai, hoặc tắt tab giữa chừng. S3 mới biết chắc file đã lên chưa.
- **Bẫy:** Lưu metadata ngay lúc cấp URL thì user bỏ ngang là database có một dòng trỏ tới file không tồn tại, mở ra gặp 404.
