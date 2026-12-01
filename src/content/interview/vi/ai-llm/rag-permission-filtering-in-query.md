---
title: "Bot RAG nhiều tenant trích tài liệu của chi nhánh khác dù prompt đã dặn “chỉ trả lời theo quyền”. Bạn sửa thế nào?"
level: senior
access: pro
order: 530
subtopic: rag-search
tags: [rag, authorization, multi-tenant, pgvector]
posts: [rag-postgresql-pgvector]
related: [what-is-rag-and-when-pgvector-is-enough, agent-tool-authorization-least-privilege]
quiz:
  question: "Bot RAG nhiều tenant trích tài liệu của chi nhánh khác dù prompt đã dặn chỉ trả lời theo quyền. Sửa ở đâu?"
  options:
    - "Viết lại prompt cứng rắn hơn và nhắc lại quy tắc ở cuối mỗi prompt"
    - "Lọc tenant trong truy vấn vector, tenant lấy từ principal đã xác thực"
    - "Cho model tự lọc chunk không thuộc tenant trước khi trả lời"
    - "Nhận tenant từ tham số request để client tự chọn chi nhánh"
  answer: 1
  why: "Prompt không thi hành quyền: model dùng mọi chữ có trong ngữ cảnh. Quyền phải ở bước tìm kiếm, như `WHERE tenant_id = ?`, và tenant không bao giờ lấy từ param, body hay câu hỏi."
---

## Trả lời ngắn

**Prompt không thi hành quyền**: model dùng mọi chữ có trong ngữ cảnh. Quyền phải nằm **trong câu truy vấn vector**, với tenant và nhóm lấy **từ principal đã xác thực**.

```mermaid
flowchart TD
  U["User đăng nhập"] --> P["Principal: tenant, nhóm"]
  P --> Q["Truy vấn vector<br/>lọc tenant, acl_groups"]
  Q --> C["Chỉ chunk được xem"]
  C --> M["Ghép prompt, gọi model"]
```

**3 ý phải nói:**

1. Lỗi nằm ở **bước tìm kiếm, trước khi gọi model**, giống `SELECT` thiếu `WHERE tenant_id = ?`; tenant **không bao giờ** lấy từ param, body hay câu hỏi.
2. Filter dựng bằng **`FilterExpressionBuilder`**, không ghép chuỗi; đổi quyền tài liệu thì cập nhật `acl_groups` của chunk **trong cùng transaction**.
3. Chứng minh bằng **Testcontainers** + **`ChatModel` giả bắt prompt**: user tenant A **không bao giờ** nhận chunk của B.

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

## Câu hỏi nối tiếp

- **Thêm điều kiện tenant xong, tenant nhỏ hay nhận "không có thông tin"?** Lọc sau index HNSW; dùng iterative scan hoặc partial index.
- **Nguyên tắc nền?** Thứ đã vào prompt đều có thể bị model nói ra, kể cả khi bị dẫn dắt bằng prompt injection.
- **Bẫy:** "Lọc kết quả sau khi LLM trả lời." Lúc đó dữ liệu đã nằm trong prompt.

::::deep[Vì sao giữ vector cạnh dữ liệu gốc giúp về quyền]
Khi quyền tài liệu đổi (một người rời phòng ban, tài liệu bị thu hồi), quyền của mọi chunk phải đổi **cùng lúc**. Trong PostgreSQL, `UPDATE document` và `UPDATE chunk SET acl_groups = …` nằm trong **một transaction**: không có khoảnh khắc nào chunk còn quyền cũ. Với vector database riêng đồng bộ qua Kafka/CDC luôn có độ trễ vài giây tới vài phút, và trong khoảng đó người vừa mất quyền vẫn tìm thấy chunk.
::::
