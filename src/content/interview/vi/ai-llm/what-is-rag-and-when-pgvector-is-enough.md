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

**RAG** tìm **đoạn tài liệu gần câu hỏi nhất** đưa vào prompt, để model **trả lời từ tài liệu của bạn**. **pgvector đủ** khi dữ liệu ở PostgreSQL, **vài triệu vector**.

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

## 1. RAG gồm hai đường nào?

Giống làm bài thi được mở sách: trước kỳ thi đánh dấu sẵn các đoạn (nạp), lúc làm bài lật đúng đoạn liên quan rồi mới viết câu trả lời (hỏi).

- **Nạp**: cắt tài liệu thành chunk 200–800 token, chồng nhau 10–20%, tạo embedding, lưu kèm quyền.
- **Hỏi**: embed câu hỏi, lấy k chunk gần nhất trong phạm vi quyền, đưa vào prompt.

## 2. Lưu vector ở đâu?

| | pgvector | Vector DB riêng |
|---|---|---|
| Hợp khi | dữ liệu gốc ở PostgreSQL, vài triệu vector | hàng trăm triệu vector |
| Lọc quyền | join trong cùng DB | phải đồng bộ quyền sang |
| Vận hành | một backup, một transaction | thêm một hệ |

## 3. Toán tử và dung lượng cần nhớ?

```sql
SELECT id FROM chunk ORDER BY embedding <=> :q LIMIT 8;   -- <=> là khoảng cách cosine
```

Ước nhanh: 3 triệu vector 1.536 chiều × 4 byte ≈ 18 GB dữ liệu thô, chưa tính index HNSW.

## Câu hỏi nối tiếp

- **Toán tử khác?** `<->` khoảng cách L2, `<#>` tích vô hướng âm.
- **Khi nào vector DB riêng đáng?** Tải tìm kiếm làm chậm transaction chính, hoặc dữ liệu quá lớn.
- **Bẫy:** "Làm RAG là phải có vector DB riêng." pgvector đủ cho rất nhiều hệ thống.
