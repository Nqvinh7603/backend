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

Check the disk first (`df -h`), then CPU and RAM (`top`, `free -h`), then ports (`ss -ltnp`). Don't reboot until you know which process is causing it.

```mermaid
flowchart TD
  A["Report: slow, 502, cannot write"] --> D["df -h: disk, df -i: inodes"]
  D --> L["uptime, top: load, CPU, RAM"]
  L --> P["ss -ltnp: who holds the port"]
  P --> J["journalctl -u app: what failed"]
```

**3 points to say:**

1. A full disk breaks the app, DB and logs.
2. Compare load with the core count (`nproc`).
3. Find the PID before acting.

## 1. Finding what fills the disk with `df`, `du` and `lsof`

With no space left the DB can't write, the app can't log, and errors show up in places that look unrelated. That is why the disk comes first. These four commands go from the partition down to whatever is taking the space:

```bash
df -h                                    # which partition is full
sudo du -xh /var --max-depth=1 | sort -h # which folder is biggest
sudo journalctl --vacuum-size=500M       # trim the journal
sudo lsof +L1                            # deleted files still open
```

If you deleted a 5 GB log and `df` didn't move, run the last one. The space isn't returned while a process holds the file open, so restart that process.

## 2. Reading load average against the core count

Whether a load of 8 is high depends on the cores. Load average counts processes that are running, waiting for CPU or waiting on disk, so 8 is overload on a 2-core box and just about full on 8 cores.

Open `top` and press `P` to sort by CPU or `M` by memory. If the CPU is idle but `wa` is high, the machine is waiting on the disk and more cores won't help. If `available` in `free -h` is near 0 you are short of RAM; `dmesg | grep -i oom` tells you whether the kernel has already killed something.

## 3. Finding the process behind `Address already in use`

Usually the old copy is still running, or another service took the port.

```bash
sudo ss -ltnp | grep :8080   # LISTEN ... users:(("java",pid=4123,...))
sudo lsof -i :8080           # same answer, other tool
```

With PID 4123 in hand, find its service and use `systemctl stop`. `kill -9` gives the app no time to close connections, and systemd may start it right back up.

## Follow-up questions

- **`df -h` shows space but you can't create a file?** You are out of inodes from too many small files; check `df -i`.
- **`df` says full but `du` adds up to far less?** Deleted files still held open, or data hidden underneath a mount point.
- **Trap:** Rebooting straight away gets the machine running, but the evidence is gone and the fault returns a few days later.
