---
title: "Bot RAG nhiều tenant trích tài liệu của chi nhánh khác dù prompt đã dặn “chỉ trả lời theo quyền”. Bạn sửa thế nào?"
level: senior
access: pro
order: 200
tags: [rag, authorization, multi-tenant, pgvector]
posts: [rag-postgresql-pgvector]
related: [pgvector-filter-returns-fewer-results, what-is-rag-and-when-pgvector-is-enough, agent-tool-authorization-least-privilege]
---

## Trả lời ngắn

Prompt không thi hành quyền: model dùng mọi chữ có trong ngữ cảnh. Lỗi nằm ở bước tìm kiếm, trước khi gọi model, giống một `SELECT` thiếu `WHERE tenant_id = ?`. Tôi đưa điều kiện tenant và nhóm được xem vào chính câu truy vấn vector, lấy giá trị từ principal đã xác thực, rồi viết test chứng minh user tenant A không bao giờ nhận chunk của tenant B.

## Giải thích sâu

### Quyền đi theo dữ liệu, không theo prompt

Mỗi chunk lưu kèm `tenant_id` và `acl_groups`. Truy vấn tìm kiếm có cả hai điều kiện:

```sql
SELECT id, text, source FROM chunk
WHERE tenant_id = :tenant
  AND acl_groups && CAST(:groups AS text[])
ORDER BY embedding <=> CAST(:q AS vector)
LIMIT 5;
```

`:tenant` và `:groups` lấy từ JWT hoặc session, không bao giờ từ query param, body hay nội dung câu hỏi.

### Những chỗ hay hỏng khác

- **Tenant từ request param**: `?dept=hr` là ai cũng gửi được.
- **Ghép chuỗi filter**: với Spring AI, `FILTER_EXPRESSION` là chuỗi; ghép input người dùng vào là injection như ghép SQL. Dùng `FilterExpressionBuilder`.
- **Đổi quyền tài liệu không đổi quyền chunk**: cập nhật `acl_groups` của mọi chunk trong cùng transaction với bảng tài liệu. Đây là lợi thế lớn khi giữ vector cạnh dữ liệu gốc trong PostgreSQL.

### Chứng minh bằng test

Testcontainers với image `pgvector/pgvector`, nạp chunk của hai tenant với nội dung gần như giống nhau, đăng nhập user tenant A và hỏi đúng nội dung của B. Thay model bằng một `ChatModel` giả để bắt prompt, assert không chunk nào của B lọt vào.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: "Sau khi thêm điều kiện tenant, tenant nhỏ hay nhận 'không có thông tin'?" → lọc sau index HNSW, xem câu về iterative scan.
- Nói rõ nguyên tắc: thứ đã vào prompt đều có thể bị model nói ra, kể cả khi bị dẫn dắt bằng prompt injection.
- **Hiểu lầm thường gặp:** lọc kết quả sau khi LLM trả lời. Lúc đó dữ liệu đã nằm trong prompt.
