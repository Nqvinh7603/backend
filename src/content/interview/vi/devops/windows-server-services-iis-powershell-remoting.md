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

Việc vận hành giống Linux, chỉ khác công cụ. Có nhiều máy thì vẫn phải tự động hoá, bằng PowerShell remoting hoặc Ansible qua WinRM.

| Việc | Linux | Windows Server |
|---|---|---|
| Chạy app nền | systemd unit | Windows Service |
| Web server | Nginx | IIS, Application Pool |
| Vào máy từ xa | SSH | PowerShell remoting (WinRM), OpenSSH |
| Xem log | `journalctl` | Event Viewer, `Get-WinEvent` |
| Cập nhật | `apt upgrade` | Windows Update, WSUS, thường phải reboot |

**3 ý phải nói:**

1. IIS trả 503 thì xem Application Pool trước.
2. PowerShell trả object, lọc được theo thuộc tính.
3. Patch hay reboot: rút máy khỏi load balancer trước.

## 1. IIS trả 503 vì Application Pool dừng

IIS vẫn nhận request, nhưng Application Pool của site đã dừng nên không còn tiến trình nào xử lý. Hay gặp nhất là bản mới thiếu cấu hình làm tiến trình `w3wp` chết liên tục. Mặc định chết 5 lần trong 5 phút thì rapid-fail protection tự dừng pool.

Đọc lỗi trong Event Viewer, sửa cấu hình rồi hãy start pool, không thì lát sau nó lại dừng.

```powershell
Get-WinEvent -LogName Application -MaxEvents 20 | Where-Object LevelDisplayName -eq Error
Start-WebAppPool -Name OrderPool                   # module WebAdministration
Invoke-Command -ComputerName web01,web02 { Get-Service W3SVC }
Get-NetTCPConnection -LocalPort 8080               # như ss -ltnp
```

App ASP.NET Core chỉ hỏng lúc khởi động thì thường trả 500.30, pool vẫn chạy. Bước kiểm health trong pipeline phải bắt được cả hai.

## 2. Khoá file, tài khoản AD, Ansible trên Windows

File đang chạy bị khoá, chép đè lên là lỗi. Vì vậy script deploy phải dừng pool, hoặc đặt `app_offline.htm` vào thư mục site trước khi chép.

Tài khoản thường nằm trong Active Directory. Nên cho service chạy bằng gMSA: AD tự đổi mật khẩu, script không phải cất mật khẩu nào.

Đội đã dùng Ansible cho Linux thì dùng tiếp, với module `ansible.windows.*` như `win_service`.

## Câu hỏi nối tiếp

- **WinRM có an toàn không?** Dùng HTTPS (cổng 5986) hoặc Kerberos trong domain, giới hạn IP nguồn.
- **App Java trên Windows?** Bọc thành Windows Service, ví dụ bằng WinSW hoặc NSSM.
- **Bẫy:** RDP vào sửa tay thì lần deploy sau không ai biết máy đó khác gì các máy còn lại. Đưa vào script như [service trên Linux](https://steelreed.com/interview/devops/spring-boot-systemd-service/).
