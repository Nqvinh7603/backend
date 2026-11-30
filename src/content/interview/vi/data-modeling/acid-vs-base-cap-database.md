---
title: "ACID khác BASE thế nào, và eventual consistency trông ra sao trong sản phẩm?"
level: mid
access: pro
order: 720
subtopic: choose-database
tags: [acid, cap, consistency, distributed-db]
posts: [chon-database-sql-nosql-newsql]
related: [sql-vs-nosql-vs-newsql-choice, primary-replica-replication-lag, database-failover-backup-pitr, cap-theorem-in-system-design]
---

## Trả lời ngắn

**ACID** hứa mỗi transaction trọn vẹn, nhất quán, cô lập và bền. **BASE** (Basically Available, Soft state, Eventually consistent) chấp nhận các bản sao **tạm lệch nhau** để luôn phục vụ được và scale ngang. Lúc mạng bị chia, hệ phân tán phải chọn trả lời hay chỉ trả bản mới nhất: đó là **CAP**, chi tiết ở câu [Định lý CAP](/interview/system-design/cap-theorem-in-system-design/).

## 1. ACID và BASE khác nhau thế nào?

| Tiêu chí | ACID | BASE |
|---|---|---|
| Ưu tiên | Đúng và nhất quán | Luôn phục vụ, scale ngang |
| Bản sao | Đồng bộ hoặc một node | Có thể lệch tạm thời |
| Ví dụ | PostgreSQL, MySQL | Cassandra, DynamoDB mặc định |

## 2. Eventual consistency trông ra sao trong sản phẩm?

Ngừng ghi thì mọi bản sao sẽ hội tụ, nhưng **không hứa khi nào**. Biểu hiện:

- Vừa sửa profile, tải lại vẫn thấy bản cũ.
- Số like nhảy lên xuống.
- Hai người cùng mua được món hàng cuối.

Ứng dụng phải tự lo: **read-your-writes**, thao tác **idempotent**, giải quyết xung đột (version, last-write-wins, CRDT), job đối soát.

## 3. PACELC bổ sung gì?

CAP chỉ nói lúc có partition: chọn A hay C, mà C ở đây là linearizability chứ không phải C của ACID. MySQL một node không phân tán nên không nằm trong CAP; thêm replica bất đồng bộ là đã mất C. **PACELC**: lúc bình thường (**E**lse) vẫn phải đổi **L**atency lấy **C**onsistency.

| Hệ | Khi partition | Lúc bình thường |
|---|---|---|
| PostgreSQL + sync replica | C (mất replica đồng bộ thì `COMMIT` treo chờ ack chứ không bị từ chối; thay đổi đã nằm trong WAL của primary) | Ưu tiên C |
| Cassandra/DynamoDB mặc định | A | Ưu tiên L |
| CockroachDB/Spanner | C | Ưu tiên C, trả giá bằng độ trễ đồng thuận |

## Tóm tắt

- ACID: trọn vẹn, nhất quán, cô lập, bền. BASE: sẵn sàng, chấp nhận lệch tạm.
- CAP: khi partition, chọn A hoặc C; C của CAP là linearizability, không phải C của ACID.
- PACELC: lúc bình thường đổi latency lấy consistency.

## Câu hỏi nối tiếp

- **Hệ của bạn chọn CP hay AP?** Trả lời theo từng luồng: thanh toán CP, feed/like AP.
- **Bẫy:** coi consistency là công tắc bật/tắt. Nó là một phổ: linearizable, causal, read-your-writes, eventual.
