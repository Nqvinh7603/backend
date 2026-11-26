---
title: "Khi nào chọn NoSQL hay NewSQL thay vì PostgreSQL/MySQL?"
level: mid
access: pro
order: 1160
tags: [nosql, newsql, database-choice]
posts: [chon-database-sql-nosql-newsql]
related: [acid-vs-base-cap-database, btree-lsm-columnar-storage-engines, partition-vs-sharding]
---

## Trả lời ngắn

Mặc định chọn RDBMS cho dữ liệu nghiệp vụ cần transaction và truy vấn linh hoạt, scale bằng index, replica, partition trước. Chọn NoSQL khi truy vấn chính đã biết trước và đi theo khoá, cần throughput hoặc dung lượng vượt một node, và không cần transaction giữa nhiều bản ghi. Chọn NewSQL (CockroachDB, TiDB, YugabyteDB, Spanner) khi dữ liệu và tải ghi vượt một node mà vẫn cần transaction và SQL — chấp nhận độ trễ ghi cao hơn.

## Giải thích sâu

### Ví dụ

- Tin nhắn chat: luôn đọc theo `channel_id`, ghi rất nhiều, không join → Cassandra/ScyllaDB.
- Đơn hàng + thanh toán: transaction, báo cáo linh hoạt → PostgreSQL.
- Catalog có thuộc tính khác nhau theo loại, đọc cả document → MongoDB hoặc PostgreSQL `jsonb`.

### MongoDB: embed hay reference

Embed khi con thuộc về cha, luôn đọc cùng và có giới hạn (địa chỉ trong user, dòng hàng trong đơn): một lần đọc, cập nhật atomic trong một document. Reference khi con tăng không giới hạn, dùng chung, hoặc đọc/sửa riêng (bình luận của bài viết) — tránh document phình tới giới hạn 16 MB. Thiết kế theo câu truy vấn, không theo chuẩn hoá.

### "3.000 TPS ghi, consistency mạnh"

Hỏi mức tranh chấp trước. Rải trên hàng triệu user: một node RDBMS tốt vẫn có thể gánh, khi vượt thì shard theo user (Vitess/Citus) hoặc NewSQL nếu cần transaction xuyên shard. Dồn vào vài dòng nóng: thêm node không giúp; giảm tranh chấp bằng thiết kế (tách dòng nóng, Redis + Lua làm cổng, xếp hàng).

### Cái giá của NewSQL

Mỗi commit cần đa số replica đồng ý (Raft/Paxos): thêm vài ms trong một vùng, vài chục ms nếu khác vùng; transaction tranh chấp vẫn phải retry; không đủ tính năng của PostgreSQL/MySQL; vận hành nhiều node; OLAP cần thành phần riêng.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ý Senior: nêu access pattern, khối lượng (QPS, GB/năm), yêu cầu consistency và năng lực đội trước khi chọn.
- Polyglot persistence có chi phí: đồng bộ (CDC), vận hành, on-call.
- "Schema-less" vẫn có schema — chỉ là nằm trong code đọc.
- **Hiểu lầm thường gặp:** NoSQL luôn nhanh hơn SQL — nó nhanh cho truy vấn đã được thiết kế sẵn, chậm/không làm được truy vấn ngoài dự tính.
