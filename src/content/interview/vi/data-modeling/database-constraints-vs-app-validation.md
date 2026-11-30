---
title: "Đã validate ở tầng Java rồi, có cần NOT NULL, CHECK, FK, UNIQUE trong database nữa không?"
level: mid
access: free
order: 140
subtopic: schema-basics
tags: [constraints, data-integrity]
posts: [database-bai-tap-thu-vien, database-erd-join-group-by, bai-tap-sql-e-learning]
related: [primary-key-vs-unique-key, why-index-not-used-sargable-query, sql-ddl-dml-delete-truncate-drop, check-then-act-race-get-or-create]
---

## Trả lời ngắn

**Có.** Validation ở Java bảo vệ **một đường vào**; constraint trong database bảo vệ dữ liệu trước **mọi đường vào**: service khác, script migration, thao tác tay, và nhất là **race condition** giữa hai request đồng thời. Chỉ database mới giữ bất biến một cách **nguyên tử**.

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

## Tóm tắt

- Validation Java cho lỗi thân thiện; constraint DB cho bất biến thật.
- Race condition chỉ chặn được bằng constraint.
- PostgreSQL: partial unique index; MySQL: generated column + unique.
- `CASCADE` chỉ trong cùng aggregate.
- Constraint rẻ hơn nhiều so với dọn dữ liệu bẩn.

## Câu hỏi nối tiếp

- **Báo lỗi cho người dùng thế nào?** Bắt `DataIntegrityViolationException`, trả 409 thân thiện, thay vì kiểm trước rồi insert.
- **Có bỏ FK cho nhanh không?** Chỉ ở hệ cực lớn/sharded, và phải bù bằng job đối soát.
- **Bẫy:** "Check-then-insert trong `@Transactional` là đủ." Ở READ COMMITTED hai transaction vẫn cùng thấy "chưa có".
