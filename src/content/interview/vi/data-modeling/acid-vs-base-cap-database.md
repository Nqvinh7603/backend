---
title: "ACID khác BASE thế nào, CAP nói gì và vì sao \"MySQL là CA\" là cách nói sai?"
level: mid
access: pro
order: 720
subtopic: choose-database
tags: [acid, cap, consistency, distributed-db]
posts: [chon-database-sql-nosql-newsql]
related: [sql-vs-nosql-vs-newsql-choice, primary-replica-replication-lag, database-failover-backup-pitr]
---

## Trả lời ngắn

**ACID** hứa mỗi transaction trọn vẹn, nhất quán, cô lập và bền. **BASE** (Basically Available, Soft state, Eventually consistent) chấp nhận các bản sao **tạm lệch nhau** để luôn phục vụ được và scale ngang. **CAP**: khi mạng bị chia (**P**), hệ phân tán phải chọn **trả lời (A)** hoặc **chỉ trả bản mới nhất (C)**; P không phải tuỳ chọn.

## 1. ACID và BASE khác nhau thế nào?

| Tiêu chí | ACID | BASE |
|---|---|---|
| Ưu tiên | Đúng và nhất quán | Luôn phục vụ, scale ngang |
| Bản sao | Đồng bộ hoặc một node | Có thể lệch tạm thời |
| Ví dụ | PostgreSQL, MySQL | Cassandra, DynamoDB mặc định |

## 2. MySQL một node có nằm trong CAP không?

**Không.** Một node không phân tán nên không có partition để chọn. Thêm **replica bất đồng bộ** thì đọc replica có thể cũ và failover có thể mất ghi: lúc đó đã **không còn C**.

## 3. Eventual consistency trông ra sao trong sản phẩm?

Ngừng ghi thì mọi bản sao sẽ hội tụ, nhưng **không hứa khi nào**. Biểu hiện:

- Vừa sửa profile, tải lại vẫn thấy bản cũ.
- Số like nhảy lên xuống.
- Hai người cùng mua được món hàng cuối.

Ứng dụng phải tự lo: **read-your-writes**, thao tác **idempotent**, giải quyết xung đột (version, last-write-wins, CRDT), job đối soát.

## 4. C trong ACID có giống C trong CAP?

**Không.**

- **ACID-C**: dữ liệu thoả ràng buộc (FK, CHECK, luật nghiệp vụ) sau mỗi transaction.
- **CAP-C**: **linearizability**, mọi lần đọc thấy lần ghi mới nhất như thể chỉ có một bản sao.

## 5. PACELC bổ sung gì?

CAP chỉ nói lúc có partition. **PACELC**: lúc bình thường (**E**lse) vẫn phải đổi **L**atency lấy **C**onsistency.

| Hệ | Khi partition | Lúc bình thường |
|---|---|---|
| PostgreSQL + sync replica | C (mất replica đồng bộ thì `COMMIT` treo chờ ack chứ không bị từ chối; thay đổi đã nằm trong WAL của primary) | Ưu tiên C |
| Cassandra/DynamoDB mặc định | A | Ưu tiên L |
| CockroachDB/Spanner | C | Ưu tiên C, trả giá bằng độ trễ đồng thuận |

## Tóm tắt

- ACID: trọn vẹn, nhất quán, cô lập, bền. BASE: sẵn sàng, chấp nhận lệch tạm.
- CAP: khi partition, chọn A hoặc C; P là bắt buộc.
- C của ACID là ràng buộc; C của CAP là linearizability.
- PACELC: lúc bình thường đổi latency lấy consistency.

## Câu hỏi nối tiếp

- **Hệ của bạn chọn CP hay AP?** Trả lời theo từng luồng: thanh toán CP, feed/like AP.
- **Quorum là gì?** Kiểu Dynamo: `R + W > N` thì đọc chắc thấy ghi mới nhất, ví dụ Cassandra `QUORUM` chậm hơn `ONE`.
- **Bẫy:** "Chọn 2 trong 3" như thể bỏ được P. Trong hệ phân tán, partition chắc chắn xảy ra; consistency cũng là một phổ (linearizable, causal, read-your-writes, eventual), không phải công tắc.
