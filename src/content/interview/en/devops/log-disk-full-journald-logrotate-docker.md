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

Put a cap on each log source: `SystemMaxUse` for journald, logrotate for files, and the log driver's `max-size` for containers.

| Log source | Where to set the cap |
| --- | --- |
| systemd service | `/etc/systemd/journald.conf`: `SystemMaxUse=500M` |
| Files in `/var/log/app` | `/etc/logrotate.d/app`: `rotate 7`, `compress` |
| Docker container | `/etc/docker/daemon.json`: `max-size`, `max-file` |

**3 points to say:**

1. Each log source gets its own cap.
2. A deleted file that is still open still uses disk.
3. Alert on disk before it is full.

## 1. Capping logs with `SystemMaxUse` and logrotate

`journalctl --disk-usage` shows how much the journal takes up, for example 3.9 GB. By default journald stops at 10% of the filesystem, 4 GB at most, which is still a good chunk of a small VPS. Nothing stops the files your app writes itself, so those need logrotate.

```bash
journalctl --disk-usage                 # Archived and active journals take up 3.9G
sudo journalctl --vacuum-size=500M      # shrink to 500 MB now
# /etc/logrotate.d/app: daily, rotate 7, compress, missingok, copytruncate
sudo logrotate -d /etc/logrotate.d/app  # dry run, changes nothing
```

The vacuum command cleans up once. To keep it that way, set `SystemMaxUse=500M` and run `systemctl restart systemd-journald`.

## 2. Docker sets no log limit by default

The `json-file` driver keeps writing to `/var/lib/docker` until the space runs out. In `daemon.json`, switch to the `local` driver (it rotates and compresses on its own), or keep `json-file` and add `"max-size": "10m"` and `"max-file": "3"`, which is about 30 MB per container.

After editing, restart Docker and recreate the containers with `docker compose up -d --force-recreate`.

## 3. Why the disk stays full after you `rm` a log

`rm` only removes the file's name. While the app has it open the data stays on disk, and `sudo lsof +L1` lists exactly those files. Restarting the app gives the space back. Next time, empty the file instead of deleting it: `: > /var/log/app/app.log`.

## Follow-up questions

- **Can `copytruncate` lose lines?** It can lose a few written during the copy. An app that reopens its file on a signal is safer.
- **Where do old logs go once there is a cap?** They are deleted on rotation. If you need long history, ship logs to a central store.
- **Trap:** If you edit `daemon.json`, restart Docker and stop there, existing containers keep logging without a limit, because log settings are fixed when a container is created.
