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
  why: "pgvector đủ khi dữ liệu gốc ở PostgreSQL và cỡ vài triệu vector, lại lọc quyền bằng join trong cùng DB. Vector DB riêng chỉ đáng khi lên hàng trăm triệu vector hoặc tải tìm kiếm làm chậm giao dịch chính."
---

## Trả lời ngắn

**RAG** tìm **các đoạn tài liệu gần câu hỏi nhất** rồi đưa vào prompt, để LLM **trả lời từ tài liệu của bạn** và **trích được nguồn**. **pgvector đủ** khi dữ liệu gốc đã ở PostgreSQL và cỡ **vài triệu vector**.

```mermaid
flowchart TD
  D["Tài liệu"] -->|"chunk + embed"| V["pgvector, kèm quyền"]
  Q["Câu hỏi"] -->|"embed"| V
  V -->|"k chunk trong quyền"| P["Prompt + chunk"]
  P --> L["LLM trả lời<br/>kèm nguồn"]
```

**3 ý phải nói:**

1. Hai đường: **nạp** (chunk **200–800 token**, chồng **10–20%**, lưu kèm quyền) và **hỏi** (embed câu hỏi, lấy k chunk trong quyền).
2. pgvector lợi nhất ở **một transaction, một backup, join bảng quyền**; **vector DB riêng** khi **hàng trăm triệu vector** hoặc tải tìm kiếm làm chậm giao dịch chính.
3. Toán tử: **`<=>` cosine**, `<->` L2, `<#>` tích vô hướng âm; ước nhanh 3 triệu vector 1.536 chiều ≈ **18 GB**.

## 1. RAG gồm hai đường nào?

- **Nạp** (offline): chia tài liệu thành chunk **200–800 token**, chồng nhau **10–20%**; embed từng chunk; lưu vector kèm text, nguồn, siêu dữ liệu quyền.
- **Hỏi** (mỗi request): embed câu hỏi → lấy k chunk gần nhất **trong phạm vi quyền** → ghép vào prompt → gọi LLM → trả lời kèm nguồn.

## 2. Lưu vector ở đâu?

| Lựa chọn | Hợp khi |
|---|---|
| pgvector không index | Mỗi tenant dưới ~50.000 chunk, cần recall 100% |
| pgvector + HNSW | 100.000 tới vài triệu chunk, dữ liệu đã ở PostgreSQL |
| Vector DB riêng | Hàng trăm triệu vector, cần tính năng chuyên dụng, team vận hành được thêm một hệ |

- Ước nhanh: **3 triệu vector 1.536 chiều ≈ 18 GB** thô (4 byte mỗi chiều).
- Lợi lớn nhất của pgvector: **đổi quyền tài liệu và chunk trong cùng transaction**; đồng bộ sang hệ khác qua Kafka luôn có khoảng lệch.

## 3. Toán tử cần nhớ?

```sql
embedding <=> :q   -- khoảng cách cosine (= 1 − độ giống)
embedding <->  :q  -- khoảng cách L2
embedding <#>  :q  -- tích vô hướng âm
```

`similarityThreshold(0.8)` của Spring AI tương ứng **khoảng cách cosine tối đa 0,2**.

## Câu hỏi nối tiếp

- **Đổi model embedding thì sao?** Phải embed lại toàn bộ; lưu tên model cạnh vector, không trộn vector hai model.
- **Câu hỏi có mã lỗi?** Vector tìm kém với mã chính xác; cần tìm kiếm lai (hybrid).
- **Thêm `WHERE tenant_id = ?` thì tenant nhỏ nhận ít hơn k kết quả, vì sao?** HNSW lấy `hnsw.ef_search` (mặc định 40) ứng viên trên toàn bảng rồi mới lọc; bật `hnsw.iterative_scan` (pgvector 0.8.0+) hoặc tách index theo tenant.
- **Bẫy:** "RAG thì phải có vector database riêng." Bước giữa trước khi tách hệ: read replica PostgreSQL chỉ phục vụ tìm kiếm.

::::deep[Vì sao chunk chồng nhau]
Cắt tài liệu theo độ dài cố định dễ chặt đôi một ý: nửa câu trả lời ở cuối chunk 7, nửa ở đầu chunk 8, và không chunk nào đủ giống câu hỏi. Chồng 10–20% giữ phần nối giữa hai chunk ở cả hai bên. Tốt hơn nữa là cắt theo cấu trúc (tiêu đề, đoạn văn) rồi mới giới hạn độ dài, và lưu tiêu đề mục cha cùng chunk để giữ ngữ cảnh.
::::

::::deep[Lọc trên pgvector làm thiếu kết quả: ba cách sửa]
README pgvector: `ef_search = 40` và điều kiện khớp 10% số dòng thì trung bình chỉ còn ~4 kết quả, trong khi `EXPLAIN` vẫn báo `Index Scan` nên trông như "đúng".

| Cách | Khi nào |
|---|---|
| `SET hnsw.iterative_scan = relaxed_order` | Mặc định nên bật; quét thêm tới `hnsw.max_scan_tuples` (mặc định 20.000). Cần đúng thứ tự thì `strict_order` hoặc bọc subquery `ORDER BY` lại |
| Partial index hoặc partition theo tenant | Vài tenant lớn, lọc chặt |
| Bỏ index vector, lọc B-tree rồi quét chính xác | Tenant nhỏ: vài chục nghìn vector quét trong vài chục ms |

Tăng `hnsw.ef_search` cũng giúp nhưng làm mọi truy vấn chậm hơn. Kiểm thêm toán tử khớp ops class (index `vector_cosine_ops` chỉ phục vụ `<=>`), và đo "tỉ lệ truy vấn trả < k kết quả" theo tenant. IVFFlat cũng lọc sau quét (`ivfflat.iterative_scan` chỉ có `relaxed_order`).
::::
