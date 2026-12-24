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

**B-tree** sửa tại chỗ: đọc nhanh, ghi random. **LSM-tree** ghi tuần tự rồi gộp file (compaction): ghi rất nhanh, đọc tốn hơn. **Columnar** lưu theo cột: quét phân tích cực nhanh.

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

## 1. Ba kiểu khác nhau thế nào?

Giống ba cách ghi sổ: B-tree là sổ có mục lục, sửa đúng trang; LSM là ghi nối vào cuối sổ rồi định kỳ chép lại cho gọn; columnar là mỗi cột một cuốn riêng, cộng cả cột rất nhanh.

| Tiêu chí | B-tree | LSM | Columnar |
|---|---|---|---|
| Ghi | random, sửa tại chỗ | tuần tự, rất nhanh | theo lô |
| Đọc một dòng | nhanh | có thể xem nhiều file | chậm |
| Quét phân tích | trung bình | trung bình | rất nhanh, nén tốt |
| Hợp với | OLTP | ghi nhiều, metric | báo cáo |

## 2. Vì sao insert chậm dần trên bảng nhiều index?

Mỗi index là một cây; mỗi insert phải chèn vào **từng cây**. Index vượt RAM thì mỗi lần chèn là đọc đĩa ngẫu nhiên. Khoá ngẫu nhiên (UUIDv4) còn tệ hơn vì chèn giữa cây.
- Bớt index phụ.
- Dùng khoá tăng dần (UUIDv7).
- Insert theo lô.

## 3. LSM trả giá ở đâu?

- Đọc có thể phải xem nhiều file; **bloom filter** giúp bỏ qua file không chứa key.
- **Compaction** chiếm IO/CPU, có lúc làm độ trễ tăng vọt.
- Bản ghi xoá để lại "tombstone", chưa compaction thì đọc chậm.

## Câu hỏi nối tiếp

- **Kiến trúc hay gặp?** OLTP trên B-tree, đẩy sang columnar qua CDC/Kafka cho báo cáo.
- **MySQL có LSM không?** MyRocks: vẫn SQL nhưng engine khác.
- **Bẫy:** "LSM luôn nhanh hơn." Nó đổi tốc độ ghi lấy chi phí đọc và compaction.
