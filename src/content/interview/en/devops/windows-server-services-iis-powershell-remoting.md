---
title: "A DevOps engineer running Windows Server: services, IIS, PowerShell remoting, Event Viewer, and what differs from Linux?"
level: mid
order: 280
subtopic: linux-server
access: pro
tags: [windows-server, powershell, iis, operations]
posts: [ansible-rundeck-tu-dong-hoa-van-hanh-day-2]
related: [spring-boot-systemd-service, linux-server-troubleshooting-disk-cpu-port, ansible-inventory-roles-handlers-vault]
quiz:
  question: "A .NET app on IIS returns 503 after a deploy. Where do you look first?"
  options:
    - "Whether the site's Application Pool is Stopped, then the error in Event Viewer > Application"
    - "`/var/log/syslog` on the server"
    - "The Administrator's `crontab`"
    - "The IIS `systemd` unit"
  answer: 0
  why: "IIS returns 503 when the Application Pool is stopped. If the app keeps crashing, rapid-fail protection stops the pool; the reason is in Event Viewer and the app's own log."
  wrong:
    - "`/var/log/syslog` is a Linux log. Windows records events in Event Viewer."
    - "`crontab` belongs to Linux; Windows uses Task Scheduler. Scheduled jobs are unrelated to a 503 anyway."
    - "IIS is a Windows service (`W3SVC`); it does not run under `systemd`."
---

## Short answer

The ops ideas match Linux; only the tools change. Many hosts still means automation, with **PowerShell** or **Ansible over WinRM**.

| Task | Linux | Windows Server |
|---|---|---|
| Background app | systemd unit | Windows Service |
| Web server | Nginx | IIS, Application Pools |
| Remote access | SSH | PowerShell remoting (WinRM), OpenSSH |
| Logs | `journalctl` | Event Viewer, `Get-WinEvent` |
| Updates | `apt upgrade` | Windows Update, WSUS, often a reboot |

**3 points to say:**

1. Same ideas, different tools.
2. PowerShell returns objects, not text.
3. Patches often reboot: drain the host from the load balancer first.

## 1. Scenario: IIS returns 503 after a deploy

- **Symptom:** right after a deploy, every request returns `503 Service Unavailable`.
- **Cause:** the app crashes on startup because of missing config. After several quick crashes, **rapid-fail protection** stops the Application Pool.
- **Fix:** read the error in Event Viewer, fix the config, start the pool. Add a health check step to the deploy pipeline.
- **What to say:** "A 503 on IIS means checking the Application Pool first, then Event Viewer."

```powershell
Get-WinEvent -LogName Application -MaxEvents 20 | Where-Object LevelDisplayName -eq Error
Start-WebAppPool -Name OrderPool                   # WebAdministration module
Invoke-Command -ComputerName web01,web02 { Get-Service W3SVC }
Get-NetTCPConnection -LocalPort 8080               # like ss -ltnp
```

## 2. Which differences matter?

- **Identity:** Active Directory; run services as a **gMSA** instead of an account with a password.
- **Locked files:** a running file can't be overwritten; deploys stop the pool or use `app_offline.htm`.
- **Ansible:** the `ansible.windows.*` modules such as `win_service`, over WinRM or SSH.

## Follow-up questions

- **Is WinRM safe?** Use HTTPS (port 5986) or Kerberos inside the domain, and restrict source IPs.
- **Java apps on Windows?** Wrap them as a Windows Service (for example with WinSW or NSSM).
- **Trap:** "Just RDP in and fix it by hand." No history, not repeatable; automate it like a [service on Linux](https://steelreed.com/en/interview/devops/spring-boot-systemd-service/).
