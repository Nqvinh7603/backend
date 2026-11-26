---
title: "Đã validate ở tầng Java rồi, có cần NOT NULL, CHECK, FK, UNIQUE trong database nữa không?"
level: mid
access: free
order: 40
tags: [constraints, data-integrity]
posts: [database-bai-tap-thu-vien, database-erd-join-group-by, bai-tap-sql-e-learning]
related: [primary-key-vs-unique-key, why-index-not-used-sargable-query, sql-ddl-dml-delete-truncate-drop]
---

## Trả lời ngắn

Có. Validation ở Java bảo vệ một đường vào, còn constraint trong database bảo vệ dữ liệu trước mọi đường vào: service khác, script migration, thao tác tay, và đặc biệt là race condition giữa hai request đồng thời. Chỉ database mới đảm bảo bất biến một cách nguyên tử.

## Giải thích sâu

Ví dụ kinh điển: "một cuốn sách chỉ có một phiếu mượn đang mở". Code Java kiểu `if (!repo.existsOpenLoan(bookId)) save(...)` sẽ hỏng khi hai request chạy song song — cả hai cùng thấy "chưa có" rồi cùng insert. Constraint giải quyết triệt để:

```sql
-- PostgreSQL: partial unique index
CREATE UNIQUE INDEX uq_open_loan ON loan(book_id) WHERE returned_at IS NULL;

-- Trạng thái: CHECK hoặc bảng tham chiếu
ALTER TABLE course ADD CONSTRAINT ck_status
  CHECK (status IN ('ACTIVE','INACTIVE'));
```

MySQL không có partial index; cách thay thế là generated column (`open_flag = IF(returned_at IS NULL, 1, NULL)`) rồi `UNIQUE(book_id, open_flag)`, tận dụng việc unique cho phép nhiều NULL.

**Lưu trạng thái:** `varchar` + `CHECK` đơn giản, dễ đọc, thêm giá trị chỉ cần đổi constraint. `ENUM` của MySQL gọn nhưng đổi thứ tự/xoá giá trị cần `ALTER TABLE`. Bảng tham chiếu + FK hợp khi trạng thái có thuộc tính đi kèm (tên hiển thị, thứ tự) hoặc do người dùng quản lý.

**ON DELETE CASCADE:** chỉ dùng khi dòng con không có ý nghĩa nếu thiếu cha và thuộc cùng một aggregate (order → order_item). Với dữ liệu nghiệp vụ quan trọng (user → payment), dùng `RESTRICT` để tránh xoá dây chuyền ngoài ý muốn.

Chi phí của constraint là nhỏ (một lần kiểm tra index) so với chi phí dọn dữ liệu bẩn.

## Mẹo trả lời / Câu hỏi nối tiếp

- Bắt `DataIntegrityViolationException` và chuyển thành lỗi 409 thân thiện, thay vì kiểm tra trước rồi insert.
- Hỏi tiếp: "Có bỏ FK cho nhanh không?" → chỉ ở hệ cực lớn/sharded, và phải bù bằng job đối soát.
- Validation Java vẫn cần để trả lỗi rõ ràng cho người dùng; hai lớp bổ trợ nhau.
- **Hiểu lầm thường gặp:** "check-then-insert trong `@Transactional` là đủ" — ở READ COMMITTED hai transaction vẫn cùng thấy "chưa có".
