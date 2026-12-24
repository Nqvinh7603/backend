---
title: "Đĩa EC2 sắp đầy: tăng dung lượng EBS mà không dừng máy thế nào? Vì sao tăng rồi `df -h` vẫn báo cỡ cũ?"
level: junior
order: 1250
subtopic: aws
access: pro
tags: [aws, ebs, linux, disk]
related: [aws-ebs-volume-types-snapshots, linux-server-troubleshooting-disk-cpu-port, log-disk-full-journald-logrotate-docker]
quiz:
  question: "Đã tăng EBS từ 20 lên 50 GiB. `lsblk` hiện đĩa 50G nhưng partition và `df -h` vẫn 20G. Làm gì tiếp?"
  options:
    - "Chạy `growpart` cho partition, rồi `resize2fs` hoặc `xfs_growfs` cho filesystem"
    - "Reboot nhiều lần tới khi `df -h` đổi"
    - "Format lại partition bằng `mkfs`"
    - "Xoá volume và tạo lại từ snapshot"
  answer: 0
  why: "Có ba lớp: volume, partition, filesystem. AWS chỉ tăng lớp đầu. `growpart` nới partition, `resize2fs` (ext4) hoặc `xfs_growfs` (XFS) nới filesystem, đều chạy khi máy đang bật. `mkfs` xoá sạch dữ liệu."
  wrong:
    - "Reboot làm dừng dịch vụ mà không cần: `growpart` và lệnh nới filesystem chạy được ngay khi máy đang bật."
    - "`mkfs` tạo filesystem mới và xoá sạch dữ liệu đang có trên partition."
    - "Volume đã là 50 GiB rồi. Tạo lại từ snapshot chỉ thêm downtime, partition và filesystem bên trong vẫn 20G."
---

## Trả lời ngắn

Tăng volume mới chỉ là bước đầu. Phải nới tiếp **partition** rồi **filesystem**; cả ba bước đều làm khi máy đang chạy.

```mermaid
flowchart LR
  S["Snapshot"] --> V["Tăng volume"]
  V --> P["growpart: partition"]
  P --> F["resize2fs / xfs_growfs"]
  F --> C["df -hT kiểm lại"]
```

**3 ý phải nói:**

1. Snapshot trước.
2. Ba lớp: volume, partition, filesystem.
3. Chỉ tăng được, không giảm được.

## 1. Lệnh cụ thể

Như nới hàng rào khu đất: đất đã rộng ra nhưng rào và nhà vẫn cỡ cũ cho tới khi bạn dời.

```bash
aws ec2 create-snapshot --volume-id vol-0abc --description "truoc khi tang dia"
aws ec2 modify-volume --volume-id vol-0abc --size 50
aws ec2 describe-volumes-modifications --volume-ids vol-0abc   # chờ optimizing hoặc completed

lsblk                             # tên đĩa, số partition
df -hT                            # loại filesystem: ext4 hay xfs
sudo growpart /dev/nvme0n1 1      # có dấu cách giữa đĩa và số partition
sudo resize2fs /dev/nvme0n1p1     # ext4: trỏ vào partition
sudo xfs_growfs -d /              # xfs: trỏ vào mount point
```

Hai lệnh cuối chỉ chạy một, theo loại filesystem.

## 2. Khi nào khác đi?

- Volume không có partition (đĩa dữ liệu format thẳng): bỏ qua `growpart`.
- Dùng LVM: nới thêm physical volume và logical volume trước filesystem.
- Đĩa đầy 100%: `growpart` cần chỗ tạm trong `/tmp`, dọn bớt file trước.

## Câu hỏi nối tiếp

- **Tăng xong tăng tiếp ngay được không?** Phải chờ lần trước `completed`; tối đa 4 lần trong 24 giờ.
- **Muốn giảm cỡ?** Tạo volume nhỏ hơn, chép dữ liệu sang, rồi đổi ổ.
- **Bẫy:** tăng đĩa mà không tìm thứ làm đầy. Log không xoay vòng thì vài tuần sau lại đầy.
