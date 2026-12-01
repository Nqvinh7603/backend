---
title: "Khi nào chọn NoSQL hay NewSQL thay vì PostgreSQL/MySQL?"
level: mid
access: pro
order: 710
subtopic: choose-database
tags: [nosql, newsql, database-choice]
posts: [chon-database-sql-nosql-newsql]
related: [acid-vs-base-cap-database, btree-lsm-columnar-storage-engines, partition-vs-sharding]
quiz:
  question: "Hệ thống thanh toán cần SQL và transaction nhiều bản ghi, nhưng dữ liệu và lượng ghi đã vượt một node. Chọn gì?"
  options:
    - "NewSQL: SQL và transaction phân tán, đổi lại độ trễ ghi cao hơn"
    - "NoSQL key-value, vì nó có transaction nhiều bản ghi như RDBMS"
    - "Document store, vì nó giữ JOIN và transaction giống hệt RDBMS"
    - "Thêm replica cho RDBMS, vì replica chia đều được lượng ghi"
  answer: 0
  why: "NewSQL dành cho đúng trường hợp vượt một node mà vẫn cần SQL và transaction, trả giá bằng độ trễ ghi do phải đồng thuận. NoSQL hợp truy vấn theo khoá, không cần transaction nhiều bản ghi."
---

## Trả lời ngắn

**Mặc định RDBMS** cho dữ liệu nghiệp vụ; **NoSQL** khi truy vấn **đi theo khoá đã biết** và cần vượt một node; **NewSQL** khi vượt một node mà **vẫn cần transaction và SQL**.

```mermaid
flowchart TD
  A{"Vượt một node<br/>sau khi đã scale?"} -->|"chưa"| R["PostgreSQL / MySQL"]
  A -->|"rồi"| B{"Cần transaction<br/>nhiều bản ghi + SQL?"}
  B -->|"có"| N["NewSQL<br/>CockroachDB, TiDB, Spanner"]
  B -->|"không, truy vấn theo khoá"| S["NoSQL<br/>Cassandra, DynamoDB"]
```

**3 ý phải nói:**

1. **RDBMS mặc định**; scale theo bậc (index, replica, partition) trước khi đổi.
2. **NoSQL** cho truy vấn theo khoá đã biết, không cần transaction nhiều bản ghi; **NewSQL** cho SQL + transaction vượt một node, **trả bằng độ trễ ghi**.
3. Hỏi **mức tranh chấp** trước khi chọn theo TPS.

## 1. Chọn theo ví dụ thế nào?

| Dữ liệu | Đặc điểm | Chọn |
|---|---|---|
| Tin nhắn chat | Luôn đọc theo `channel_id`, ghi rất nhiều, không join | Cassandra/ScyllaDB |
| Đơn hàng + thanh toán | Transaction, báo cáo linh hoạt | PostgreSQL |
| Catalog thuộc tính khác nhau theo loại | Đọc cả document | MongoDB hoặc PostgreSQL `jsonb` |

NoSQL không phải một loại mà là nhiều mô hình:

| Mô hình | Ví dụ | Hợp với |
|---|---|---|
| Key-value | Redis, DynamoDB | Session, OTP, cache, bộ đếm có TTL |
| Document | MongoDB | Dữ liệu đọc nguyên khối, cấu trúc thay đổi |
| Wide-column | Cassandra, ScyllaDB | Ghi rất nhiều, đọc theo partition key |
| Graph | Neo4j | Quan hệ nhiều tầng: gợi ý bạn bè, phát hiện gian lận |

## 2. MongoDB embed hay reference?

- **Embed** khi con thuộc về cha, luôn đọc cùng, **có giới hạn** (địa chỉ trong user, dòng hàng trong đơn): một lần đọc, cập nhật atomic trong một document.
- **Reference** khi con **tăng không giới hạn**, dùng chung, hoặc đọc/sửa riêng (bình luận của bài viết): tránh document chạm giới hạn **16 MB**.

Thiết kế **theo câu truy vấn**, không theo chuẩn hoá.

## 3. "3.000 TPS ghi, consistency mạnh" thì chọn gì?

**Hỏi mức tranh chấp trước.**

- **Rải trên hàng triệu user**: một node RDBMS tốt vẫn có thể gánh; vượt thì shard theo user (Vitess/Citus), hoặc NewSQL nếu cần transaction xuyên shard.
- **Dồn vào vài dòng nóng**: thêm node không giúp. Giảm tranh chấp bằng thiết kế: tách dòng nóng, Redis + Lua làm cổng, xếp hàng.

## 4. NewSQL tốn gì?

- Mỗi commit cần **đa số replica đồng ý** (Raft/Paxos): thêm vài ms trong một vùng, vài chục ms nếu khác vùng.
- Transaction tranh chấp **vẫn phải retry**.
- Thiếu một số tính năng của PostgreSQL/MySQL; vận hành nhiều node; OLAP cần thành phần riêng.

## Câu hỏi nối tiếp

- **Trước khi chọn cần nêu gì?** Access pattern, khối lượng (QPS, GB/năm), yêu cầu consistency, năng lực đội.
- **Dùng nhiều loại DB có tốn gì?** Polyglot persistence tốn đồng bộ (CDC), vận hành, on-call. "Schema-less" vẫn có schema, chỉ là nằm trong code đọc.
- **Bẫy:** "NoSQL luôn nhanh hơn SQL." Nó nhanh cho truy vấn đã thiết kế sẵn, chậm hoặc không làm được truy vấn ngoài dự tính.

::::deep[So "SQL với NoSQL" thế nào cho có nghĩa]
Vì bốn mô hình trên khác hẳn nhau, so "SQL với NoSQL" chung chung ít có ý nghĩa, phải so PostgreSQL với **nhóm cụ thể** cho **truy vấn cụ thể**. Hệ thống thật thường dùng vài loại cùng lúc (polyglot persistence): PostgreSQL cho đơn hàng, Redis cho cache, Elasticsearch cho tìm kiếm.
::::
