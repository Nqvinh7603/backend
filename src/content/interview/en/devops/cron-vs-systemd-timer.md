---
status: hidden
title: "Running periodic jobs on a server (backups, cleanup): cron or a systemd timer?"
level: mid
access: pro
order: 240
subtopic: linux-server
tags: [linux, cron, systemd, scheduling]
posts: [cron-job]
related: [spring-boot-systemd-service, bash-script-safe-set-euo-pipefail, spring-scheduled-cron-fixedrate-fixeddelay]
quiz:
  question: "A 2 a.m. backup runs from cron. Last night the server was off from 1 to 3 a.m. Which setup makes up the missed run?"
  options:
    - "A systemd timer with `Persistent=true`, which runs it right after boot"
    - "Add `@reboot` to the crontab so every job reruns on startup"
    - "cron automatically replays any job missed in the last 24 hours"
    - "Schedule the cron job every minute so it can never be missed"
  answer: 0
  why: "cron skips a missed run. A timer with `Persistent=true` remembers the last run and catches up at boot. `@reboot` runs on every boot, even when nothing was missed."
  wrong:
    - "`@reboot` only runs the one command on its line, on every boot even when nothing was missed. It does not rerun other jobs."
    - "cron keeps no memory of missed runs. If the machine is off at the scheduled time, that run is simply lost."
    - "The backup would run 1,440 times a day and could overlap itself. While the machine is off, runs are still missed."
---

## Short answer

Small jobs go in cron, one line and done. Backups and anything that must not be missed go in a systemd timer.

| | cron | systemd timer |
|---|---|---|
| Setup | 1 line in `crontab -e` | `.service` + `.timer` files |
| Logs | redirect to a file yourself | `journalctl -u backup` |
| Missed while off | skipped | `Persistent=true` catches up |
| Overlap | yes, add `flock` yourself | no, skipped while running |

**3 points to say:**

1. cron is simple and fine for small jobs.
2. Timers give logs, catch-up and no overlap.
3. A failed job must raise an alert.

## 1. Crontab syntax and cron's PATH

The line below runs a backup at 2 a.m. every day. If the previous run is still going, `flock -n` skips the new one.

```bash
# min hour day month weekday  command    (host timezone; a % in the command must be written \%)
0 2 * * * flock -n /tmp/backup.lock /opt/scripts/backup.sh >> /var/log/backup.log 2>&1
```

When a script works by hand but says `command not found` under cron, the cause is cron's very short PATH. Write the full path of each command, or set PATH yourself at the top of the script.

## 2. Catching up on missed runs with `Persistent=true`

cron has no memory of missed runs, so a server that is off at 2 a.m. gets no backup. A timer with `Persistent=true` stores its last run, notices the gap when the machine boots and catches up once.

```ini
# /etc/systemd/system/backup.timer  (next to backup.service, which runs the script)
[Timer]
OnCalendar=*-*-* 02:00:00
Persistent=true

[Install]
WantedBy=timers.target
```

Turn it on with `systemctl enable --now backup.timer` and see the next run with `systemctl list-timers`.

## 3. Choosing cron, a timer or `@Scheduled`

Cleaning temp files can miss a day, so leave it to cron. For backups pick the timer and accept writing two files. Reminder emails are app logic: use `@Scheduled` so they are tested and deployed with the code, see [scheduling in Spring](https://steelreed.com/en/interview/spring-boot/spring-scheduled-cron-fixedrate-fixeddelay/).

## Follow-up questions

- **The app runs 3 instances: how often does `@Scheduled` fire?** Three times; add a lock (ShedLock) or move it to cron on one host.
- **How do you learn a job failed?** `OnFailure=` in the service triggers an alert script, or the job pings a heartbeat service when it finishes.
- **Ten hosts all firing at 02:00 and choking the DB?** Timers have `RandomizedDelaySec=` to spread the start; with cron, add a random `sleep` at the top of the script.
- **Trap:** Forget `2>&1` and errors never reach the log file. The backup can fail for weeks while the log looks calm.
