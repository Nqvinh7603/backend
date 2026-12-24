---
title: "What is EBS, and how does it differ from instance store, EFS and S3? gp3 or gp2, and how do snapshots work?"
level: junior
order: 1240
subtopic: aws
access: pro
tags: [aws, ebs, ec2, storage]
related: [aws-ebs-grow-volume-filesystem, aws-s3-storage-classes-basics, aws-ec2-resize-instance-safely, backup-3-2-1-restore-drill]
quiz:
  question: "A standard EBS volume is in AZ a. An EC2 instance in AZ b needs that data. What do you do?"
  options:
    - "Attach the volume directly to the instance in AZ b"
    - "Change the volume's AZ with `modify-volume`"
    - "Take a snapshot, then create a new volume from it in AZ b"
    - "It can't be done, EBS can't be copied"
  answer: 2
  why: "A standard volume attaches only to instances in its own AZ, and `modify-volume` can't change the AZ. A snapshot belongs to the Region, so you can create a volume from it in any AZ there."
  wrong:
    - "A volume attaches only to instances in its own AZ."
    - "`modify-volume` changes size, volume type, IOPS and throughput; it cannot change the AZ."
    - "It can be copied through a snapshot, and a snapshot can even be copied to another Region."
---

## Short answer

**EBS** is a network disk attached to EC2; its data survives a stop. A standard volume lives in **one AZ**.

| | What it is | After a stop |
|---|---|---|
| EBS | a disk for one instance | kept |
| Instance store | a disk on the physical host | lost |
| EFS | an NFS folder many machines share | kept |
| S3 | object storage, called by API | kept |

**3 points to say:**

1. Instance and volume must share an AZ.
2. gp3 is the default choice.
3. Snapshots for backup and for moving AZ.

## 1. gp3 or gp2?

- **gp3**: 3,000 IOPS and 125 MiB/s at any size; buy more separately when needed.
- **gp2**: 3 IOPS per GiB, so more speed means a bigger disk.
- **io2**: databases that need high IOPS and steady latency.

IOPS counts reads and writes per second; throughput is MiB per second.

## 2. How do snapshots work?

Like a backup that only adds changes: the first copies everything, later ones copy only changed blocks.

- Deleting an old snapshot doesn't break newer ones.
- You can copy them to another Region or account.
- Automate with Data Lifecycle Manager or AWS Backup.

## 3. Does the disk survive terminating the instance?

It depends on `DeleteOnTermination`: the root volume is **deleted** by default; a volume attached after launch is kept and **still billed**.

## Follow-up questions

- **One volume on several instances?** Only io1 and io2 have Multi-Attach, and they need a cluster filesystem. For shared files, pick EFS.
- **Does EBS survive losing an AZ?** A standard volume doesn't. gp3 and io2 offer a Multi-AZ option, chosen at creation.
- **Trap:** keeping important data on instance store. It survives a reboot but not a stop.
