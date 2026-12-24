---
title: "Partition khác sharding thế nào, khi nào thêm replica không đủ và phải shard?"
level: mid
access: pro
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
  wrong:
    - "Replica chỉ phát lại log từ primary và phục vụ đọc; mọi lệnh ghi vẫn đi qua một primary."
    - "Partition chia bảng ngay trên cùng một server. Rải dữ liệu ra nhiều server là sharding."
    - "Mọi partition vẫn thuộc một instance, chung CPU, đĩa và log ghi; không có primary riêng cho từng partition."
---

## Trả lời ngắn

**Partition** chia bảng **trên cùng một server**: lọc nhanh hơn, xoá dữ liệu cũ rẻ, nhưng **không tăng sức ghi**. **Shard** chia ra **nhiều server**: tăng sức ghi, đổi lại mất transaction và JOIN chung.

```mermaid
flowchart TD
  B{"Nghẽn ở đâu?"} -->|"truy vấn chậm"| Q["Sửa query, index"]
  B -->|"đọc nhiều"| R["Cache, replica"]
  B -->|"bảng lớn theo thời gian"| P["Partition"]
  B -->|"ghi vượt một máy"| S["Shard"]
```

**3 ý phải nói:**

1. Partition một máy, shard nhiều máy.
2. Replica chỉ giúp đọc.
3. Shard là bước cuối cùng.

## 1. Hai cách khác nhau ở đâu?

Giống chia hồ sơ: partition là chia thành nhiều ngăn trong cùng một tủ; shard là chia ra nhiều tủ ở nhiều phòng, mỗi phòng một người ghi.

| Tiêu chí | Partition | Shard |
|---|---|---|
| Nằm ở | một server | nhiều server |
| Tăng sức ghi | không | có |
| Transaction, JOIN chung | giữ nguyên | mất hoặc rất đắt |
| Xoá dữ liệu cũ | `DROP PARTITION` rẻ | theo từng shard |

## 2. Thứ tự scale hợp lý là gì?

1. Sửa query và index.
2. Cache cho đọc lặp lại.
3. Replica cho đọc; kho phân tích cho báo cáo nặng.
4. Partition cho bảng lớn theo thời gian.
5. Giảm ghi: gom lô, đẩy việc không gấp qua hàng đợi.
6. Shard khi ghi hoặc dung lượng vượt một máy.

Replica **không giúp ghi**: nó vẫn phát lại mọi lệnh ghi.

## 3. Chia theo khoảng hay theo hash?

- **Hash**: chia đều tải; nên là mặc định.
- **Khoảng theo thời gian**: hợp để xoá dữ liệu cũ, nhưng mọi lệnh ghi dồn vào mảnh mới nhất.

## Câu hỏi nối tiếp

- **Partition PostgreSQL có giới hạn gì?** Primary key và unique phải chứa cột partition; truy vấn thiếu cột đó quét mọi partition.
- **Biện minh việc shard thế nào?** Nêu ngưỡng cụ thể: TB dữ liệu, số lệnh ghi mỗi giây, thời gian restore.
- **Bẫy:** "Partition giúp scale ghi." Mọi partition vẫn nằm trên một máy.
