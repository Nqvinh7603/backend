---
status: hidden
title: "How do KMS and envelope encryption work? SSE-KMS for S3, RDS encryption, and the key incidents you see most?"
level: senior
access: pro
order: 1480
subtopic: aws-deep
tags: [aws, kms, encryption, s3, rds, security]
posts: []
related: [aes-gcm-encrypt-pii-column, aws-secrets-manager-parameter-store, aws-iam-policy-evaluation-access-denied-debug]
quiz:
  question: "A running RDS PostgreSQL was created without encryption. You need encryption at rest. What is the right way?"
  options:
    - "Snapshot, copy the snapshot with KMS on, restore as a new DB, then switch the app"
    - "Tick Encryption under Modify and apply immediately"
    - "Turn on SSE-KMS for the bucket holding backups"
    - "Call `kms:Encrypt` for each table"
  answer: 0
  why: "RDS encryption is chosen only at creation. An existing DB goes snapshot → encrypted copy → restore, then you switch the endpoint. KMS Encrypt accepts at most 4 KB, so it never encrypts whole tables."
  wrong:
    - "RDS cannot turn encryption on for an existing instance. You choose it only at creation or when restoring from a snapshot."
    - "That only encrypts files in that bucket. The RDS storage and its snapshots stay unencrypted."
    - "`kms:Encrypt` takes at most 4 KB per call. RDS encryption works at the storage layer, not table by table."
---

## Short answer

KMS holds the root key and never lets it out. With envelope encryption, KMS generates a data key; the data is encrypted with the data key, and the data key is itself encrypted (wrapped) by the root key and stored next to the data.

```mermaid
flowchart TD
  K["KMS root key"] -->|"GenerateDataKey"| D["Data key: plain + wrapped"]
  D -->|"plain, wiped after use"| E["Encrypt the data"]
  D -->|"wrapped"| S["Stored next to the data"]
```

**3 points to say:**

1. The root key never leaves KMS.
2. Data keys encrypt large data.
3. Lose key access and you lose the data.

## 1. Encrypting large files with a data key

`kms:Encrypt` takes at most 4 KB per call. For a 2 GB file, the app calls `GenerateDataKey` and gets the data key in two forms. The plain one encrypts the file locally and is wiped from memory; the wrapped one is stored with the file. To read, the app has KMS unwrap the key, then decrypts the file itself.

## 2. How SSE-KMS differs from SSE-S3

New S3 objects use SSE-S3 by default. SSE-KMS adds a key policy that controls who can decrypt, and CloudTrail entries for key use. Turn on S3 Bucket Keys as well; without them every object read is a KMS call, and heavy reads run into `ThrottlingException`.

## 3. Encrypting a running RDS database through a snapshot

Modify has no switch for encryption. Take a snapshot, copy it with a KMS key selected, restore the copy as a new DB and move the app over. Anything written after the snapshot isn't in it, so stop writes first.

Sharing a snapshot with another account requires a customer managed key.

## 4. Key policies, disabling and deleting keys

A key has its own policy. If the key policy neither allows that principal nor delegates to IAM, you get AccessDenied even if IAM allows it.

With a disabled key the data is unreadable until you enable it again. Deletion gives you 7 to 30 days to cancel, and after that the key is gone for good.

## Follow-up questions

- **Does key rotation re-encrypt data?** No; KMS keeps old key material to decrypt old data.
- **When encrypt columns in the app?** When data must stay hidden even from people who can read the DB.
- **Trap:** Handing `kms:ScheduleKeyDeletion` to many people. One mistaken command nobody notices, and every backup under that key is lost.
