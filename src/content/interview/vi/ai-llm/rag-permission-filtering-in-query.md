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

**Prompt không thi hành quyền**: model dùng mọi chữ có trong ngữ cảnh. Lỗi nằm ở **bước tìm kiếm, trước khi gọi model**, giống một `SELECT` thiếu `WHERE tenant_id = ?`. Đưa **điều kiện tenant và nhóm được xem vào chính câu truy vấn vector**, lấy giá trị **từ principal đã xác thực**, rồi viết test chứng minh user tenant A **không bao giờ** nhận chunk của tenant B.

## 1. Quyền đi theo dữ liệu thế nào?

Mỗi chunk lưu kèm `tenant_id` và `acl_groups`; truy vấn có cả hai điều kiện:

```sql
SELECT id, text, source FROM chunk
WHERE tenant_id = :tenant
  AND acl_groups && CAST(:groups AS text[])
ORDER BY embedding <=> CAST(:q AS vector)
LIMIT 5;
```

`:tenant` và `:groups` lấy từ **JWT hoặc session**, không bao giờ từ query param, body hay nội dung câu hỏi.

## 2. Những chỗ hay hỏng khác?

- **Tenant từ request param**: `?dept=hr` thì ai cũng gửi được.
- **Ghép chuỗi filter**: với Spring AI, `FILTER_EXPRESSION` là chuỗi; ghép input người dùng vào là **injection** như ghép SQL. Dùng **`FilterExpressionBuilder`**.
- **Đổi quyền tài liệu không đổi quyền chunk**: cập nhật `acl_groups` của mọi chunk **trong cùng transaction** với bảng tài liệu; lợi thế lớn khi giữ vector cạnh dữ liệu gốc trong PostgreSQL.

## 3. Chứng minh bằng test thế nào?

- **Testcontainers** với image `pgvector/pgvector`, nạp chunk của hai tenant với nội dung gần như giống nhau.
- Đăng nhập user tenant A, hỏi đúng nội dung của B.
- Thay model bằng **`ChatModel` giả để bắt prompt**; assert **không chunk nào của B** lọt vào.

## Tóm tắt

- Quyền phải nằm trong truy vấn tìm kiếm, không trong prompt.
- Tenant và nhóm từ principal đã xác thực.
- Filter dựng bằng builder, không ghép chuỗi.
- Test bắt prompt để chứng minh không rò dữ liệu chéo tenant.

## Câu hỏi nối tiếp

- **Thêm điều kiện tenant xong, tenant nhỏ hay nhận "không có thông tin"?** Lọc sau index HNSW; dùng iterative scan hoặc partial index.
- **Nguyên tắc nền?** Thứ đã vào prompt đều có thể bị model nói ra, kể cả khi bị dẫn dắt bằng prompt injection.
- **Bẫy:** "Lọc kết quả sau khi LLM trả lời." Lúc đó dữ liệu đã nằm trong prompt.

::::deep[Vì sao giữ vector cạnh dữ liệu gốc giúp về quyền]
Khi quyền tài liệu đổi (một người rời phòng ban, tài liệu bị thu hồi), quyền của mọi chunk phải đổi **cùng lúc**. Trong PostgreSQL, `UPDATE document` và `UPDATE chunk SET acl_groups = …` nằm trong **một transaction**: không có khoảnh khắc nào chunk còn quyền cũ. Với vector database riêng đồng bộ qua Kafka/CDC luôn có độ trễ vài giây tới vài phút, và trong khoảng đó người vừa mất quyền vẫn tìm thấy chunk.
::::
