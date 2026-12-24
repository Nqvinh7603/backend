---
status: hidden
title: "What is the 3-2-1 backup rule, and how do you make sure a backup really restores?"
level: mid
access: pro
order: 1730
subtopic: db-ops
tags: [backup, restore, operations, disaster-recovery]
posts: [backup-restore-postgresql-khoi-phuc-duoc]
related: [database-users-least-privilege, cron-vs-systemd-timer, bash-script-safe-set-euo-pipefail]
quiz:
  question: "The nightly backup job always reports success and files land on S3. What is the only way to be sure you can restore?"
  options:
    - "Check that the backup file size is not zero"
    - "Turn on versioning for the backup bucket"
    - "Regularly restore for real onto a separate box, check the data and time it"
    - "Run the backup twice every night to be safe"
  answer: 2
  why: "A file with a size can still be corrupt, miss tables or lack the decryption key. Only a real restore proves it, and it measures recovery time too. Versioning stops deletion; it does not prove the file works."
  wrong:
    - "A non-zero size only shows something was written; the file can still be truncated or miss tables."
    - "Versioning keeps old copies when a file is overwritten or deleted; it says nothing about whether the file restores."
    - "Two files from the same broken process are both broken; running it more often proves nothing."
---

## Short answer

**3-2-1**: keep **3 copies** of the data, on **2 kinds of storage**, with **1 copy somewhere else** (another machine, region or account). But a backup only counts once it has **been restored**: restore for real on a schedule and time it.

```mermaid
flowchart TD
  P["Copy 1: production DB"] --> L["Copy 2: disk snapshot"]
  P --> O["Copy 3: S3 in another region / account"]
  O --> R["Monthly test restore"]
  R --> M["Time it, check the data"]
```

**3 points to say:**

1. One copy sits out of the incident's reach.
2. No test restore means no backup.
3. Alert when the newest backup is too old.

## 1. Why the full 3-2-1?

Like house keys: one in your pocket, one in a drawer, one with a relative across town.

- **Accidental delete, ransomware**: a copy on the same box goes down with it.
- **Losing a region or a hijacked account**: you need a copy elsewhere.
- Add a copy that **cannot be changed or deleted** (S3 Object Lock) against someone with admin rights.

## 2. How do you run a test restore?

1. Monthly, create a **temporary** box or DB and take the latest backup.
2. Restore, then check: row counts of key tables, the app starts, a few business queries.
3. **Time it**: that is your real RTO (recovery time).
4. Record the result, delete the temporary box.

## 3. How do you measure a good backup?

| Metric | Meaning |
| --- | --- |
| RPO | the most data you can lose (time between backups) |
| RTO | how long until you are running again |
| Age of newest backup | alert past 26 hours |

## Follow-up questions

- **Are EBS snapshots enough?** No: same account, same region; copy them elsewhere too.
- **Encrypt backups?** Yes; and keep the key somewhere else, because losing the key loses the backup.
- **You have a replica; still need backups?** Yes: a wrong `DELETE` reaches the replica within seconds. Replicas protect against a dead machine, not human error.
- **Trap:** the backup job reports "success" for months, and on restore day the file is empty or missing tables.
