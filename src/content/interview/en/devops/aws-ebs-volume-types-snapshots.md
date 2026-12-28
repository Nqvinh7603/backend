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

EBS is a network disk attached to EC2, and its data survives a stop. A standard volume lives in one AZ.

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

## 1. Comparing IOPS on gp2, gp3 and io2

IOPS counts reads and writes per second. gp2 has a baseline of 3 IOPS per GiB, so 100 GiB gets only 300, and sustained speed means buying a bigger disk. gp3 comes with 3,000 IOPS and 125 MiB/s of throughput at any size, and you can buy more of either separately. For a new disk, go with gp3.

Look at io2 when a database needs high IOPS and steady latency.

## 2. Moving a volume to another AZ with a snapshot

A volume in AZ a can't attach to a machine in AZ b. Take a snapshot and create a new volume from it in AZ b, since a snapshot belongs to the whole Region. You can also copy snapshots to another Region or account.

The first snapshot copies every block in use; later ones copy only blocks that changed. Delete an old snapshot and newer ones still restore. Schedule them with Data Lifecycle Manager or AWS Backup.

## 3. Volumes still billed after EC2 is terminated

The `DeleteOnTermination` flag decides whether a volume goes away with its machine. By default the root volume is deleted with the machine. A volume attached after launch is kept and still billed, so remember to clean up `available` volumes.

## Follow-up questions

- **One volume on several instances?** Only io1 and io2 have Multi-Attach, and they need a cluster filesystem. For shared files, pick EFS.
- **Does EBS survive losing an AZ?** A standard volume doesn't. gp3 and io2 offer a Multi-AZ option, chosen at creation.
- **Trap:** Instance store survives a reboot, so it is easy to think it's safe. Stop the machine once and the data on it is gone.
