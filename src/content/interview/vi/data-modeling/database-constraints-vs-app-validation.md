---
title: "Đã validate ở tầng Java rồi, có cần NOT NULL, CHECK, FK, UNIQUE trong database nữa không?"
level: mid
access: pro
order: 140
subtopic: schema-basics
tags: [constraints, data-integrity]
posts: [database-bai-tap-thu-vien, database-erd-join-group-by, bai-tap-sql-e-learning]
related: [primary-key-vs-unique-key, why-index-not-used-sargable-query, sql-ddl-dml-delete-truncate-drop, check-then-act-race-get-or-create]
quiz:
  question: "Service kiểm `existsByEmail` rồi mới insert user. Hai request cùng email đến đồng thời, DB không có `UNIQUE`. Kết quả?"
  options:
    - "Chỉ một request thành công vì đã kiểm tồn tại trước khi insert"
    - "`@Transactional` mặc định khiến hai request chạy tuần tự nên không trùng"
    - "JPA phát hiện trùng email trong persistence context và báo lỗi"
    - "Cả hai có thể cùng qua bước kiểm và insert trùng; chỉ `UNIQUE` trong DB chặn được"
  answer: 3
  why: "Check-then-insert có khe hở giữa lúc kiểm và lúc ghi; hai request cùng thấy chưa có. Transaction mặc định không tuần tự hoá việc này, chỉ constraint mới chặn nguyên tử."
  wrong:
    - "Hai request kiểm cùng lúc, đều thấy chưa có email, rồi cả hai cùng insert."
    - "`@Transactional` không xếp hàng các request: mỗi request một transaction, chạy song song trên connection riêng."
    - "Persistence context là riêng của từng transaction và theo dõi entity theo id; nó không thấy request kia sắp insert gì."
---

## Trả lời ngắn

**Có.** Validation Java bảo vệ **một đường vào**; constraint trong DB bảo vệ **mọi đường vào**, kể cả hai request ghi **đồng thời**.

```mermaid
sequenceDiagram
  participant A as Request A
  participant B as Request B
  participant DB as Database
  A->>DB: email đã có? không
  B->>DB: email đã có? không
  A->>DB: INSERT ok
  B->>DB: INSERT bị UNIQUE chặn
```

**3 ý phải nói:**

1. Java cho lỗi thân thiện, DB giữ luật thật.
2. Kiểm rồi mới insert hỏng khi chạy song song.
3. `CASCADE` chỉ trong cùng một khối dữ liệu.

## 1. Kiểm rồi mới insert hỏng thế nào?

Giống hai người cùng nhìn bãi xe thấy còn một chỗ, cùng lái vào: chỉ vạch kẻ cứng (constraint) mới phân xử được.

Hai request cùng kiểm `existsByEmail` thấy "chưa có", rồi cùng insert: trùng email. Chi tiết ở câu [check-then-act và get-or-create](https://steelreed.com/interview/transactions/check-then-act-race-get-or-create/). Ngoài ra script tay, service khác cũng ghi thẳng vào DB, bỏ qua validation Java.

```sql
-- "một cuốn sách chỉ có một phiếu mượn đang mở" (PostgreSQL)
CREATE UNIQUE INDEX uq_open_loan ON loan(book_id) WHERE returned_at IS NULL;
```

MySQL không có index có điều kiện: dùng cột sinh (generated column) rồi đặt unique.

## 2. Báo lỗi cho người dùng thế nào?

Cứ insert; bắt `DataIntegrityViolationException` và trả 409 với thông báo dễ hiểu. Validation Java vẫn giữ để báo lỗi sớm cho dữ liệu sai định dạng.

## 3. Khi nào dùng `ON DELETE CASCADE`?

- **Dùng** khi dòng con vô nghĩa nếu thiếu cha: `order → order_item`.
- **Không dùng** với dữ liệu quan trọng (`user → payment`): dùng `RESTRICT` để tránh xoá dây chuyền.

## Câu hỏi nối tiếp

- **Có bỏ FK cho nhanh không?** Chỉ ở hệ cực lớn/chia shard, và phải bù bằng job đối soát.
- **Lưu trạng thái bằng gì?** `varchar` + `CHECK (status IN (...))`; cần thêm thuộc tính thì bảng tham chiếu + FK.
- **Bẫy:** "Kiểm rồi insert trong `@Transactional` là đủ." Ở READ COMMITTED hai transaction vẫn cùng thấy "chưa có".
