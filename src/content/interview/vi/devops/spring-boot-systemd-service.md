---
title: "Chạy Spring Boot thành service systemd trên Linux thế nào để tự khởi động lại và xem được log?"
level: junior
access: free
order: 220
subtopic: linux-server
tags: [linux, systemd, spring-boot, deployment]
posts: [deploy-spring-boot-vps-systemd-nginx]
related: [linux-users-groups-permissions-chmod, linux-server-troubleshooting-disk-cpu-port, cron-vs-systemd-timer]
quiz:
  question: "App chạy bằng `nohup java -jar app.jar &`. Server khởi động lại lúc 3 giờ sáng. Chuyện gì xảy ra, và sửa sao?"
  options:
    - "App tự chạy lại vì `nohup` giữ tiến trình qua lần khởi động lại"
    - "App không chạy lại; viết unit systemd và `systemctl enable` nó"
    - "App chạy lại nhưng mất log; thêm `>> app.log` là đủ"
    - "Linux tự chạy lại mọi tiến trình Java đang chạy trước khi tắt"
  answer: 1
  why: "`nohup` chỉ giữ tiến trình khi bạn thoát SSH, không sống qua lần khởi động lại. Unit systemd có `WantedBy=multi-user.target` và được `enable` thì chạy khi boot, `Restart=` lo khi app chết."
  wrong:
    - "`nohup` chỉ giữ process sống khi bạn thoát SSH; reboot thì mọi process đều chết."
    - "App không tự chạy lại nên chẳng có log nào để mất; `>> app.log` chỉ đổi nơi ghi output."
    - "Linux không nhớ process nào đang chạy trước khi tắt; chỉ service đã `enable` trong systemd mới lên lúc boot."
---

## Trả lời ngắn

Viết **unit file** (file mô tả service) cho systemd (trình quản lý tiến trình của Linux): user nào, lệnh gì, chết thì **`Restart=on-failure`**. `enable` để chạy khi boot, log xem bằng **`journalctl -u`**.

```mermaid
flowchart TD
  B["Server boot"] --> S["systemd đọc unit đã enable"]
  S --> A["java -jar app.jar, user app"]
  A -->|"chết, exit khác 0"| R["Chờ 5 giây, chạy lại"]
  A -->|"stdout, stderr"| J["journald: journalctl -u"]
```

**3 ý phải nói:**

1. Unit file thay cho `nohup ... &`.
2. `Restart=on-failure`, `enable` để chạy khi boot.
3. Log vào journal, xem bằng `journalctl -u`.

## 1. Unit file gồm gì?

Giống bảng giao việc cho bảo vệ: ai làm, làm gì, ngã thì đỡ dậy, ca sáng tự vào làm.

```ini
# /etc/systemd/system/order-api.service
[Unit]
Description=Order API
After=network-online.target
Wants=network-online.target

[Service]
User=app
WorkingDirectory=/opt/order-api
EnvironmentFile=/etc/order-api/app.env
ExecStart=/usr/bin/java -Xmx512m -jar /opt/order-api/app.jar
Restart=on-failure
RestartSec=5
SuccessExitStatus=143

[Install]
WantedBy=multi-user.target
```

`SuccessExitStatus=143`: JVM thoát mã 143 khi nhận SIGTERM (lệnh dừng êm), báo cho systemd đó là dừng bình thường.

## 2. Lệnh hằng ngày?

| Lệnh | Làm gì |
|---|---|
| `systemctl daemon-reload` | đọc lại unit sau khi sửa |
| `systemctl enable --now order-api` | bật khi boot và chạy luôn |
| `systemctl restart order-api` | chạy lại sau khi thay jar |
| `systemctl status order-api` | đang chạy không, vài dòng log cuối |
| `journalctl -u order-api -f --since "10 min ago"` | theo dõi log |

Cả quy trình deploy (jar, Nginx, HTTPS) ở bài [Deploy Spring Boot lên VPS Linux](https://steelreed.com/posts/deploy-spring-boot-vps-systemd-nginx).

## Câu hỏi nối tiếp

- **`Restart=always` hay `on-failure`?** `on-failure` chỉ chạy lại khi app chết bất thường (exit khác 0, bị SIGKILL, timeout); `always` chạy lại cả khi app tự thoát mã 0. `systemctl stop` thì cả hai đều đứng yên.
- **App chết ngay lúc start vì sai config?** systemd cứ 5 giây thử lại, mãi mãi: giới hạn mặc định (5 lần trong 10 giây) không bao giờ chạm. Xem `journalctl -u`, và cảnh báo theo số lần restart.
- **Mật khẩu DB để đâu?** `EnvironmentFile` quyền 600, không viết thẳng vào `ExecStart`.
- **Bẫy:** sửa unit rồi `restart` mà quên `daemon-reload`, systemd vẫn chạy bản cũ.
