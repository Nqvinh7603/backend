---
status: hidden
title: "The server disk is full of logs: how do you cap journald, logrotate and Docker logs?"
level: mid
access: pro
order: 270
subtopic: linux-server
tags: [linux, logging, logrotate, journald, docker]
posts: [docker-compose-production-mot-vps]
related: [linux-server-troubleshooting-disk-cpu-port, spring-boot-systemd-service, logging-levels-stdout-structured]
quiz:
  question: "You ran `rm` on a 20 GB app log, but `df -h` still shows 100% full. Why?"
  options:
    - "Linux needs a reboot before `df` numbers update"
    - "The app still holds the file open; space returns only when it closes it"
    - "The file went to a system trash folder that must be emptied"
    - "`df` reads from a cache, so it corrects itself in a few minutes"
  answer: 1
  why: "Deleting only removes the name; while a process keeps the file open, its data still uses the disk. Find it with `lsof +L1`, then truncate or restart. Linux has no trash at this level."
  wrong:
    - "`df` asks the filesystem on every run, so its numbers are current; a reboot helps only because it kills the process holding the file."
    - "`rm` on Linux has no trash; it removes the file name at once."
    - "`df` does not read a cache; waiting changes nothing while the process keeps the file open."
---

## Short answer

Logs without a limit **fill the disk** sooner or later. Every log source needs a **cap**: **journald** has `SystemMaxUse`, log files have **logrotate**, containers have a **log driver** with `max-size`.

| Log source | Where to set the cap |
| --- | --- |
| systemd service | `/etc/systemd/journald.conf`: `SystemMaxUse=500M` |
| Files in `/var/log/app` | `/etc/logrotate.d/app`: `rotate 7`, `compress` |
| Docker container | `/etc/docker/daemon.json`: `max-size`, `max-file` |

**3 points to say:**

1. Each log source gets its own cap.
2. A deleted file that is still open still uses disk.
3. Alert on disk before it is full.

## 1. Journald and log files?

Like an office bin: if nobody empties it on a schedule, it spills onto the floor.

```bash
journalctl --disk-usage                 # Archived and active journals take up 3.9G
sudo journalctl --vacuum-size=500M      # shrink to 500 MB now
# /etc/logrotate.d/app: daily, rotate 7, compress, missingok, copytruncate
sudo logrotate -d /etc/logrotate.d/app  # dry run, changes nothing
```

Set `SystemMaxUse=500M`, then `systemctl restart systemd-journald` to keep the cap for good.

## 2. Docker logs?

The default `json-file` driver has **no limit**: a chatty container fills `/var/lib/docker`.

- `daemon.json`: `"log-driver": "local"`, or `json-file` with `"max-size": "10m", "max-file": "3"`.
- Restart Docker after editing, and only **new** containers pick it up: run `docker compose up -d --force-recreate`.
- Compose can set it per service with a `logging:` block.

## 3. Deleted, but the disk is still full?

`rm` only removes the name; while the app keeps the file open, the space is not returned.

- `sudo lsof +L1`: lists deleted files that are still open.
- Empty it instead of deleting: `: > /var/log/app/app.log`.
- Or restart the process holding it.

## Follow-up questions

- **Can `copytruncate` lose lines?** It can lose a few written during the copy; an app that reopens its file on a signal is safer.
- **Stop it happening again?** Alert at 80% disk, log to stdout, ship logs to one place.
- **What does a cap cost?** Old lines are deleted on rotation; if you need long history, ship logs to a central store.
- **Trap:** editing `daemon.json` and assuming running containers are capped; they must be recreated.
