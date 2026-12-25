---
status: hidden
title: "A Linux server misbehaves: full disk, high load, port already in use. In what order do you check, and with which commands?"
level: junior
access: pro
order: 230
subtopic: linux-server
tier: core
tags: [linux, troubleshooting, disk, cpu]
posts: [deploy-spring-boot-vps-systemd-nginx]
related: [spring-boot-systemd-service, logs-metrics-traces-incident-debug]
quiz:
  question: "`df -h` shows `/` at 100%. You deleted a 5 GB log file but the disk is still full. What is the most common cause?"
  options:
    - "Linux must reboot before it recounts deleted space"
    - "`df` counts the trash too, so clean the `.Trash` folder"
    - "The log file lived on another disk, so deleting it did not help `/`"
    - "A process still holds the deleted file open; `lsof +L1` shows it"
  answer: 3
  why: "Deleting an open file only removes its name; the space comes back when the process closes it. `lsof +L1` lists deleted files still open; restart that process (or truncate instead of delete), no reboot needed."
  wrong:
    - "Space is returned as soon as the last process closes the file; no reboot is needed."
    - "`df` reads the filesystem's used blocks, and `rm` on a server deletes directly, with no trash."
    - "Possible, but rarer: `/var/log` usually sits on `/` itself, while a file held open is the classic case."
---

## Short answer

Go from **cheap to expensive**: disk (`df -h`, `du`), then CPU and RAM (`uptime`, `top`, `free -h`), then ports (`ss -ltnp`). At each step find **the process causing it**; never reboot before you know why.

```mermaid
flowchart TD
  A["Report: slow, 502, cannot write"] --> D["df -h: disk, df -i: inodes"]
  D --> L["uptime, top: load, CPU, RAM"]
  L --> P["ss -ltnp: who holds the port"]
  P --> J["journalctl -u app: what failed"]
```

**3 points to say:**

1. A full disk breaks the app, DB and logs at once.
2. Compare load with the core count (`nproc`).
3. Find the PID responsible before acting.

## 1. The disk is full: how do you find the culprit?

Like a wardrobe that will not close: open each drawer and see which one is biggest.

```bash
df -h                                    # which partition is full
sudo du -xh /var --max-depth=1 | sort -h # which folder is biggest
sudo journalctl --vacuum-size=500M       # trim the journal
sudo lsof +L1                            # deleted files still open
```

## 2. High load: what do you look at?

- **Load average** (processes running, waiting for CPU or waiting on I/O) of 8 on a 2-core box is overload; 8 on 8 cores is fine.
- `top` (press `P` for CPU, `M` for memory) shows the heaviest process.
- `free -h`: `available` near 0 and growing swap means low RAM; `dmesg | grep -i oom` shows OOM kills.
- High load with idle CPU and high `wa` (waiting on disk) means a disk bottleneck, not a CPU shortage.

## 3. Port already in use?

The app fails with `Address already in use` when an old copy still runs or another service holds the port.

```bash
sudo ss -ltnp | grep :8080   # LISTEN ... users:(("java",pid=4123,...))
sudo lsof -i :8080           # same answer, other tool
```

Once you have the PID, stop the right service (`systemctl stop`) instead of a blind `kill -9`.

## Follow-up questions

- **Out of inodes?** Too many small files; `df -h` shows free space but you cannot create files, check `df -i`.
- **How do you stop a repeat?** Logrotate, a journal size cap, an alert when the disk passes 80%.
- **`df` says full but `du` adds up to far less?** Deleted files still held open (`lsof +L1`), or data hidden underneath a mount point.
- **Trap:** "Just reboot." You lose the evidence, and it comes back because the cause is still there.
