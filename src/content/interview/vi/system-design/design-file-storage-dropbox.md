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

Chia file thành **khối 4 MB** đặt tên bằng **hash nội dung**. Khối nằm ở S3, **metadata** (file gồm khối nào, bản mấy) ở DB.

```mermaid
flowchart TD
  C["Client chia khối, tính hash"] -->|"danh sách hash"| M["Metadata service"]
  M -->|"khối thiếu, presigned URL"| C
  C -->|"PUT khối thiếu"| S["S3: lưu khối"]
  M --> N["Báo thiết bị khác"]
```

**3 ý phải nói:**

1. Khối theo hash: chỉ tải phần đổi, chống trùng.
2. Byte đi thẳng S3, server chỉ giữ metadata.
3. Xung đột thì giữ cả hai bản.

## 1. Vì sao chia khối?

Giống chuyển nhà bằng thùng đánh số: đổi một món chỉ mang lại một thùng. Khối trùng hash (cùng nội dung, kể cả của người khác) chỉ lưu một lần: **dedup** (chống trùng).

## 2. Luồng tải lên?

1. Client gửi danh sách hash khối; server trả hash nào chưa có.
2. Client tải khối thiếu lên S3 bằng **presigned URL** (link ký sẵn, hết hạn sau vài phút).
3. Client chốt: `file_version` mới trỏ vào danh sách khối.

## 3. Đồng bộ và xung đột?

| Tình huống | Cách làm |
| --- | --- |
| Thiết bị khác cần biết | long polling hoặc WebSocket báo "có bản mới" |
| Hai máy sửa cùng bản | ghi có điều kiện `version = ?`; thua thì lưu "bản xung đột" |
| Mất mạng | hàng đợi thay đổi ở client, gửi lại sau |

## Câu hỏi nối tiếp

- **Xoá khối khi nào?** Đếm tham chiếu; khối không còn bản nào trỏ tới thì dọn sau vài ngày.
- **Chèn 1 byte ở đầu file?** Khối cỡ cố định thì mọi khối phía sau lệch, hash đổi hết; cắt khối theo nội dung (rolling hash).
- **File 10 GB?** Multipart upload, tiếp tục từ khối dở.
- **Bẫy:** "Cho file chạy qua app server." Tốn băng thông và thread; để client nói thẳng với S3.
