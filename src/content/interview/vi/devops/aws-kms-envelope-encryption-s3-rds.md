---
status: hidden
title: "KMS và envelope encryption hoạt động thế nào? SSE-KMS cho S3, mã hoá RDS và những sự cố hay gặp với key?"
level: senior
access: pro
order: 1480
subtopic: aws-deep
tags: [aws, kms, encryption, s3, rds, security]
posts: []
related: [aes-gcm-encrypt-pii-column, aws-secrets-manager-parameter-store, aws-iam-policy-evaluation-access-denied-debug]
quiz:
  question: "RDS PostgreSQL đang chạy, tạo lúc chưa bật mã hoá. Cần mã hoá dữ liệu lúc nghỉ. Cách đúng?"
  options:
    - "Snapshot, copy snapshot có bật KMS, restore thành DB mới rồi chuyển app sang"
    - "Bật ô Encryption trong Modify, áp dụng ngay"
    - "Bật SSE-KMS cho bucket chứa backup là đủ"
    - "Gọi `kms:Encrypt` cho từng bảng"
  answer: 0
  why: "Mã hoá RDS chỉ chọn được lúc tạo. DB có sẵn phải đi đường snapshot → copy có mã hoá → restore, rồi chuyển endpoint. KMS Encrypt chỉ nhận tối đa 4 KB, không dùng cho cả bảng."
  wrong:
    - "RDS không cho bật mã hoá trên instance đã tạo. Chỉ chọn được lúc tạo mới hoặc lúc restore từ snapshot."
    - "Cách này chỉ mã hoá file trong bucket đó. Storage của RDS và snapshot của nó vẫn chưa mã hoá."
    - "`kms:Encrypt` chỉ nhận tối đa 4 KB mỗi lần gọi. Mã hoá RDS nằm ở tầng storage, không làm theo từng bảng."
---

## Trả lời ngắn

KMS giữ key gốc bên trong. Với envelope encryption, KMS sinh data key để mã hoá dữ liệu, rồi data key được key gốc mã hoá lại (bọc) và lưu cạnh dữ liệu.

```mermaid
flowchart TD
  K["KMS key gốc"] -->|"GenerateDataKey"| D["Data key: bản rõ + bản bọc"]
  D -->|"bản rõ, dùng xong xoá"| E["Mã hoá dữ liệu"]
  D -->|"bản bọc"| S["Lưu cạnh dữ liệu"]
```

**3 ý phải nói:**

1. Key gốc không rời KMS.
2. Data key mã hoá dữ liệu lớn.
3. Mất key là mất dữ liệu.

## 1. File 2 GB không gửi vào KMS được

`kms:Encrypt` nhận tối đa 4 KB mỗi lần gọi. Vì vậy app gọi `GenerateDataKey`, nhận data key ở hai dạng. Bản rõ mã hoá file xong thì xoá, bản bọc lưu cùng file. Lúc đọc, app nhờ KMS mở bản bọc rồi tự giải mã file.

## 2. S3 đã mã hoá sẵn, SSE-KMS thêm gì

Object mới trên S3 mặc định dùng SSE-S3. SSE-KMS thêm key policy để kiểm soát ai giải mã được, và log trong CloudTrail. Nhớ bật S3 Bucket Key, nếu không lần đọc nào cũng gọi KMS, đọc nhiều sẽ gặp `ThrottlingException`.

## 3. RDS chạy rồi mới nhớ ra chưa mã hoá

Trong Modify không có ô nào để bật. Phải tạo snapshot, copy có chọn KMS key, restore thành DB mới rồi chuyển app sang. Dừng ghi trước khi chụp để khỏi mất dữ liệu.

Muốn chia sẻ snapshot sang account khác thì phải dùng customer managed key.

## 4. IAM đủ quyền mà KMS vẫn từ chối

Key có policy riêng. Policy đó không cho principal, cũng không giao quyền cho IAM, thì vẫn AccessDenied.

Tắt key thì dữ liệu không đọc được tới khi bật lại. Xoá key thì có 7 đến 30 ngày để huỷ lệnh, sau đó mất vĩnh viễn.

## Câu hỏi nối tiếp

- **Xoay key có phải mã hoá lại?** Không; KMS giữ bản key cũ để giải mã dữ liệu cũ.
- **Khi nào tự mã hoá cột trong app?** Khi cần giấu cả với người đọc được DB.
- **Bẫy:** Cấp `kms:ScheduleKeyDeletion` cho nhiều người. Một lệnh nhầm không ai để ý là mất mọi backup dùng key đó.
