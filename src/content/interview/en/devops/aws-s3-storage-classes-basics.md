---
status: hidden
title: "What is S3? How do you choose a storage class, and is S3 strongly consistent?"
level: junior
access: pro
order: 1260
subtopic: aws
tags: [aws, s3, storage]
related: [docker-volumes-bind-mounts]
quiz:
  question: "Old logs are rarely read but must be kept for 7 years for audits, and waiting a few hours to retrieve them is fine. What do you do?"
  options:
    - "A lifecycle rule moves objects to Glacier after a few months"
    - "Leave them in S3 Standard so they stay fast"
    - "Mount the bucket as a disk and compress by hand each month"
    - "Move them to RDS so they can be queried with SQL"
  answer: 0
  why: "A lifecycle rule moves rarely read objects to a cheap tier such as Glacier by itself. Standard costs much more for data that just sits, S3 is not a disk, and RDS is not a place for large log files."
  wrong:
    - "It works, but you pay the highest storage price for 7 years on data almost nobody reads."
    - "S3 is object storage, not a disk; monthly manual compression gets forgotten and the data still sits in Standard."
    - "RDS bills for an always-on instance plus disk, far too much for large logs that are rarely queried."
---

## Short answer

S3 stores files on AWS and bills by the space you use. Each file is an object inside a bucket, fetched by its key.

```mermaid
flowchart LR
  A["App"] -->|"PutObject / GetObject"| B["Bucket"]
  B --> K["key: invoices/2026/a.pdf"]
```

**3 points to say:**

1. It stores files, images and backups; it is not a disk or a database.
2. Pick the storage class by how often you read.
3. Write then read sees the new data: strongly consistent since 2020.

## 1. Storing a file with PutObject and an object key

The app generates an invoice and calls `PutObject` with the key `invoices/2026/a.pdf`. The key is just a string. The `2026` "folder" in the console is drawn from the first part of the key, called the prefix.

Once the write succeeds, a `GetObject` right after it sees the new version, even if you just overwrote the file. Changing one byte still means writing the whole object again, so turn on versioning if you may need the old copy. Large files go up as multipart uploads: at most 10,000 parts of 5 GiB, which makes 48.8 TiB per object.

## 2. Moving old objects to cheaper classes with lifecycle rules

| Class | Use when |
|---|---|
| Standard | read often |
| Standard-IA | read rarely, needed instantly, retrieval fee |
| Glacier | long-term archive: Instant Retrieval is immediate, Flexible Retrieval takes minutes to hours, Deep Archive 12 to 48 hours |
| Intelligent-Tiering | unknown pattern, S3 moves data between tiers |

A lifecycle rule changes the class or deletes the object after N days. Every object moved costs a fee, and the cheaper classes bill a minimum of 30 days (IA), 90 or 180 days (Glacier). Millions of small files can end up costing more than leaving them in Standard, which is why lifecycle now skips objects under 128 KB by default.

## Follow-up questions

- **Can two buckets share a name?** Not in the shared global namespace, where names are unique across accounts. In your account's regional namespace the name carries a suffix, so nobody else can take it.
- **How durable is it?** Data is stored across multiple AZs, designed for 11 nines of durability.
- **Trap:** Appending log lines to one object rewrites the whole file for every line. Batch the lines into files, then upload those.
