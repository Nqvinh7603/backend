---
status: hidden
title: "Design a file storage service like Dropbox: chunking, deduplication and syncing many devices?"
level: senior
access: pro
order: 640
subtopic: deep-designs
tags: [file-storage, chunking, dedup, sync, presigned-url]
related: [s3-direct-upload-presigned-put-flow, s3-multipart-upload-presigned-parts, design-chat-system-discord]
quiz:
  question: "A user edits one line in a 200 MB file. Which design uploads only a few MB?"
  options:
    - "Gzip the file before uploading the whole thing"
    - "Split the file into 4 MB chunks named by hash; upload only new hashes"
    - "Upload the whole file, but through a CDN for speed"
    - "Store the file as a DB BLOB to overwrite single bytes"
  answer: 1
  why: "Chunk the file and name each chunk by its content hash: unchanged chunks already exist on the server and are skipped, so only edited chunks upload. Compression or a CDN still sends all 200 MB."
  wrong:
    - "Compression only shrinks the file somewhat; the whole file is still sent again for a one-line change."
    - "A CDN speeds up downloads from the edge. The upload still carries all 200 MB."
    - "Writing a BLOB still needs the client to send the whole file, and large files bloat the DB and slow backups."
---

## Short answer

Split files into **4 MB chunks** named by their **content hash**. Chunks live in S3, **metadata** (which chunks make a file, which version) lives in the DB.

```mermaid
flowchart TD
  C["Client chunks, hashes"] -->|"hash list"| M["Metadata service"]
  M -->|"missing chunks, presigned URLs"| C
  C -->|"PUT missing chunks"| S["S3: stores chunks"]
  M --> N["Notify other devices"]
```

**3 points to say:**

1. Hash-named chunks: upload only changes, dedup for free.
2. Bytes go straight to S3; servers hold only metadata.
3. On a conflict, keep both copies.

## 1. Why chunk?

Like moving house with numbered boxes: change one item and you carry back one box. Chunks with the same hash (same content, even from other users) are stored once: **dedup** (deduplication).

## 2. The upload flow?

1. The client sends its list of chunk hashes; the server returns those it lacks.
2. The client uploads missing chunks to S3 with a **presigned URL** (a pre-signed link that expires in minutes).
3. The client commits: a new `file_version` points to the chunk list.

## 3. Sync and conflicts?

| Situation | How |
| --- | --- |
| Other devices must know | long polling or WebSocket says "new version" |
| Two devices edit one version | conditional write `version = ?`; the loser saves a "conflicted copy" |
| Offline | the client queues changes and sends them later |

## Follow-up questions

- **When are chunks deleted?** Reference counting; chunks no version points to are cleaned up after a few days.
- **Insert 1 byte at the start?** With fixed-size chunks every later chunk shifts and its hash changes; cut chunks by content (rolling hash).
- **A 10 GB file?** Multipart upload, resuming from the unfinished chunk.
- **Trap:** "Stream files through the app server." It wastes bandwidth and threads; let the client talk to S3 directly.
