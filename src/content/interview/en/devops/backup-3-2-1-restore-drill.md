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

3-2-1 means 3 copies of the data, on 2 kinds of storage, with 1 copy somewhere else (another region or account). You can trust a backup only after you have restored it and timed it.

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

## 1. RPO and backup frequency

Run a `DELETE` without `WHERE` at 11 p.m. with the last backup from 1 a.m., and 22 hours of orders are gone. The most data you agree to lose is called the RPO. With one backup a day you can lose up to 24 hours; to lose less, back up more often or archive the WAL continuously.

## 2. Which backup copy for which incident

For a table deleted by mistake, the disk snapshot is enough, and it is fast. Lose the whole region and the snapshot goes too, so you need the S3 copy in another region.

Someone who takes over an admin account will delete the backups as well. Keep the third copy in another account with S3 Object Lock in compliance mode, and nobody can change or delete it until the lock expires.

## 3. Steps for the monthly test restore

1. Create a temporary DB, take the newest backup and start the clock.
2. Restore, then check row counts of the key tables, that the app starts, and a few business queries.
3. Stop the clock and compare with the RTO, the longest downtime you promised.
4. Write down the result and delete the temporary DB.

Between drills, alert on the age of the newest backup. For a daily job use 26 hours, which leaves 2 for a slow night.

## Follow-up questions

- **Are EBS snapshots enough?** No: same account, same region; copy them elsewhere too.
- **Encrypt backups?** Yes; and keep the key somewhere else, because losing the key loses the backup.
- **You have a replica; still need backups?** Yes. A wrong `DELETE` reaches the replica within seconds; a replica only helps when a machine dies.
- **Trap:** The job reports "success" for months while the file is empty or missing tables, and you find out on restore day.
