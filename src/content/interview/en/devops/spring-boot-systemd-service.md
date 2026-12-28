---
title: "How do you run Spring Boot as a systemd service on Linux so it restarts itself and its logs are easy to read?"
level: junior
access: free
order: 220
subtopic: linux-server
tags: [linux, systemd, spring-boot, deployment]
posts: [deploy-spring-boot-vps-systemd-nginx]
related: [linux-users-groups-permissions-chmod, linux-server-troubleshooting-disk-cpu-port, cron-vs-systemd-timer]
quiz:
  question: "The app runs with `nohup java -jar app.jar &`. The server reboots at 3 a.m. What happens, and what is the fix?"
  options:
    - "The app comes back because `nohup` keeps processes across reboots"
    - "The app stays down; write a systemd unit and `systemctl enable` it"
    - "The app comes back but loses logs; adding `>> app.log` is enough"
    - "Linux restarts every Java process that was running before shutdown"
  answer: 1
  why: "`nohup` only keeps a process alive after you leave SSH; it does not survive a reboot. A unit with `WantedBy=multi-user.target` that is `enable`d starts at boot, and `Restart=` handles crashes."
  wrong:
    - "`nohup` only keeps the process alive after you leave SSH; a reboot kills every process."
    - "The app does not come back, so there are no logs to lose; `>> app.log` only changes where output goes."
    - "Linux does not remember which processes ran before shutdown; only services enabled in systemd start at boot."
---

## Short answer

Write a unit file for systemd (Linux's process manager) that says which user runs the app, which command, and `Restart=on-failure` for when it dies. `enable` it to start at boot, and read logs with `journalctl -u`.

```mermaid
flowchart TD
  B["Server boots"] --> S["systemd reads enabled units"]
  S --> A["java -jar app.jar as user app"]
  A -->|"dies, non-zero exit"| R["Wait 5 s, start again"]
  A -->|"stdout, stderr"| J["journald: journalctl -u"]
```

**3 points to say:**

1. A unit file replaces `nohup ... &`.
2. `Restart=on-failure`, and `enable` it for boot.
3. Logs go to the journal; read them with `journalctl -u`.

## 1. A unit file that restarts the app automatically

`nohup java -jar app.jar &` keeps the app alive after you leave SSH, and that is all it does. After a reboot nobody types the command again. Hand the app to systemd and it covers both booting and crashing:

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

`WantedBy=multi-user.target` is where `enable` hooks the service into boot. After an abnormal exit systemd waits 5 seconds and starts the app again. A JVM that receives SIGTERM exits with code 143, so `SuccessExitStatus=143` marks that as a normal stop.

## 2. `systemctl` and `journalctl` commands for deploys

| Command | What it does |
|---|---|
| `systemctl daemon-reload` | reload units after editing |
| `systemctl enable --now order-api` | start at boot and start now |
| `systemctl restart order-api` | restart after replacing the jar |
| `systemctl status order-api` | running or not, last log lines |
| `journalctl -u order-api -f --since "10 min ago"` | follow the logs |

The full deploy (jar, Nginx, HTTPS) is in the post [Deploy Spring Boot to a Linux VPS](https://steelreed.com/en/posts/deploy-spring-boot-vps-systemd-nginx).

## Follow-up questions

- **`Restart=always` or `on-failure`?** `on-failure` restarts after an abnormal exit (non-zero code, SIGKILL, timeout). `always` also restarts after a clean exit 0. Neither restarts after `systemctl stop`.
- **Bad config kills the app right at start?** systemd retries every 5 seconds, forever, because the default limit (5 starts in 10 seconds) is never reached. Read `journalctl -u`, and alert on the restart count.
- **Where does the DB password go?** In an `EnvironmentFile` with mode 600. Put it in `ExecStart` and anyone who runs `ps` can see it.
- **Trap:** Editing the unit and going straight to `restart` without `daemon-reload`. The app does restart, but still with the old settings.
