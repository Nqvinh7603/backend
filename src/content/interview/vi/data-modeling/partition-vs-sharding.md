---
title: "Partition khác sharding thế nào, khi nào thêm replica không đủ và phải shard?"
level: mid
access: free
order: 1170
tags: [sharding, partitioning, scaling]
posts: [sharding-chon-shard-key-va-resharding, replication-primary-replica-va-tach-doc-ghi]
related: [shard-key-selection-cross-shard-queries, db-sharding-consistent-hashing-resharding, primary-replica-replication-lag]
---

## Trả lời ngắn

Partition chia một bảng thành nhiều mảnh trên cùng một server: đọc ít hơn nhờ partition pruning, xoá dữ liệu cũ rẻ bằng `DROP PARTITION`, nhưng không tăng khả năng ghi vượt một máy. Shard chia dữ liệu ra nhiều server: tăng khả năng ghi và dung lượng, đổi lại mất transaction, JOIN và unique toàn cục. Chỉ shard khi đã hết cách khác: thêm replica chỉ giúp đọc, vì mỗi replica vẫn phát lại mọi lệnh ghi.

## Giải thích sâu

### Thứ tự scale hợp lý

1. Query/index: một truy vấn tệ nhân bản ra năm replica vẫn là năm truy vấn tệ.
2. Cache cho đọc lặp lại nhiều.
3. Replica cho đọc; kho phân tích (columnar qua CDC) cho báo cáo nặng.
4. Partition cho bảng lớn theo thời gian (log, event, đơn hàng cũ).
5. Giảm ghi: batch, đẩy việc không gấp qua hàng đợi, tách bảng ghi nóng sang kho phù hợp.
6. Sharding — khi ghi hoặc dung lượng vượt một máy.

### Range hay hash

- **Hash**: chia đều dung lượng và tải, mặc định nên chọn; mất truy vấn khoảng xuyên key.
- **Range**: hợp khi truy vấn khoảng là chính và tải đều trên các khoảng; range theo thời gian gần như luôn tạo điểm nóng ở khoảng mới nhất.
- Kết hợp phổ biến: hash theo thực thể (user, channel), trong shard sắp theo thời gian.

```sql
CREATE TABLE event (id bigint, created_at timestamptz, ...)
  PARTITION BY RANGE (created_at);
CREATE TABLE event_2026_11 PARTITION OF event
  FOR VALUES FROM ('2026-11-01') TO ('2026-12-01');
```

## Mẹo trả lời / Câu hỏi nối tiếp

- Partition trong PostgreSQL: unique/PK phải chứa cột partition key; query không có partition key quét mọi partition.
- Ý Senior: shard là quyết định một chiều, tốn công vận hành lâu dài; nêu ngưỡng cụ thể (TB dữ liệu, TPS ghi, thời gian backup/restore) để biện minh.
- Công cụ: Vitess (MySQL), Citus (PostgreSQL), hoặc chuyển sang NewSQL.
- **Hiểu lầm thường gặp:** partition giúp scale ghi — tất cả partition vẫn nằm trên một máy.
