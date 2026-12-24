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

**cron**: one line and done, available everywhere. A **systemd timer**: two files, but you get **logs in the journal**, **catch-up runs** after downtime, **no overlapping runs**, and the same limits as any service.

| | cron | systemd timer |
|---|---|---|
| Setup | 1 line in `crontab -e` | `.service` + `.timer` files |
| Logs | redirect to a file yourself | `journalctl -u backup` |
| Missed while off | skipped | `Persistent=true` catches up |
| Overlap | yes, add `flock` yourself | no, skipped while running |

**3 points to say:**

1. cron is simple and fine for small jobs.
2. Timers give logs, catch-up and no overlap.
3. Either way, a failed job must raise an alert.

## 1. What does a cron line look like?

Like a phone alarm: it rings at the set time, and if the phone is off you miss it.

```bash
# min hour day month weekday  command    (host timezone; a % in the command must be written \%)
0 2 * * * flock -n /tmp/backup.lock /opt/scripts/backup.sh >> /var/log/backup.log 2>&1
```

cron runs with a minimal PATH: use full paths in scripts, or you get "works by hand, fails in cron".

## 2. What is the timer equivalent?

```ini
# /etc/systemd/system/backup.timer  (next to backup.service, which runs the script)
[Timer]
OnCalendar=*-*-* 02:00:00
Persistent=true

[Install]
WantedBy=timers.target
```

Turn it on with `systemctl enable --now backup.timer`; see the schedule with `systemctl list-timers`.

## 3. Which one do you pick?

- Small job where one missed run is fine: **cron**.
- Backups and jobs that must run, with logs and failure alerts: **timer**.
- Jobs that are app logic (reminder emails): `@Scheduled` in the app, see [scheduling in Spring](https://steelreed.com/en/interview/spring-boot/spring-scheduled-cron-fixedrate-fixeddelay/).

## Follow-up questions

- **The app runs 3 instances: how often does `@Scheduled` fire?** Three times; add a lock (ShedLock) or move it to cron on one host.
- **How do you learn a job failed?** `OnFailure=` in the service triggers an alert script, or ping a heartbeat service.
- **Ten hosts all firing at 02:00 and choking the DB?** Timers have `RandomizedDelaySec=` to spread the start; with cron, add a random `sleep` at the top of the script.
- **Trap:** forgetting `2>&1`, so the cron script's errors vanish and nobody notices the backup failing for weeks.
