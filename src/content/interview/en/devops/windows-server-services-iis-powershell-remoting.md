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

The work is the same as on Linux, with different tools. Many hosts still means automation, through PowerShell remoting or Ansible over WinRM.

| Task | Linux | Windows Server |
|---|---|---|
| Background app | systemd unit | Windows Service |
| Web server | Nginx | IIS, Application Pools |
| Remote access | SSH | PowerShell remoting (WinRM), OpenSSH |
| Logs | `journalctl` | Event Viewer, `Get-WinEvent` |
| Updates | `apt upgrade` | Windows Update, WSUS, often a reboot |

**3 points to say:**

1. On an IIS 503, check the Application Pool first.
2. PowerShell returns objects you can filter by property.
3. Patches often reboot: drain the host from the load balancer first.

## 1. IIS returns 503 when the Application Pool stops

IIS still accepts requests, but the site's Application Pool has stopped, so no process is left to handle them. The usual cause is a new release with missing config that keeps killing the `w3wp` process. By default, 5 crashes within 5 minutes make rapid-fail protection stop the pool.

Read the error in Event Viewer and fix the config before starting the pool. Start it unfixed and it will stop again shortly after.

```powershell
Get-WinEvent -LogName Application -MaxEvents 20 | Where-Object LevelDisplayName -eq Error
Start-WebAppPool -Name OrderPool                   # WebAdministration module
Invoke-Command -ComputerName web01,web02 { Get-Service W3SVC }
Get-NetTCPConnection -LocalPort 8080               # like ss -ltnp
```

An ASP.NET Core app that only fails during startup usually returns 500.30 while the pool keeps running. A health check in the pipeline should catch either case.

## 2. File locks, AD accounts and Ansible on Windows

Windows locks files that are in use, so copying over them fails. The deploy script has to stop the pool, or drop an `app_offline.htm` into the site folder before copying.

Accounts usually live in Active Directory. Run services as a gMSA: AD rotates the password and no script has to store one.

If the team already uses Ansible for Linux, stay with it and use the `ansible.windows.*` modules such as `win_service`.

## Follow-up questions

- **Is WinRM safe?** Use HTTPS (port 5986) or Kerberos inside the domain, and restrict source IPs.
- **Java apps on Windows?** Wrap them as a Windows Service, for example with WinSW or NSSM.
- **Trap:** Fix a server by hand over RDP and by the next deploy nobody knows how it differs from the others. Script it, as you would a [service on Linux](https://steelreed.com/en/interview/devops/spring-boot-systemd-service/).
