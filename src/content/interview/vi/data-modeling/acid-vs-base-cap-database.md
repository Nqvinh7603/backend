---
title: "ACID khác BASE thế nào, CAP nói gì và vì sao \"MySQL là CA\" là cách nói sai?"
level: senior
access: pro
order: 1230
tags: [acid, cap, consistency, distributed-db]
posts: [chon-database-sql-nosql-newsql]
related: [sql-vs-nosql-vs-newsql-choice, primary-replica-replication-lag, database-failover-backup-pitr]
---

## Trả lời ngắn

ACID hứa mỗi transaction trọn vẹn, nhất quán, cô lập và bền. BASE (Basically Available, Soft state, Eventually consistent) chấp nhận các bản sao tạm lệch nhau để luôn phục vụ được và scale ngang. CAP nói: khi mạng bị chia (P), hệ phân tán phải chọn trả lời (A) hoặc chỉ trả lời bản mới nhất (C); P không phải tuỳ chọn. MySQL một node không phân tán nên không nằm trong tam giác; có replica bất đồng bộ thì đọc replica có thể cũ và failover có thể mất ghi — tức đã không còn C.

## Giải thích sâu

### Eventual consistency trong thực tế

Nếu ngừng ghi, mọi bản sao sẽ hội tụ — nhưng không hứa khi nào. Biểu hiện: vừa sửa profile, tải lại vẫn thấy bản cũ; số like nhảy lên xuống; hai người cùng mua được món hàng cuối. Ứng dụng phải tự lo: read-your-writes, thao tác idempotent, giải quyết xung đột (version, last-write-wins, CRDT) và job đối soát.

### C trong ACID khác C trong CAP

- ACID-C: dữ liệu thoả ràng buộc (FK, CHECK, quy tắc nghiệp vụ) sau mỗi transaction.
- CAP-C: linearizability — mọi lần đọc thấy lần ghi mới nhất như thể chỉ có một bản sao.

### PACELC

CAP chỉ nói về lúc có partition. PACELC bổ sung: **E**lse (lúc bình thường) vẫn phải đổi **L**atency lấy **C**onsistency. Ví dụ: Cassandra với `QUORUM` đọc/ghi (R + W > N) đạt đọc mới nhất nhưng chậm hơn `ONE`; Spanner/CockroachDB chọn C, trả giá bằng độ trễ đồng thuận.

| Hệ | Khi partition | Lúc bình thường |
|---|---|---|
| PostgreSQL + sync replica | C (từ chối ghi nếu mất replica đồng bộ) | ưu tiên C |
| Cassandra/DynamoDB mặc định | A | ưu tiên L |
| CockroachDB/Spanner | C | ưu tiên C |

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Hệ của bạn chọn CP hay AP?" — trả lời theo từng luồng: thanh toán CP, feed/like AP.
- Ý Senior: consistency là phổ (linearizable, sequential, causal, read-your-writes, eventual), không phải công tắc.
- Nêu quorum `R + W > N` khi bàn Dynamo-style.
- **Hiểu lầm thường gặp:** "chọn 2 trong 3" như thể có thể bỏ P — trong hệ phân tán, partition chắc chắn xảy ra.
