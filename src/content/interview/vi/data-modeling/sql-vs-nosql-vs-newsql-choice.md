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

Dữ liệu nghiệp vụ thì mặc định PostgreSQL hoặc MySQL. Một máy không đủ thì xem truy vấn: chỉ đi theo khoá thì NoSQL, vẫn cần transaction và SQL thì NewSQL.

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

## 1. Cassandra cho tin nhắn, PostgreSQL cho đơn hàng

Màn hình chat chỉ cần một câu: 50 tin mới nhất của `channel_id` này. Khi lượng ghi vượt một máy thì Cassandra hợp.

Đơn hàng thì trừ kho, tạo đơn, ghi thanh toán phải cùng thành công hoặc cùng huỷ. Tháng sau kế toán lại đòi một báo cáo mới. PostgreSQL làm được cả hai. Còn session, OTP có hạn dùng thì để trong Redis.

## 2. Độ trễ commit của NewSQL

CockroachDB, TiDB, Spanner chia dữ liệu ra nhiều node mà vẫn có SQL và transaction. Đổi lại, commit nào cũng đợi đa số bản sao đồng ý: thêm vài ms trong một vùng, vài chục ms nếu khác vùng. Transaction tranh nhau một dòng vẫn phải thử lại, và phải vận hành nhiều node hơn.

## 3. Chọn database cho 3.000 lệnh ghi mỗi giây

Cần nhất quán mạnh thì hỏi lại xem lệnh ghi rơi vào đâu. Rải trên hàng triệu user thì một máy RDBMS tốt vẫn có thể gánh, vượt nữa thì shard theo user. Dồn vào vài dòng, như tồn kho của sản phẩm đang giảm giá, thì thêm máy không giúp gì; phải tách dòng nóng hoặc cho xếp hàng.

## Câu hỏi nối tiếp

- **MongoDB nên embed hay reference?** Embed khi phần con luôn đọc cùng cha và có giới hạn. Bình luận tăng mãi thì reference, vì document tối đa 16 MB.
- **Dùng nhiều loại DB tốn gì?** Phải đồng bộ dữ liệu giữa chúng và trực sự cố cho từng loại.
- **Bẫy:** Chọn NoSQL vì nghe nói nó nhanh. Thêm một màn hình lọc kiểu chưa tính trước là có khi phải dựng bảng mới.
