---
title: "B-tree, LSM-tree và columnar storage khác nhau thế nào, khi nào chọn cái nào?"
level: senior
access: pro
order: 1240
tags: [storage-engine, lsm-tree, b-tree, columnar]
posts: [chon-database-sql-nosql-newsql]
related: [sql-vs-nosql-vs-newsql-choice, atomic-counters-and-aggregated-metrics]
---

## Trả lời ngắn

B-tree (InnoDB, PostgreSQL) sửa tại chỗ trên page: đọc theo khoá nhanh, nhưng ghi là random I/O. LSM-tree (RocksDB, Cassandra, ScyllaDB) ghi tuần tự vào WAL + memtable rồi flush thành file bất biến và gộp nền (compaction): ghi rất nhanh, đổi lại đọc và compaction tốn hơn. Columnar (ClickHouse, BigQuery, Parquet) lưu theo cột: quét nhiều dòng ít cột cực nhanh, nhưng đọc/sửa một dòng đầy đủ thì chậm — dùng cho phân tích, không cho OLTP.

## Giải thích sâu

### Vì sao insert chậm dần trên bảng nhiều index

Mỗi index là một B+tree; mỗi insert phải tìm đúng trang lá trong từng cây. Khi index vượt RAM, mỗi lần tìm là random I/O. Khoá ngẫu nhiên (UUIDv4) làm tệ hơn vì chèn vào giữa cây gây page split và buffer pool kém hiệu quả. Giảm: bớt index phụ, khoá tăng dần (UUIDv7, Snowflake), insert theo lô, hoặc dùng LSM cho workload chủ yếu ghi.

### Khuếch đại

| | B-tree | LSM |
|---|---|---|
| Write amplification | ghi lại cả page cho thay đổi nhỏ | ghi lại dữ liệu nhiều lần qua compaction, nhưng tuần tự |
| Read amplification | thấp (vài page) | có thể xem nhiều tầng; bloom filter bỏ qua file không chứa key |
| Space | fragmentation | bản cũ/tombstone chờ compaction |

### Columnar

Chỉ đọc file các cột cần, nén rất tốt (giá trị cùng kiểu đứng cạnh nhau), xử lý vector hoá. Một dòng nằm rải ở mọi file cột nên point lookup và update đắt. Kiến trúc thường gặp: OLTP trên row-store, đẩy sang columnar qua CDC/Kafka cho báo cáo.

### Ví dụ: metric 1 triệu thiết bị, 10 giây/điểm, giữ 90 ngày

100K điểm/s, ~8,6 tỷ điểm/ngày, ~170 GB/ngày chưa nén. Time-series DB (TimescaleDB nếu cần join dữ liệu nghiệp vụ): hypertable chunk theo ngày, nén chunk cũ (thường ×10), retention drop chunk sau 90 ngày, continuous aggregate cho dashboard, ghi qua Kafka rồi batch insert.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Compaction gây vấn đề gì?" — latency spike, chiếm IO/CPU, tombstone làm đọc chậm.
- Ý Senior: chọn engine theo tỉ lệ đọc/ghi, mẫu truy vấn và chiến lược xoá dữ liệu (drop partition rẻ hơn delete từng dòng).
- MyRocks là LSM cho MySQL — ví dụ cùng SQL nhưng khác engine.
- **Hiểu lầm thường gặp:** LSM luôn nhanh hơn — nó đổi tốc độ ghi lấy chi phí đọc và compaction.
