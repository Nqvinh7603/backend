---
title: "An EC2 disk is almost full: how do you grow EBS without stopping the machine? Why does `df -h` still show the old size?"
level: junior
order: 1250
subtopic: aws
access: pro
tags: [aws, ebs, linux, disk]
related: [aws-ebs-volume-types-snapshots, linux-server-troubleshooting-disk-cpu-port, log-disk-full-journald-logrotate-docker]
quiz:
  question: "You grew EBS from 20 to 50 GiB. `lsblk` shows a 50G disk, but the partition and `df -h` still say 20G. What next?"
  options:
    - "Run `growpart` on the partition, then `resize2fs` or `xfs_growfs` on the filesystem"
    - "Reboot repeatedly until `df -h` changes"
    - "Reformat the partition with `mkfs`"
    - "Delete the volume and recreate it from a snapshot"
  answer: 0
  why: "There are three layers: volume, partition, filesystem. AWS grows only the first. `growpart` extends the partition, `resize2fs` (ext4) or `xfs_growfs` (XFS) the filesystem, all while running. `mkfs` wipes the data."
  wrong:
    - "Rebooting stops the service for nothing: `growpart` and the filesystem resize both run while the instance is up."
    - "`mkfs` creates a new filesystem and wipes the data already on the partition."
    - "The volume is already 50 GiB. Recreating it from a snapshot only adds downtime; the partition and filesystem inside are still 20G."
---

## Short answer

Growing the volume is only the first step. Then extend the **partition** and the **filesystem**; all three work while the machine runs.

```mermaid
flowchart LR
  S["Snapshot"] --> V["Grow volume"]
  V --> P["growpart: partition"]
  P --> F["resize2fs / xfs_growfs"]
  F --> C["df -hT to verify"]
```

**3 points to say:**

1. Snapshot first.
2. Three layers: volume, partition, filesystem.
3. You can grow, never shrink.

## 1. The exact commands

Like buying the land next door: the plot is bigger, but the fence and the house stay the same until you move them.

```bash
aws ec2 create-snapshot --volume-id vol-0abc --description "before growing the disk"
aws ec2 modify-volume --volume-id vol-0abc --size 50
aws ec2 describe-volumes-modifications --volume-ids vol-0abc   # wait for optimizing or completed

lsblk                             # disk name, partition number
df -hT                            # filesystem type: ext4 or xfs
sudo growpart /dev/nvme0n1 1      # note the space between disk and partition number
sudo resize2fs /dev/nvme0n1p1     # ext4: point at the partition
sudo xfs_growfs -d /              # xfs: point at the mount point
```

Run only one of the last two, depending on the filesystem.

## 2. When is it different?

- No partition (a data disk formatted directly): skip `growpart`.
- With LVM: extend the physical and logical volumes before the filesystem.
- Disk at 100%: `growpart` needs temporary space in `/tmp`, so free some first.

## Follow-up questions

- **Can you grow it again right away?** Wait until the previous change is `completed`; at most 4 changes in 24 hours.
- **Need a smaller disk?** Create a smaller volume, copy the data, then swap.
- **Trap:** growing the disk without finding what filled it. Logs with no rotation fill it again in weeks.
