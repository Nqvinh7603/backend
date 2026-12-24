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

**KMS** keeps the **root key** in hardware; it never leaves KMS. **Envelope encryption**: KMS generates a **data key**, data is encrypted locally with the data key, and the data key is **wrapped** with the root key and stored next to the data.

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

## 1. Why the envelope?

Like a bank safe for your key: you lock the box with a small key, then put the small key in the safe. KMS `Encrypt` takes at most 4 KB and each call costs time and money. A data key encrypts gigabytes locally.

## 2. How do S3 and RDS use it?

- **S3**: encrypted by default with SSE-S3. **SSE-KMS** adds key-policy control and CloudTrail logs. Turn on **S3 Bucket Keys** to cut KMS calls sharply.
- **RDS**: set only at creation. Existing DB: snapshot → KMS copy → restore.
- Sharing snapshots across accounts needs a **customer managed key**; AWS managed keys can't be shared.

## 3. Common incidents

- **AccessDenied** with enough IAM: the **key policy** doesn't allow that principal.
- **ThrottlingException**: heavy SSE-KMS reads without Bucket Keys.
- **Key deletion**: a 7–30 day wait, then gone forever; a disabled key makes data unreadable at once.

## Follow-up questions

- **Does key rotation re-encrypt data?** No; KMS keeps old key material to decrypt old data.
- **When encrypt columns in the app?** When data must stay hidden even from people who can read the DB.
- **Trap:** granting `kms:ScheduleKeyDeletion` widely, so one mistaken command locks every backup.
