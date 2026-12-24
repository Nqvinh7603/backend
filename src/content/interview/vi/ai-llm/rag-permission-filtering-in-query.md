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
  wrong:
    - "Chunk của chi nhánh khác vẫn nằm trong ngữ cảnh. Prompt cứng tới đâu cũng chỉ là lời dặn, không phải kiểm quyền."
    - "Lúc đó dữ liệu đã tới model rồi; model không phải cơ chế phân quyền và một câu hỏi khéo vẫn moi được."
    - "Client gửi tenant nào cũng được, nên ai cũng đọc được chi nhánh khác chỉ bằng cách đổi tham số."
---

## Trả lời ngắn

**Prompt không thi hành quyền**: model dùng mọi chữ trong ngữ cảnh. Quyền nằm **trong truy vấn vector**, tenant lấy **từ người dùng đã xác thực**.

```mermaid
flowchart TD
  U["User đăng nhập"] --> P["Principal: tenant, nhóm"]
  P --> Q["Truy vấn vector<br/>lọc tenant, acl_groups"]
  Q --> C["Chỉ chunk được xem"]
  C --> M["Ghép prompt, gọi model"]
```

**3 ý phải nói:**

1. Lọc ở bước tìm kiếm, trước khi gọi model.
2. Tenant không lấy từ param hay câu hỏi.
3. Đổi quyền thì cập nhật chunk cùng transaction.

## 1. Quyền đi theo dữ liệu thế nào?

Giống thư viện chỉ đưa ra những cuốn bạn được mượn: thủ thư lọc ngay ở kệ, không phải đưa hết cả kho rồi dặn bạn "đừng đọc cuốn không phải của mình".

```java
var filter = new FilterExpressionBuilder();
vectorStore.similaritySearch(SearchRequest.builder().query(question).topK(8)
    .filterExpression(filter.and(filter.eq("tenant_id", principal.tenantId()),
                                 filter.in("acl_group", principal.groups().toArray())).build()).build());
```

## 2. Những chỗ hay hỏng khác?

- Tenant lấy từ param, body hoặc từ câu hỏi người dùng.
- Ghép chuỗi filter thay vì dùng builder.
- Đổi quyền tài liệu mà quên cập nhật `acl_group` của các chunk.

## 3. Chứng minh bằng test thế nào?

Testcontainers chạy PostgreSQL + pgvector, `ChatModel` giả bắt lại prompt; kiểm user tenant A **không bao giờ** nhận chunk của tenant B.

## Câu hỏi nối tiếp

- **Lọc sau khi lấy top-k được không?** Dễ thiếu kết quả và vẫn có rủi ro lộ; lọc ngay trong truy vấn.
- **Cache câu trả lời có nguy hiểm không?** Có, nếu khoá cache không gồm tenant và quyền.
- **Bẫy:** "Dặn trong prompt 'chỉ trả lời theo quyền' là đủ." Model dùng mọi chữ trong ngữ cảnh; quyền phải lọc ở truy vấn.
