---
title: "B-tree, LSM-tree và columnar storage khác nhau thế nào, khi nào chọn cái nào?"
level: senior
access: pro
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
---

## Trả lời ngắn

**B-tree** sửa tại chỗ (đọc nhanh, ghi random), **LSM-tree** ghi tuần tự rồi **compaction** (ghi rất nhanh, đọc tốn hơn), **columnar** lưu theo cột (quét phân tích cực nhanh, sửa một dòng chậm).

```mermaid
flowchart TD
  W{"Tải chính là gì?"} -->|"OLTP đọc/ghi lẫn"| B["B-tree<br/>InnoDB, PostgreSQL"]
  W -->|"ghi dồn dập"| L["LSM-tree<br/>RocksDB, Cassandra"]
  W -->|"quét nhiều dòng, ít cột"| C["Columnar<br/>ClickHouse, Parquet"]
```

**3 ý phải nói:**

1. **B-tree**: đọc theo khoá tốt, ghi random I/O; mặc định cho **OLTP**.
2. **LSM**: ghi tuần tự nhanh, trả giá bằng **đọc và compaction**; **columnar** cho phân tích, không cho OLTP.
3. Insert chậm dần: **bớt index**, khoá tăng dần, ghi theo lô; chọn engine theo **tỉ lệ đọc/ghi** và mẫu truy vấn.

## 1. Ba kiểu engine hợp với việc gì?

| Tiêu chí | B-tree | LSM | Columnar |
|---|---|---|---|
| Ghi | Random I/O, sửa tại chỗ | Tuần tự, rất nhanh | Theo lô |
| Đọc một dòng | Nhanh | Có thể xem nhiều tầng | Chậm (rải ở mọi file cột) |
| Quét phân tích | Trung bình | Trung bình | Rất nhanh, nén tốt |
| Hợp với | OLTP | Ghi nhiều, time series | Báo cáo, phân tích |

## 2. Vì sao insert chậm dần trên bảng nhiều index?

Mỗi index là một B+tree; mỗi insert phải tìm đúng lá **trong từng cây**. Index vượt RAM thì mỗi lần tìm là random I/O. **Khoá ngẫu nhiên** (UUIDv4) tệ hơn: chèn giữa cây gây page split, buffer pool kém hiệu quả.

- Bớt index phụ.
- Khoá tăng dần (UUIDv7, Snowflake).
- Insert theo lô, hoặc dùng LSM cho workload chủ yếu ghi.

## 3. "Khuếch đại" (amplification) khác nhau ra sao?

| Loại | B-tree | LSM |
|---|---|---|
| Ghi | Ghi lại cả page cho thay đổi nhỏ | Ghi lại nhiều lần qua compaction, nhưng tuần tự |
| Đọc | Thấp (vài page) | Có thể nhiều tầng; **bloom filter** bỏ qua file không chứa key |
| Dung lượng | Phân mảnh | Bản cũ và tombstone chờ compaction |

## 4. Columnar nhanh nhờ đâu?

- **Chỉ đọc file các cột cần**.
- **Nén rất tốt**: giá trị cùng kiểu đứng cạnh nhau.
- **Xử lý vector hoá**.

Kiến trúc thường gặp: OLTP trên row-store, đẩy sang columnar qua **CDC/Kafka** cho báo cáo.

## Câu hỏi nối tiếp

- **Compaction gây vấn đề gì?** Latency spike, chiếm IO/CPU, tombstone làm đọc chậm.
- **Có LSM cho MySQL không?** MyRocks: cùng SQL nhưng khác engine.
- **Bẫy:** "LSM luôn nhanh hơn." Nó đổi tốc độ ghi lấy chi phí đọc và compaction.

::::deep[Ví dụ: metric 1 triệu thiết bị, 10 giây một điểm, giữ 90 ngày]
100.000 điểm mỗi giây, khoảng 8,6 tỷ điểm mỗi ngày, khoảng 170 GB mỗi ngày chưa nén. Dùng time-series DB (TimescaleDB nếu cần join dữ liệu nghiệp vụ): hypertable chia chunk theo ngày, nén chunk cũ (thường gấp khoảng 10 lần), retention drop chunk sau 90 ngày, continuous aggregate cho dashboard, ghi qua Kafka rồi batch insert. Drop chunk/partition rẻ hơn rất nhiều so với xoá từng dòng.
::::
