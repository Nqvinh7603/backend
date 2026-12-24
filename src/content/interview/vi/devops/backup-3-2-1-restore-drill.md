---
status: hidden
title: "Quy tắc backup 3-2-1 là gì, và làm sao chắc backup thật sự khôi phục được?"
level: mid
access: pro
order: 1730
subtopic: db-ops
tags: [backup, restore, operations, disaster-recovery]
posts: [backup-restore-postgresql-khoi-phuc-duoc]
related: [database-users-least-privilege, cron-vs-systemd-timer, bash-script-safe-set-euo-pipefail]
quiz:
  question: "Job backup đêm nào cũng báo thành công, file đều đặn lên S3. Cách duy nhất để chắc khôi phục được là gì?"
  options:
    - "Kiểm tra dung lượng file backup không bằng 0"
    - "Bật versioning cho bucket S3 chứa backup"
    - "Định kỳ restore thật vào một máy riêng, kiểm dữ liệu và bấm giờ"
    - "Chạy backup hai lần mỗi đêm cho chắc"
  answer: 2
  why: "File có dung lượng vẫn có thể hỏng, thiếu bảng hoặc thiếu quyền giải mã. Chỉ restore thật mới chứng minh được, và đo luôn thời gian khôi phục. Versioning chống xoá, không chứng minh file dùng được."
  wrong:
    - "Dung lượng khác 0 chỉ cho biết đã ghi ra file; file vẫn có thể bị cắt giữa chừng hoặc thiếu bảng."
    - "Versioning giữ bản cũ khi file bị ghi đè hay xoá, không cho biết file có restore được không."
    - "Hai file từ cùng một quy trình lỗi thì hỏng cả hai; số lần chạy không chứng minh được gì."
---

## Trả lời ngắn

**3-2-1**: **3 bản** dữ liệu, **2 loại lưu trữ**, **1 bản ở nơi khác** (region hoặc tài khoản khác). Backup chỉ có giá trị khi **đã restore thử**.

```mermaid
flowchart TD
  P["Bản chính: DB production"] --> L["Bản 2: snapshot đĩa"]
  P --> O["Bản 3: S3 khác region / tài khoản"]
  O --> R["Restore thử hằng tháng"]
  R --> M["Đo thời gian, kiểm dữ liệu"]
```

**3 ý phải nói:**

1. Một bản nằm ngoài tầm với của sự cố.
2. Chưa restore thử là chưa có backup.
3. Cảnh báo khi backup mới nhất quá cũ.

## 1. Vì sao cần đủ 3-2-1?

Giống chìa khoá nhà: một chìa trong túi, một ở ngăn kéo, một gửi người thân ở nơi khác.

- **Xoá nhầm, ransomware**: bản cùng máy hỏng theo.
- **Mất cả region hay tài khoản bị chiếm**: cần bản ở nơi khác.
- Thêm bản **không sửa xoá được** (S3 Object Lock) để chống kẻ có quyền admin.

## 2. Restore thử làm thế nào?

1. Mỗi tháng tạo máy hoặc DB **tạm**, lấy backup mới nhất.
2. Restore, chạy kiểm tra: số dòng các bảng chính, app khởi động, vài truy vấn nghiệp vụ.
3. **Bấm giờ**: đó là RTO thật (thời gian khôi phục).
4. Ghi kết quả, xoá máy tạm.

## 3. Đo backup tốt bằng gì?

| Chỉ số | Nghĩa |
| --- | --- |
| RPO | mất tối đa bao nhiêu dữ liệu (backup cách nhau bao lâu) |
| RTO | mất bao lâu để chạy lại |
| Tuổi backup mới nhất | quá 26 giờ thì cảnh báo |

## Câu hỏi nối tiếp

- **Snapshot EBS đủ chưa?** Chưa: cùng tài khoản, cùng region; chép thêm sang nơi khác.
- **Mã hoá backup?** Có; và giữ khoá ở chỗ khác, mất khoá là mất backup.
- **Có replica rồi còn cần backup?** Cần: `DELETE` nhầm được chép sang replica trong vài giây. Replica chống hỏng máy, không chống lỗi người.
- **Bẫy:** job backup báo "thành công" nhiều tháng, ngày cần restore mới biết file rỗng hoặc thiếu bảng.
