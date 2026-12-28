---
status: hidden
title: "Chạy việc định kỳ trên server (backup, dọn file): cron hay systemd timer?"
level: mid
access: pro
order: 240
subtopic: linux-server
tags: [linux, cron, systemd, scheduling]
posts: [cron-job]
related: [spring-boot-systemd-service, bash-script-safe-set-euo-pipefail, spring-scheduled-cron-fixedrate-fixeddelay]
quiz:
  question: "Job backup 2 giờ sáng chạy bằng cron. Đêm qua server tắt lúc 1 giờ, bật lại lúc 3 giờ. Cách nào bù được lần chạy bị lỡ?"
  options:
    - "systemd timer với `Persistent=true`, chạy bù ngay khi máy bật"
    - "Thêm `@reboot` vào crontab để chạy lại mọi job khi khởi động"
    - "cron tự chạy bù mọi job lỡ trong 24 giờ gần nhất"
    - "Đổi lịch cron thành mỗi phút để không bao giờ bị lỡ"
  answer: 0
  why: "cron bỏ qua lần đã lỡ. Timer có `Persistent=true` nhớ lần chạy cuối và chạy bù khi bật máy. `@reboot` chạy mọi lần khởi động, kể cả khi không lỡ gì."
  wrong:
    - "`@reboot` chỉ chạy đúng dòng lệnh gắn với nó, ở mọi lần khởi động kể cả khi không lỡ gì. Nó không chạy lại job khác."
    - "cron không nhớ lần đã lỡ. Máy tắt đúng giờ chạy thì lần đó mất luôn."
    - "Backup sẽ chạy 1.440 lần mỗi ngày và dễ chạy chồng lên nhau. Lúc máy tắt thì vẫn lỡ như cũ."
---

## Trả lời ngắn

Việc nhỏ dùng cron, một dòng là xong. Backup và việc không được lỡ thì dùng systemd timer.

| | cron | systemd timer |
|---|---|---|
| Cài | 1 dòng `crontab -e` | file `.service` + `.timer` |
| Log | tự chuyển hướng ra file | `journalctl -u backup` |
| Máy tắt lỡ giờ | bỏ qua | `Persistent=true` chạy bù |
| Chạy chồng | có, phải tự `flock` | không, đang chạy thì thôi |

**3 ý phải nói:**

1. cron đơn giản, hợp việc nhỏ.
2. Timer có log, chạy bù, không chồng.
3. Job hỏng phải có cảnh báo.

## 1. Cú pháp crontab và PATH của cron

Dòng dưới đây chạy backup lúc 2 giờ sáng mỗi ngày. Lượt trước chưa xong thì `flock -n` bỏ lượt mới.

```bash
# phút giờ ngày tháng thứ  lệnh    (giờ theo timezone của máy; ký tự % trong lệnh phải viết \%)
0 2 * * * flock -n /tmp/backup.lock /opt/scripts/backup.sh >> /var/log/backup.log 2>&1
```

Script chạy tay thì được mà vào cron lại báo `command not found`, đó là do PATH của cron rất ngắn. Ghi đường dẫn đầy đủ cho từng lệnh, hoặc tự đặt PATH ở đầu script.

## 2. Chạy bù bằng `Persistent=true`

cron không nhớ lượt đã lỡ khi server tắt, nên đêm đó không có backup. Timer có `Persistent=true` thì lưu lần chạy cuối, máy bật lên thấy thiếu là chạy bù một lần.

```ini
# /etc/systemd/system/backup.timer  (cạnh backup.service chạy script)
[Timer]
OnCalendar=*-*-* 02:00:00
Persistent=true

[Install]
WantedBy=timers.target
```

Bật bằng `systemctl enable --now backup.timer`, xem giờ chạy kế tiếp bằng `systemctl list-timers`.

## 3. Chọn cron, timer hay `@Scheduled`

Dọn file tạm, lỡ một hôm không sao, thì để cron. Backup thì chọn timer. Còn gửi mail nhắc khách là logic của app, dùng `@Scheduled` để nó được test và deploy cùng code, xem [lập lịch trong Spring](https://steelreed.com/interview/spring-boot/spring-scheduled-cron-fixedrate-fixeddelay/).

## Câu hỏi nối tiếp

- **App chạy 3 instance thì `@Scheduled` chạy mấy lần?** Ba lần; cần khoá (ShedLock) hoặc đưa ra cron một máy.
- **Biết job hỏng thế nào?** `OnFailure=` trong service gọi script cảnh báo, hoặc job chạy xong thì ping dịch vụ heartbeat.
- **Mười máy cùng chạy lúc 02:00 làm nghẽn DB?** Timer có `RandomizedDelaySec=` để rải giờ; với cron thì thêm `sleep` ngẫu nhiên đầu script.
- **Bẫy:** Quên `2>&1` thì lỗi không vào file log. Backup hỏng mấy tuần mà mở log ra vẫn thấy yên ổn.
