---
title: "DevOps phải vận hành Windows Server: service, IIS, PowerShell remoting, Event Viewer, và khác gì so với Linux?"
level: mid
order: 280
subtopic: linux-server
access: pro
tags: [windows-server, powershell, iis, operations]
posts: [ansible-rundeck-tu-dong-hoa-van-hanh-day-2]
related: [spring-boot-systemd-service, linux-server-troubleshooting-disk-cpu-port, ansible-inventory-roles-handlers-vault]
quiz:
  question: "Một app .NET trên IIS trả 503 sau khi deploy. Chỗ nào nên xem đầu tiên?"
  options:
    - "Application Pool của site có bị Stopped không, rồi đọc lỗi trong Event Viewer > Application"
    - "`/var/log/syslog` trên server"
    - "File `crontab` của Administrator"
    - "Cấu hình `systemd` của IIS"
  answer: 0
  why: "IIS trả 503 khi Application Pool dừng. App crash liên tục thì rapid-fail protection tự dừng pool; lý do nằm trong Event Viewer và log của app."
  wrong:
    - "`/var/log/syslog` là log của Linux. Windows ghi sự kiện vào Event Viewer."
    - "`crontab` là của Linux, Windows dùng Task Scheduler. Lịch chạy cũng không liên quan tới lỗi 503."
    - "IIS là một Windows service (`W3SVC`), không chạy dưới `systemd`."
---

## Trả lời ngắn

Ý vận hành giống Linux, chỉ khác công cụ. Quản nhiều máy vẫn phải tự động hoá, bằng **PowerShell** hoặc **Ansible qua WinRM**.

| Việc | Linux | Windows Server |
|---|---|---|
| Chạy app nền | systemd unit | Windows Service |
| Web server | Nginx | IIS, Application Pool |
| Vào máy từ xa | SSH | PowerShell remoting (WinRM), OpenSSH |
| Xem log | `journalctl` | Event Viewer, `Get-WinEvent` |
| Cập nhật | `apt upgrade` | Windows Update, WSUS, thường phải reboot |

**3 ý phải nói:**

1. Cùng các ý, khác công cụ.
2. PowerShell trả object, không phải chữ.
3. Patch thường reboot: rút máy khỏi load balancer trước.

## 1. Tình huống: deploy xong, IIS trả 503

- **Triệu chứng:** vừa deploy, mọi request trả `503 Service Unavailable`.
- **Nguyên nhân:** app crash khi khởi động vì thiếu cấu hình. Crash vài lần liên tiếp, **rapid-fail protection** tự dừng Application Pool.
- **Sửa:** đọc lỗi trong Event Viewer, sửa cấu hình, start lại pool. Thêm bước kiểm health vào pipeline deploy.
- **Nói khi phỏng vấn:** "503 trên IIS thì xem Application Pool trước, rồi Event Viewer."

```powershell
Get-WinEvent -LogName Application -MaxEvents 20 | Where-Object LevelDisplayName -eq Error
Start-WebAppPool -Name OrderPool                   # module WebAdministration
Invoke-Command -ComputerName web01,web02 { Get-Service W3SVC }
Get-NetTCPConnection -LocalPort 8080               # như ss -ltnp
```

## 2. Khác gì cần để ý?

- **Quyền:** Active Directory; chạy service bằng **gMSA** thay vì tài khoản có mật khẩu.
- **File bị khoá:** không ghi đè được file đang chạy; deploy phải dừng pool hoặc dùng `app_offline.htm`.
- **Ansible:** module `ansible.windows.*` như `win_service`, kết nối WinRM hoặc SSH.

## Câu hỏi nối tiếp

- **WinRM có an toàn không?** Dùng HTTPS (cổng 5986) hoặc Kerberos trong domain, giới hạn IP nguồn.
- **App Java trên Windows?** Bọc thành Windows Service (ví dụ bằng WinSW hoặc NSSM).
- **Bẫy:** "RDP vào sửa tay cho nhanh." Không có lịch sử, không lặp lại được; tự động hoá như [service trên Linux](https://steelreed.com/interview/devops/spring-boot-systemd-service/).
