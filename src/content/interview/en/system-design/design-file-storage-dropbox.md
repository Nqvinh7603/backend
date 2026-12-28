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

The client splits a file into 4 MB chunks named by content hash. Chunks live in S3, while the DB keeps the metadata: which chunks make up a file and which version it is on.

```mermaid
flowchart TD
  C["Client chunks, hashes"] -->|"hash list"| M["Metadata service"]
  M -->|"missing chunks, presigned URLs"| C
  C -->|"PUT missing chunks"| S["S3: stores chunks"]
  M --> N["Notify other devices"]
```

**3 points to say:**

1. Upload only changed chunks, store nothing twice.
2. Bytes go straight to S3.
3. On a conflict, keep both copies.

## 1. 4 MB chunks mean only the edited part is uploaded

A 200 MB file splits into 50 chunks. Replace a line with one of the same length and only one chunk gets a new hash, so the client sends 4 MB instead of the whole file.

Chunks with the same hash, even from other users, are stored once. This is called deduplication, or dedup.

## 2. Uploading missing chunks to S3 with presigned URLs

1. The client sends its list of hashes; the server returns the ones it doesn't have.
2. The client uploads those chunks to S3 through presigned URLs (links signed in advance that expire within minutes).
3. The client reports that it is done; the server creates a new `file_version` pointing at the chunk list.

A 10 GB file has 2,560 chunks. If the network drops during step 2, the client resends the hash list and continues with the missing ones.

## 3. Syncing devices and handling two edits of one version

When a new version exists, the server tells the other devices over WebSocket or long polling. An offline device queues its changes and sends them later.

Suppose a laptop and a phone both edit version 5. The server writes with the condition `version = 5`, so the first to arrive creates version 6 and the second is rejected. The second device saves its file as a "conflicted copy" for the user to merge.

## Follow-up questions

- **When are chunks deleted?** Once no version points to them; wait a few days, then clean up.
- **What if one byte is inserted at the start?** Fixed-size chunks all shift and every hash changes. Cutting by content (a rolling hash) changes only the first few.
- **Trap:** Streaming files through the app server ties up its bandwidth and connections.
