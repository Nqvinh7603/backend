---
title: "EBS là gì, khác instance store, EFS và S3 ra sao? Chọn gp3 hay gp2, snapshot hoạt động thế nào?"
level: junior
order: 1240
subtopic: aws
access: pro
tags: [aws, ebs, ec2, storage]
related: [aws-ebs-grow-volume-filesystem, aws-s3-storage-classes-basics, aws-ec2-resize-instance-safely, backup-3-2-1-restore-drill]
quiz:
  question: "Volume EBS thường nằm ở AZ a. Cần dùng dữ liệu đó cho một EC2 ở AZ b. Làm thế nào?"
  options:
    - "Gắn thẳng volume sang EC2 ở AZ b"
    - "Đổi AZ của volume bằng `modify-volume`"
    - "Tạo snapshot, rồi tạo volume mới từ snapshot ở AZ b"
    - "Không được, EBS không sao chép được"
  answer: 2
  why: "Volume thường chỉ gắn được vào EC2 cùng AZ, và `modify-volume` không đổi AZ. Snapshot thuộc về Region, nên tạo được volume mới từ nó ở AZ bất kỳ trong Region."
  wrong:
    - "Volume chỉ gắn được vào EC2 nằm cùng AZ với nó."
    - "`modify-volume` chỉ đổi kích thước, loại volume, IOPS và throughput; AZ thì không đổi được."
    - "Sao chép được qua snapshot, và snapshot còn copy được sang Region khác."
---

## Trả lời ngắn

EBS là ổ đĩa mạng gắn vào EC2, stop máy vẫn còn dữ liệu. Volume thường nằm trong một AZ.

| | Là gì | Stop máy thì |
|---|---|---|
| EBS | ổ đĩa cho một EC2 | còn |
| Instance store | đĩa gắn sẵn trên máy vật lý | mất |
| EFS | thư mục NFS nhiều máy dùng chung | còn |
| S3 | kho object, gọi qua API | còn |

**3 ý phải nói:**

1. EC2 và volume phải cùng AZ.
2. Mặc định chọn gp3.
3. Snapshot để sao lưu và chuyển AZ.

## 1. So sánh IOPS của gp2, gp3 và io2

IOPS là số lần đọc ghi mỗi giây. gp2 cho mức nền 3 IOPS mỗi GiB nên 100 GiB chỉ có 300, muốn nhanh hơn phải mua ổ to. gp3 có sẵn 3.000 IOPS và throughput 125 MiB/s ở mọi cỡ, thiếu thì mua thêm. Ổ mới cứ chọn gp3.

Database cần IOPS cao, độ trễ ổn định thì chọn io2.

## 2. Chuyển volume sang AZ khác bằng snapshot

Volume ở AZ a không gắn được vào máy ở AZ b. Snapshot thì thuộc về cả Region, nên chụp xong là tạo được volume mới ở AZ b. Nó còn copy được sang Region hoặc account khác.

Lần đầu chép hết block đang dùng, lần sau chỉ chép block đã đổi. Xoá snapshot cũ thì bản mới vẫn restore được. Đặt lịch bằng Data Lifecycle Manager hoặc AWS Backup.

## 3. Volume còn tính tiền sau khi terminate EC2

Theo cờ `DeleteOnTermination`, ổ root mặc định bị xoá cùng máy. Ổ gắn thêm sau khi tạo máy được giữ lại và vẫn tính tiền, nên nhớ dọn volume `available`.

## Câu hỏi nối tiếp

- **Một volume gắn nhiều EC2?** Chỉ io1, io2 có Multi-Attach, và cần filesystem dạng cluster. Dùng chung file thì chọn EFS.
- **EBS chịu được mất AZ không?** Volume thường thì không. gp3 và io2 có tuỳ chọn Multi-AZ, phải chọn lúc tạo.
- **Bẫy:** Instance store qua được reboot nên dễ tưởng an toàn, tới lúc stop máy thì mất sạch.
