---
title: "B-tree, LSM-tree và columnar storage khác nhau thế nào, khi nào chọn cái nào?"
level: senior
access: pro_only
order: 730
subtopic: choose-database
tags: [storage-engine, lsm-tree, b-tree, columnar]
posts: [chon-database-sql-nosql-newsql]
related: [sql-vs-nosql-vs-newsql-choice, atomic-counters-and-aggregated-metrics]
quiz:
  question: "Hệ thống ghi metric hàng trăm nghìn dòng mỗi giây, đọc ít và chủ yếu theo khoá. Storage engine nào hợp nhất?"
  options:
    - "B-tree, vì sửa tại chỗ nên ghi random nhanh nhất"
    - "LSM-tree: ghi tuần tự rất nhanh, đổi lại đọc tốn hơn và cần compaction"
    - "Columnar, vì lưu theo cột nên insert từng dòng nhanh nhất"
    - "LSM-tree, và nó đọc theo khoá nhanh hơn B-tree vì không cần compaction"
  answer: 1
  why: "LSM gom ghi vào bộ nhớ rồi xả tuần tự, hợp tải ghi rất nặng; cái giá là đọc phải xem nhiều file và chạy compaction. B-tree ghi random I/O, columnar thì sửa từng dòng chậm."
  wrong:
    - "Sửa tại chỗ nghĩa là mỗi lần ghi phải tìm đúng page và ghi random I/O, chậm khi tải ghi rất nặng."
    - "Columnar hợp quét phân tích; insert từng dòng phải chạm vào mọi cột lưu tách nhau nên chậm."
    - "LSM vẫn cần compaction, và đọc theo khoá có thể phải xem nhiều file nên thường tốn hơn B-tree."
---

## Trả lời ngắn

B-tree sửa tại chỗ, đọc nhanh, ghi random. LSM-tree ghi tuần tự rồi gộp file sau, ghi rất nhanh nhưng đọc tốn hơn. Columnar lưu theo cột, quét phân tích rất nhanh.

```mermaid
flowchart TD
  W{"Tải chính là gì?"} -->|"OLTP đọc/ghi lẫn"| B["B-tree<br/>InnoDB, PostgreSQL"]
  W -->|"ghi dồn dập"| L["LSM-tree<br/>RocksDB, Cassandra"]
  W -->|"quét nhiều dòng, ít cột"| C["Columnar<br/>ClickHouse, Parquet"]
```

**3 ý phải nói:**

1. B-tree là mặc định cho OLTP.
2. LSM ghi nhanh, trả giá ở đọc.
3. Columnar cho báo cáo, không cho OLTP.

## 1. Cách B-tree, LSM-tree và columnar ghi dữ liệu

B-tree tìm đúng page chứa khoá rồi sửa trong page đó. Đọc theo khoá chỉ đi một đường từ gốc xuống lá, nên đây là mặc định cho OLTP.

LSM-tree ghi log, giữ dòng mới trong bộ nhớ, gom đủ thì xả xuống một file đã sắp xếp. Đĩa chỉ ghi tuần tự, hợp với hàng trăm nghìn metric mỗi giây.

Columnar cất mỗi cột một chỗ. Bảng 50 cột, tính trung bình một cột thì chỉ đọc cột đó, nhưng chèn một dòng phải chạm cả 50. Dùng cho báo cáo và nạp theo lô.

## 2. Nhiều index phụ làm insert chậm

Bảng có năm index phụ thì mỗi insert phải chèn vào cả năm cây. Khi các cây lớn hơn RAM, nhiều lần chèn phải chờ đọc đĩa. Khoá UUIDv4 còn nặng hơn vì rơi ngẫu nhiên khắp cây. Bỏ index thừa trước, rồi đổi sang khoá tăng dần như UUIDv7 và insert theo lô.

## 3. Chi phí đọc và compaction của LSM-tree

Một key có thể nằm ở nhiều file nên đọc phải tìm qua từng file; bloom filter giúp bỏ qua file không chứa key. Compaction gộp file ở nền, có lúc chiếm IO làm độ trễ tăng vọt. Xoá chỉ ghi thêm dấu xoá (tombstone), chưa gộp thì đọc vẫn phải lướt qua.

## Câu hỏi nối tiếp

- **Kiến trúc hay gặp?** OLTP trên B-tree, đẩy sang columnar qua CDC và Kafka để làm báo cáo.
- **MySQL có LSM không?** Có, MyRocks.
- **Bẫy:** App chủ yếu đọc mà chuyển sang LSM vì nghe nói nhanh thì chỉ nhận về phần đọc tốn hơn và compaction.
