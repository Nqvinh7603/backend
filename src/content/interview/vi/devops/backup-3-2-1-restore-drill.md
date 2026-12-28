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

3-2-1 là giữ 3 bản dữ liệu, trên 2 loại lưu trữ, 1 bản ở region hoặc tài khoản khác. Backup chỉ đáng tin khi đã restore thử.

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

## 1. RPO và tần suất backup

Chạy `DELETE` quên `WHERE` lúc 23 giờ, backup gần nhất từ 1 giờ sáng, thì mất 22 giờ đơn hàng. Mức mất tối đa mà bạn chấp nhận gọi là RPO. Backup mỗi ngày một lần có thể mất tới 24 giờ; muốn ít hơn thì backup dày hơn hoặc lưu WAL liên tục.

## 2. Chọn bản backup theo sự cố

Xoá nhầm bảng thì snapshot đĩa là đủ. Mất cả region thì snapshot mất theo, phải dùng bản S3 ở region khác.

Kẻ chiếm được quyền admin sẽ xoá luôn backup. Để bản thứ ba ở tài khoản khác và bật S3 Object Lock chế độ compliance, còn hạn khoá thì không ai xoá được.

## 3. Các bước restore thử hằng tháng

1. Tạo một DB tạm, lấy backup mới nhất, bắt đầu bấm giờ.
2. Restore rồi kiểm: số dòng các bảng chính, app khởi động, vài truy vấn nghiệp vụ.
3. Dừng đồng hồ, so với RTO, tức thời gian ngừng tối đa đã hứa.
4. Ghi kết quả, xoá DB tạm.

Ngày thường thì theo dõi tuổi backup mới nhất, quá 26 giờ là báo: 24 giờ cộng 2 giờ chạy chậm.

## Câu hỏi nối tiếp

- **Snapshot EBS đủ chưa?** Chưa: cùng tài khoản, cùng region; chép thêm sang nơi khác.
- **Mã hoá backup?** Có; và giữ khoá ở chỗ khác, mất khoá là mất backup.
- **Có replica rồi còn cần backup?** Cần. `DELETE` nhầm sang tới replica trong vài giây; replica chỉ đỡ khi máy hỏng.
- **Bẫy:** Job báo "thành công" suốt nhiều tháng mà file rỗng hoặc thiếu bảng, tới ngày cần restore mới biết.
