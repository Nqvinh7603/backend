---
status: hidden
title: "Đĩa server đầy vì log: giới hạn journald, logrotate và log của Docker thế nào?"
level: mid
access: pro
order: 270
subtopic: linux-server
tags: [linux, logging, logrotate, journald, docker]
posts: [docker-compose-production-mot-vps]
related: [linux-server-troubleshooting-disk-cpu-port, spring-boot-systemd-service, logging-levels-stdout-structured]
quiz:
  question: "Đã `rm` file log 20 GB của app nhưng `df -h` vẫn báo đầy 100%. Vì sao?"
  options:
    - "Linux cần reboot thì mới cập nhật số liệu `df`"
    - "App vẫn giữ file mở, đĩa chỉ được trả khi process đóng file"
    - "File đã vào thùng rác của hệ thống, cần dọn thùng rác"
    - "`df` đọc từ cache, chờ vài phút là tự đúng"
  answer: 1
  why: "Xoá chỉ gỡ tên file; process còn giữ file mở thì dữ liệu vẫn chiếm đĩa. Xem bằng `lsof +L1`, rồi truncate hoặc restart process. Linux không có thùng rác ở tầng này."
  wrong:
    - "`df` hỏi filesystem mỗi lần chạy nên số luôn mới; reboot có tác dụng chỉ vì nó giết process đang giữ file."
    - "`rm` trên Linux không có thùng rác; nó gỡ tên file ngay."
    - "`df` không đọc cache; chờ bao lâu số cũng không đổi chừng nào process còn giữ file mở."
---

## Trả lời ngắn

Log không có giới hạn thì sớm muộn **đầy đĩa**. Mỗi nguồn log cần một **trần**: **journald** có `SystemMaxUse`, file log có **logrotate**, container có **log driver** với `max-size`.

| Nguồn log | Đặt trần ở đâu |
| --- | --- |
| systemd service | `/etc/systemd/journald.conf`: `SystemMaxUse=500M` |
| File trong `/var/log/app` | `/etc/logrotate.d/app`: `rotate 7`, `compress` |
| Container Docker | `/etc/docker/daemon.json`: `max-size`, `max-file` |

**3 ý phải nói:**

1. Mỗi nguồn log một trần riêng.
2. File đã xoá mà còn mở vẫn chiếm đĩa.
3. Cảnh báo đĩa trước khi đầy.

## 1. Journald và file log?

Giống thùng rác văn phòng: không ai đổ định kỳ thì tràn ra sàn.

```bash
journalctl --disk-usage                 # Archived and active journals take up 3.9G
sudo journalctl --vacuum-size=500M      # dọn ngay về 500 MB
# /etc/logrotate.d/app: daily, rotate 7, compress, missingok, copytruncate
sudo logrotate -d /etc/logrotate.d/app  # chạy thử, không đổi gì
```

Đặt `SystemMaxUse=500M` rồi `systemctl restart systemd-journald` để giữ trần lâu dài.

## 2. Log của Docker?

Driver mặc định `json-file` **không giới hạn**: container log nhiều sẽ lấp `/var/lib/docker`.

- `daemon.json`: `"log-driver": "local"` hoặc `json-file` với `"max-size": "10m", "max-file": "3"`.
- Sửa xong phải restart Docker, và chỉ container **tạo mới** mới nhận: `docker compose up -d --force-recreate`.
- Compose đặt riêng từng service bằng khối `logging:`.

## 3. Xoá rồi mà đĩa vẫn đầy?

`rm` chỉ gỡ tên file; app còn mở file thì đĩa chưa được trả.

- `sudo lsof +L1`: liệt kê file đã xoá mà còn mở.
- Làm rỗng thay vì xoá: `: > /var/log/app/app.log`.
- Hoặc restart process giữ file.

## Câu hỏi nối tiếp

- **`copytruncate` có mất log không?** Có thể mất vài dòng ghi đúng lúc chép; app tự mở lại file khi nhận tín hiệu thì an toàn hơn.
- **Chặn tái diễn?** Cảnh báo khi đĩa vượt 80%, log ra stdout, gom log về một nơi.
- **Đặt trần thì mất gì?** Log cũ bị xoá khi xoay vòng; cần tra lâu dài thì đẩy log về một nơi tập trung.
- **Bẫy:** sửa `daemon.json` rồi tưởng container đang chạy đã được giới hạn; phải tạo lại container.
