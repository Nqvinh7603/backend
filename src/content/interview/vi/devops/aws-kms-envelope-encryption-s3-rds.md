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

**KMS** giữ **key gốc**, không bao giờ rời KMS. **Envelope encryption** (mã hoá phong bì): KMS sinh **data key**, app mã hoá dữ liệu bằng nó, rồi lưu data key đã **bọc** cạnh dữ liệu.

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

## 1. Vì sao cần phong bì?

Như chìa két để ở ngân hàng: bạn khoá hộp bằng chìa nhỏ, rồi gửi chìa nhỏ vào két. KMS `Encrypt` chỉ nhận tối đa 4 KB và mỗi lần gọi tốn thời gian, tiền. Data key mã hoá GB dữ liệu tại chỗ.

## 2. S3 và RDS dùng ra sao?

- **S3**: mặc định đã mã hoá SSE-S3. **SSE-KMS** thêm kiểm soát bằng key policy và log CloudTrail. Bật **S3 Bucket Key** để giảm mạnh số lần gọi KMS.
- **RDS**: chỉ bật lúc tạo. DB cũ: snapshot → copy có KMS → restore.
- Chia sẻ snapshot sang account khác cần **customer managed key**, không dùng được AWS managed key.

## 3. Sự cố hay gặp

- **AccessDenied** dù IAM đủ: **key policy** không cho principal đó.
- **ThrottlingException**: đọc S3 SSE-KMS nhiều mà chưa bật Bucket Key.
- **Xoá key**: chờ 7–30 ngày rồi mất vĩnh viễn; tắt key là dữ liệu không đọc được ngay.

## Câu hỏi nối tiếp

- **Xoay key có phải mã hoá lại?** Không; KMS giữ bản key cũ để giải mã dữ liệu cũ.
- **Khi nào tự mã hoá cột trong app?** Cần giấu dữ liệu cả với người có quyền đọc DB.
- **Bẫy:** cho phép `kms:ScheduleKeyDeletion` rộng rãi, một lệnh nhầm khoá chết mọi backup.
