---
title: "Đã validate ở tầng Java rồi, có cần NOT NULL, CHECK, FK, UNIQUE trong database nữa không?"
level: mid
access: free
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
---

## Trả lời ngắn

**Có.** Validation Java bảo vệ **một đường vào**; constraint DB bảo vệ **mọi đường vào** và là thứ duy nhất chặn được **race condition** một cách **nguyên tử**.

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

1. Validation Java cho **lỗi thân thiện**; constraint DB giữ **bất biến thật** trước service khác, script, thao tác tay.
2. **Check-then-insert** hỏng khi chạy đồng thời; chỉ **constraint** chặn được.
3. PostgreSQL có **partial unique index**, MySQL dùng generated column + unique; **`CASCADE`** chỉ trong cùng aggregate.

## 1. Check-then-insert hỏng thế nào?

Luật: "một cuốn sách chỉ có một phiếu mượn đang mở". Hai request song song cùng kiểm "chưa có" rồi cùng insert, nên ra hai phiếu. Chi tiết ở câu [check-then-act và get-or-create](/interview/transactions/check-then-act-race-get-or-create/). Constraint chặn triệt để:

```sql
-- PostgreSQL: partial unique index
CREATE UNIQUE INDEX uq_open_loan ON loan(book_id) WHERE returned_at IS NULL;
```

## 2. MySQL không có partial index thì sao?

Dùng **generated column** rồi unique, tận dụng việc unique cho nhiều NULL:

```sql
open_flag TINYINT AS (IF(returned_at IS NULL, 1, NULL)),
UNIQUE (book_id, open_flag)
```

## 3. Lưu trạng thái bằng gì?

| Cách | Hợp khi |
|---|---|
| `varchar` + `CHECK (status IN (...))` | Đơn giản, thêm giá trị chỉ cần đổi constraint |
| `ENUM` (MySQL) | Gọn, nhưng đổi thứ tự/xoá giá trị cần `ALTER TABLE` |
| Bảng tham chiếu + FK | Trạng thái có thuộc tính kèm (tên hiển thị, thứ tự) hoặc do người dùng quản lý |

## 4. Khi nào dùng `ON DELETE CASCADE`?

- **Dùng** khi dòng con vô nghĩa nếu thiếu cha và cùng một aggregate: `order → order_item`.
- **Không dùng** với dữ liệu nghiệp vụ quan trọng (`user → payment`): dùng `RESTRICT` để tránh xoá dây chuyền.

## Câu hỏi nối tiếp

- **Báo lỗi cho người dùng thế nào?** Bắt `DataIntegrityViolationException`, trả 409 thân thiện, thay vì kiểm trước rồi insert.
- **Có bỏ FK cho nhanh không?** Chỉ ở hệ cực lớn/sharded, và phải bù bằng job đối soát.
- **Bẫy:** "Check-then-insert trong `@Transactional` là đủ." Ở READ COMMITTED hai transaction vẫn cùng thấy "chưa có".
