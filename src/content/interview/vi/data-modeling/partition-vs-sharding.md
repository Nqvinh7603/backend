---
title: "Partition khác sharding thế nào, khi nào thêm replica không đủ và phải shard?"
level: mid
access: free
order: 610
subtopic: partition-sharding
tags: [sharding, partitioning, scaling]
posts: [sharding-chon-shard-key-va-resharding, replication-primary-replica-va-tach-doc-ghi]
related: [shard-key-selection-cross-shard-queries, db-sharding-consistent-hashing-resharding, primary-replica-replication-lag]
quiz:
  question: "Primary đã bão hoà vì lượng ghi. Thêm replica hoặc partition bảng có giải quyết được không?"
  options:
    - "Không: replica chỉ giúp đọc, partition vẫn trên một máy; phải giảm ghi hoặc shard"
    - "Có: mỗi replica nhận một phần lệnh ghi từ ứng dụng"
    - "Có: partition rải các mảnh ra nhiều server nên scale được ghi"
    - "Có: sau khi partition, mỗi partition có một primary riêng"
  answer: 0
  why: "Mọi lệnh ghi vẫn đi qua một primary dù có bao nhiêu replica, và partition chỉ chia bảng trên cùng một server. Muốn scale ghi phải giảm ghi hoặc shard ra nhiều máy."
---

## Trả lời ngắn

**Partition** chia bảng **trên cùng một server** (pruning, `DROP PARTITION` rẻ) nhưng **không scale ghi**; **shard** chia ra **nhiều server**, scale ghi, đổi lại **mất transaction, JOIN và unique toàn cục**.

```mermaid
flowchart TD
  B{"Nghẽn ở đâu?"} -->|"truy vấn chậm"| Q["Sửa query, index"]
  B -->|"đọc nhiều"| R["Cache, replica"]
  B -->|"bảng lớn theo thời gian"| P["Partition"]
  B -->|"ghi vượt một máy"| S["Shard"]
```

**3 ý phải nói:**

1. **Partition**: một máy, pruning, drop rẻ; **không scale ghi**. **Shard**: nhiều máy, scale ghi; mất transaction và JOIN toàn cục.
2. Thứ tự scale: **query, cache, replica, partition, giảm ghi**, rồi mới shard; replica **chỉ giúp đọc**.
3. Chia **hash** là mặc định; **range theo thời gian** dễ dồn ghi vào một mảnh nóng.

## 1. Hai cách khác nhau ở đâu?

| Tiêu chí | Partition | Shard |
|---|---|---|
| Nằm ở | Một server | Nhiều server |
| Tăng khả năng ghi | Không | Có |
| Transaction, JOIN toàn cục | Giữ nguyên | Mất hoặc rất đắt |
| Xoá dữ liệu cũ | `DROP PARTITION` rẻ | Theo từng shard |
| Độ phức tạp vận hành | Thấp | Cao, lâu dài |

## 2. Thứ tự scale hợp lý là gì?

1. **Sửa query/index**: một truy vấn tệ nhân ra năm replica vẫn là năm truy vấn tệ.
2. **Cache** cho đọc lặp lại.
3. **Replica** cho đọc; **kho phân tích** (columnar qua CDC) cho báo cáo nặng.
4. **Partition** cho bảng lớn theo thời gian.
5. **Giảm ghi**: batch, đẩy việc không gấp qua hàng đợi, tách bảng ghi nóng.
6. **Sharding**: khi ghi hoặc dung lượng vượt một máy.

Replica **chỉ giúp đọc**, vì mỗi replica vẫn phát lại mọi lệnh ghi.

## 3. Chia theo range hay hash?

- **Hash**: chia đều dung lượng và tải; mặc định nên chọn; mất truy vấn khoảng xuyên key.
- **Range**: hợp khi truy vấn khoảng là chính; range theo thời gian **gần như luôn nóng ở khoảng mới nhất**.
- **Kết hợp**: hash theo thực thể (user, channel), trong shard sắp theo thời gian.

```sql
CREATE TABLE event (id bigint, created_at timestamptz, ...) PARTITION BY RANGE (created_at);
CREATE TABLE event_2026_11 PARTITION OF event
  FOR VALUES FROM ('2026-11-01') TO ('2026-12-01');
```

## Câu hỏi nối tiếp

- **Partition PostgreSQL có giới hạn gì?** Unique/PK phải chứa partition key; truy vấn không có partition key quét mọi partition.
- **Biện minh việc shard thế nào?** Nêu ngưỡng cụ thể: TB dữ liệu, TPS ghi, thời gian backup/restore. Công cụ: Vitess, Citus, hoặc NewSQL.
- **Vertical partitioning là gì?** Chia **theo cột**: tách cột lớn, ít đọc (`bio`, `avatar`, JSON chi tiết) sang bảng riêng cùng khoá chính, để bảng chính gọn và nằm vừa bộ nhớ. Partition/shard ở trên là **theo dòng** (horizontal).
- **Bẫy:** "Partition giúp scale ghi." Mọi partition vẫn nằm trên một máy.

::::deep[Ba cách quyết định một dòng nằm ở shard nào]
| Cách | Ví dụ | Được | Mất |
|---|---|---|---|
| Range | `user_id` 1–1M ở shard 1, 1M–2M ở shard 2 | Truy vấn khoảng dễ | Dễ lệch tải, shard mới nhất nóng |
| Hash | `hash(user_id) % N` | Chia đều | `% N` đổi N là phải di chuyển gần hết dữ liệu; dùng consistent hashing hoặc số slot cố định |
| Directory (bảng tra) | Bảng `tenant → shard` | Linh hoạt, chuyển từng tenant được | Bảng tra phải nhanh, sẵn sàng cao, thêm một bước mỗi request |

Ba khó khăn lớn nhất của sharding giữ nguyên dù chọn cách nào: **JOIN xuyên shard**, **transaction xuyên shard**, và **resharding** khi một shard đầy.
::::
