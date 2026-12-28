---
title: "RAG là gì, và khi nào pgvector là đủ thay vì một vector database riêng?"
level: junior
access: free
order: 120
subtopic: basics
tags: [rag, embedding, pgvector, vector-database]
posts: [rag-postgresql-pgvector]
related: [rag-permission-filtering-in-query, hybrid-search-and-reciprocal-rank-fusion]
quiz:
  question: "Tài liệu và bảng quyền đã ở PostgreSQL, khoảng 2 triệu chunk. Lưu vector cho RAG ở đâu?"
  options:
    - "Vector database riêng, vì PostgreSQL không lưu được vector"
    - "Đưa toàn bộ tài liệu vào prompt mỗi lần hỏi, khỏi cần vector"
    - "Vector database riêng, vì pgvector chỉ hợp vài nghìn vector"
    - "pgvector: một transaction, một backup, join thẳng bảng quyền"
  answer: 3
  why: "pgvector đủ khi dữ liệu gốc ở PostgreSQL và cỡ vài triệu vector, lại lọc quyền bằng join trong cùng DB. Vector DB riêng chỉ đáng khi lên hàng trăm triệu vector hoặc tải tìm kiếm làm chậm transaction chính."
  wrong:
    - "Extension pgvector thêm kiểu `vector` và index HNSW, IVFFlat ngay trong PostgreSQL."
    - "2 triệu chunk vượt xa context window của mọi model, và mỗi câu hỏi phải trả tiền cho toàn bộ số token đó."
    - "Có index HNSW thì pgvector chạy tốt ở cỡ vài triệu vector; 2 triệu chunk vẫn nằm trong tầm."
---

## Trả lời ngắn

RAG tìm đoạn tài liệu gần câu hỏi nhất rồi đưa vào prompt cho model trả lời theo đó. Dữ liệu ở PostgreSQL, cỡ vài triệu vector thì pgvector đủ.

```mermaid
flowchart TD
  D["Tài liệu"] -->|"chunk + embed"| V["pgvector, kèm quyền"]
  Q["Câu hỏi"] -->|"embed"| V
  V -->|"k chunk trong quyền"| P["Prompt + chunk"]
  P --> L["LLM trả lời<br/>kèm nguồn"]
```

**3 ý phải nói:**

1. Chunk 200–800 token, lưu kèm quyền.
2. pgvector: một transaction, join bảng quyền.
3. Vector DB riêng khi lên hàng trăm triệu vector.

## 1. RAG nạp và tìm tài liệu như thế nào

Nhân viên hỏi bot: "Phép năm chưa nghỉ hết có chuyển sang năm sau được không?" Câu trả lời nằm trong sổ tay nội bộ, model chưa thấy nên sẽ đoán.

Vì thế phải nạp sổ tay từ trước: cắt thành chunk 200–800 token, chồng nhau 10–20% để khỏi đứt ý, đổi mỗi chunk thành một vector (embedding) rồi lưu kèm quyền xem. Lúc có câu hỏi, app cũng đổi nó thành vector và lấy các chunk gần nhất:

```sql
SELECT id FROM chunk ORDER BY embedding <=> :q LIMIT 8;   -- <=> là khoảng cách cosine
```

Chạy thật thì thêm `WHERE` để lọc quyền.

## 2. Khi nào cần vector DB riêng thay pgvector

Tài liệu, quyền và vector nằm cùng một DB thì sửa chung một transaction, lọc quyền bằng join, backup một lần. Có index HNSW, pgvector chạy tốt ở cỡ vài triệu vector, nên hãy chọn nó trước.

Vector DB riêng là thêm một hệ phải vận hành và phải đồng bộ quyền sang. Nó đáng công khi lên hàng trăm triệu vector, hoặc khi tìm kiếm làm chậm transaction chính.

## 3. Ước tính dung lượng lưu vector

Vector 1.536 chiều, mỗi chiều 4 byte, nặng khoảng 6 KB. 3 triệu vector là khoảng 18 GB, chưa tính index HNSW.

## Câu hỏi nối tiếp

- **pgvector còn toán tử nào khác?** `<->` là khoảng cách L2, `<#>` là tích vô hướng âm.
- **Có RAG thì model hết bịa không?** Chỉ bớt. Tìm sai chunk thì vẫn trả lời sai, nên hiện kèm nguồn cho người đọc kiểm.
- **Bẫy:** Dựng vector DB riêng ngay từ đầu vì nghĩ RAG bắt buộc phải có. Quyền đồng bộ chậm thì người vừa bị thu quyền vẫn tìm ra tài liệu.
