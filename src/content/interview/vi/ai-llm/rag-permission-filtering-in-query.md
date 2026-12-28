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
    - "Lúc đó dữ liệu đã tới model rồi; model không phải cơ chế phân quyền và một câu hỏi khéo vẫn lấy ra được."
    - "Client gửi tenant nào cũng được, nên ai cũng đọc được chi nhánh khác chỉ bằng cách đổi tham số."
---

## Trả lời ngắn

Lọc quyền ngay trong truy vấn vector, tenant và nhóm lấy từ người dùng đã xác thực. Chunk nào đã vào prompt thì model đều có thể dùng.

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

## 1. Lọc tenant và nhóm ngay trong truy vấn vector

Nhân viên chi nhánh Huế hỏi mức chiết khấu cho đại lý. Truy vấn vector lấy 8 chunk gần câu hỏi nhất mà không có điều kiện tenant, nên bảng chiết khấu của Đà Nẵng cũng vào prompt. Model thấy số thì trả lời theo số đó, lời dặn trong prompt không cản được.

Thêm điều kiện vào chính truy vấn đó:

```java
var filter = new FilterExpressionBuilder();
vectorStore.similaritySearch(SearchRequest.builder().query(question).topK(8)
    .filterExpression(filter.and(filter.eq("tenant_id", principal.tenantId()),
                                 filter.in("acl_group", principal.groups().toArray())).build()).build());
```

## 2. Ba lỗi khiến filter quyền vẫn lộ dữ liệu

Có filter mà vẫn lộ thì thường do:

- Tenant đọc từ param, body hoặc câu hỏi, nên client đổi giá trị là xem được chi nhánh khác.
- Filter ghép bằng cộng chuỗi, nên giá trị người dùng gửi lên sửa được cả điều kiện. Dùng builder như trên.
- Tài liệu đã đổi quyền nhưng các chunk vẫn giữ `acl_group` cũ.

## 3. Test phân quyền bằng Testcontainers và ChatModel giả

Dùng Testcontainers chạy PostgreSQL có pgvector, nạp tài liệu của tenant A và B, rồi cho user của A hỏi một câu mà chỉ tài liệu B trả lời được. `ChatModel` giả giữ lại prompt nhận được, trong đó có chunk nào của B là test đỏ.

## Câu hỏi nối tiếp

- **Lấy top-k xong rồi lọc trong Java được không?** Không nên. Lấy 8 chunk mà 6 chunk của tenant khác thì chỉ còn 2, và quên lọc một chỗ là lộ.
- **Cache câu trả lời có nguy hiểm không?** Có, nếu khoá cache không gồm tenant và quyền.
- **Bẫy:** Viết prompt cứng hơn rồi thử vài câu thấy ổn. Chunk vẫn nằm trong ngữ cảnh, nên gặp câu hỏi khéo là dữ liệu lại lộ.
