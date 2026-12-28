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

Đặt trần cho từng nguồn log: journald bằng `SystemMaxUse`, file bằng logrotate, container bằng `max-size` của log driver.

| Nguồn log | Đặt trần ở đâu |
| --- | --- |
| systemd service | `/etc/systemd/journald.conf`: `SystemMaxUse=500M` |
| File trong `/var/log/app` | `/etc/logrotate.d/app`: `rotate 7`, `compress` |
| Container Docker | `/etc/docker/daemon.json`: `max-size`, `max-file` |

**3 ý phải nói:**

1. Mỗi nguồn log một trần riêng.
2. File đã xoá mà còn mở vẫn chiếm đĩa.
3. Cảnh báo đĩa trước khi đầy.

## 1. Giới hạn log bằng `SystemMaxUse` và logrotate

`journalctl --disk-usage` cho biết journal đang chiếm bao nhiêu. Mặc định journald tự dừng ở 10% ổ đĩa, nhiều nhất 4 GB, nên trên VPS nhỏ nó vẫn chiếm một góc đáng kể. File log do app tự ghi thì không ai dừng hộ, phải nhờ logrotate.

```bash
journalctl --disk-usage                 # Archived and active journals take up 3.9G
sudo journalctl --vacuum-size=500M      # dọn ngay về 500 MB
# /etc/logrotate.d/app: daily, rotate 7, compress, missingok, copytruncate
sudo logrotate -d /etc/logrotate.d/app  # chạy thử, không đổi gì
```

Lệnh vacuum chỉ dọn một lần. Muốn giữ lâu dài thì đặt `SystemMaxUse=500M` rồi `systemctl restart systemd-journald`.

## 2. Docker mặc định không giới hạn log

Driver `json-file` ghi mãi vào `/var/lib/docker` cho tới khi hết chỗ. Trong `daemon.json`, đổi sang driver `local` (tự xoay vòng và nén), hoặc giữ `json-file` rồi thêm `"max-size": "10m"` và `"max-file": "3"`, tức mỗi container tối đa khoảng 30 MB.

Sửa xong phải restart Docker rồi tạo lại container bằng `docker compose up -d --force-recreate`.

## 3. Vì sao `rm` log xong đĩa vẫn đầy

`rm` chỉ gỡ tên file. App còn mở file thì dữ liệu vẫn nằm trên đĩa, và `sudo lsof +L1` liệt kê đúng những file như vậy. Restart app là lấy lại được chỗ. Lần sau hãy làm rỗng file thay vì xoá: `: > /var/log/app/app.log`.

## Câu hỏi nối tiếp

- **`copytruncate` có mất log không?** Có thể mất vài dòng ghi đúng lúc chép. App biết mở lại file khi nhận tín hiệu thì an toàn hơn.
- **Đặt trần rồi thì log cũ đi đâu?** Bị xoá khi xoay vòng. Cần tra lâu dài thì đẩy log về một nơi tập trung.
- **Bẫy:** Sửa `daemon.json` và restart Docker rồi thôi thì container cũ vẫn ghi không giới hạn, vì cấu hình log được chốt lúc tạo container.
