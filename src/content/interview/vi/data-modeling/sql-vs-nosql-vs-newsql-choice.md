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
  wrong:
    - "Key-value store thường bỏ transaction nhiều bản ghi để đổi lấy scale; nó hợp đọc ghi theo từng khoá."
    - "Document store không JOIN như RDBMS; nó hợp dữ liệu gói trọn trong một document, đọc ghi theo khoá."
    - "Replica chỉ chia tải đọc. Mọi lệnh ghi vẫn đi qua một primary rồi mới được chép sang."
---

## Trả lời ngắn

**Mặc định dùng RDBMS** (PostgreSQL, MySQL) cho dữ liệu nghiệp vụ. **NoSQL** khi truy vấn **đi theo khoá đã biết** và cần vượt một máy. **NewSQL** khi vượt một máy mà **vẫn cần transaction và SQL**.

```mermaid
flowchart TD
  A{"Vượt một node<br/>sau khi đã scale?"} -->|"chưa"| R["PostgreSQL / MySQL"]
  A -->|"rồi"| B{"Cần transaction<br/>nhiều bản ghi + SQL?"}
  B -->|"có"| N["NewSQL<br/>CockroachDB, TiDB, Spanner"]
  B -->|"không, truy vấn theo khoá"| S["NoSQL<br/>Cassandra, DynamoDB"]
```

**3 ý phải nói:**

1. RDBMS là mặc định.
2. NoSQL cho truy vấn theo khoá.
3. NewSQL trả giá bằng độ trễ ghi.

## 1. Chọn theo ví dụ thế nào?

Giống chọn xe: xe tải chở được mọi thứ (RDBMS); xe chuyên dụng nhanh trên một tuyến (NoSQL); đoàn xe tải chở nhiều nhưng phải chờ nhau (NewSQL).

| Dữ liệu | Đặc điểm | Chọn |
|---|---|---|
| tin nhắn chat | luôn đọc theo `channel_id`, ghi rất nhiều | Cassandra |
| đơn hàng, thanh toán | transaction, báo cáo linh hoạt | PostgreSQL |
| session, OTP, counter | theo khoá, có hạn dùng | Redis |

## 2. NewSQL tốn gì?

- Mỗi commit cần **đa số bản sao đồng ý**: thêm vài ms trong một vùng, vài chục ms nếu khác vùng.
- Transaction contention cao vẫn phải thử lại.
- Vận hành nhiều node.

## 3. "3.000 lệnh ghi mỗi giây, nhất quán mạnh" thì chọn gì?

**Hỏi mức contention trước.**
- **Rải trên hàng triệu user**: một máy RDBMS tốt vẫn có thể gánh; vượt thì shard theo user.
- **Dồn vào vài dòng nóng**: thêm máy không giúp; phải tách dòng nóng hoặc xếp hàng.

## Câu hỏi nối tiếp

- **MongoDB embed hay reference?** Embed khi con luôn đọc cùng cha và có giới hạn; reference khi con tăng mãi (bình luận), tránh giới hạn 16 MB.
- **Dùng nhiều loại DB có tốn gì?** Đồng bộ dữ liệu, vận hành, trực sự cố đều nhân lên.
- **Bẫy:** "NoSQL luôn nhanh hơn SQL." Nó nhanh cho truy vấn đã thiết kế sẵn, chậm hoặc không làm được truy vấn ngoài dự tính.
