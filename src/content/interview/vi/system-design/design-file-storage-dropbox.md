---
status: hidden
title: "Thiết kế dịch vụ lưu file như Dropbox: chia khối, chống trùng và đồng bộ nhiều thiết bị?"
level: senior
access: pro
order: 640
subtopic: deep-designs
tags: [file-storage, chunking, dedup, sync, presigned-url]
related: [s3-direct-upload-presigned-put-flow, s3-multipart-upload-presigned-parts, design-chat-system-discord]
quiz:
  question: "Người dùng sửa 1 dòng trong file 200 MB. Thiết kế nào chỉ phải tải lên vài MB?"
  options:
    - "Nén file bằng gzip trước khi tải cả file lên"
    - "Chia file thành khối 4 MB theo hash, chỉ tải khối có hash mới"
    - "Tải cả file nhưng qua CDN cho nhanh"
    - "Lưu file vào DB dạng BLOB để ghi đè từng byte"
  answer: 1
  why: "Chia khối và đặt tên khối theo hash nội dung: khối không đổi đã có trên server nên bỏ qua, chỉ khối bị sửa được tải. Nén hay CDN vẫn phải gửi cả 200 MB."
  wrong:
    - "Nén chỉ làm file nhỏ đi phần nào, vẫn phải gửi lại toàn bộ file dù chỉ sửa một dòng."
    - "CDN tăng tốc tải về từ edge. Tải lên thì vẫn phải gửi đủ 200 MB."
    - "Ghi BLOB vẫn cần client gửi cả file, và file lớn trong DB làm DB phình to, backup chậm."
---

## Trả lời ngắn

Client chia file thành khối 4 MB, đặt tên khối bằng hash nội dung. Khối nằm ở S3, còn DB giữ metadata: file gồm khối nào, bản mấy.

```mermaid
flowchart TD
  C["Client chia khối, tính hash"] -->|"danh sách hash"| M["Metadata service"]
  M -->|"khối thiếu, presigned URL"| C
  C -->|"PUT khối thiếu"| S["S3: lưu khối"]
  M --> N["Báo thiết bị khác"]
```

**3 ý phải nói:**

1. Chỉ tải khối đổi, không lưu trùng.
2. Byte đi thẳng tới S3.
3. Xung đột thì giữ cả hai bản.

## 1. Chia khối 4 MB để chỉ tải phần đã sửa

File 200 MB có 50 khối. Thay một dòng mà độ dài không đổi thì chỉ một khối đổi hash, client chỉ gửi 4 MB.

Khối trùng hash, kể cả của người khác, chỉ lưu một lần. Việc này gọi là dedup (chống trùng).

## 2. Tải khối thiếu lên S3 bằng presigned URL

1. Client gửi danh sách hash, server trả về những hash chưa có.
2. Client tải khối đó lên S3 qua presigned URL (link ký sẵn, hết hạn sau vài phút).
3. Client báo xong, server tạo `file_version` mới trỏ vào danh sách khối.

File 10 GB có 2.560 khối. Mất mạng ở bước 2 thì client gửi lại danh sách hash và tải tiếp khối còn thiếu.

## 3. Đồng bộ thiết bị và xử lý hai máy cùng sửa một bản

Có bản mới thì server báo các thiết bị khác qua WebSocket hoặc long polling. Máy đang mất mạng thì gửi thay đổi sau.

Giả sử laptop và điện thoại cùng sửa từ bản 5. Server ghi với điều kiện `version = 5`, nên máy gửi trước tạo bản 6, máy sau bị từ chối. File của máy đó được lưu thành "bản xung đột" để người dùng tự gộp.

## Câu hỏi nối tiếp

- **Xoá khối khi nào?** Vài ngày sau khi không còn bản nào trỏ tới.
- **Chèn 1 byte ở đầu file thì sao?** Khối cỡ cố định bị lệch và đổi hash hết. Cắt theo nội dung (rolling hash) thì chỉ vài khối đầu đổi.
- **Bẫy:** Cho file chạy qua app server thì mỗi lượt tải chiếm băng thông và kết nối của server.
