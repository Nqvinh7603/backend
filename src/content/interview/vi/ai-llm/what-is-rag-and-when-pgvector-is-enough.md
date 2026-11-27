---
title: "RAG là gì, và khi nào pgvector là đủ thay vì một vector database riêng?"
level: mid
access: free
order: 220
tags: [rag, embedding, pgvector, vector-database]
posts: [rag-postgresql-pgvector]
related: [rag-permission-filtering-in-query, pgvector-filter-returns-fewer-results, hybrid-search-and-reciprocal-rank-fusion]
---

## Trả lời ngắn

RAG (retrieval-augmented generation) tìm các đoạn tài liệu gần câu hỏi nhất rồi đưa vào prompt, để LLM trả lời từ tài liệu của bạn và trích được nguồn. pgvector đủ khi dữ liệu gốc đã ở PostgreSQL và số vector cỡ vài triệu: một transaction, một backup, join được với bảng quyền. Vector database riêng hợp khi tới hàng trăm triệu vector hoặc tải tìm kiếm làm chậm giao dịch chính.

## Giải thích sâu

### Hai đường của RAG

- **Nạp** (offline): chia tài liệu thành chunk 200-800 token, chồng nhau 10-20%; embed từng chunk; lưu vector kèm text, nguồn và siêu dữ liệu quyền.
- **Hỏi** (mỗi request): embed câu hỏi, lấy k chunk gần nhất trong phạm vi quyền, ghép vào prompt, gọi LLM, trả lời kèm nguồn.

### Chọn chỗ lưu vector

| Lựa chọn | Hợp khi |
| --- | --- |
| pgvector không index | mỗi tenant dưới khoảng 50.000 chunk, cần recall 100% |
| pgvector + HNSW | 100.000 tới vài triệu chunk, dữ liệu đã ở PostgreSQL |
| Vector DB riêng | hàng trăm triệu vector, cần tính năng chuyên dụng, team vận hành được thêm một hệ |

Ước nhanh: 3 triệu vector 1.536 chiều là khoảng 18 GB thô (4 byte mỗi chiều). Lợi lớn nhất của pgvector là đổi quyền tài liệu và quyền chunk trong cùng transaction; đồng bộ sang hệ khác qua Kafka luôn có khoảng lệch.

### Toán tử cần nhớ

`<=>` khoảng cách cosine, `<->` L2, `<#>` tích vô hướng âm. Khoảng cách cosine bằng 1 trừ độ giống, nên ngưỡng `similarityThreshold(0.8)` của Spring AI tương ứng khoảng cách tối đa 0,2.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nhắc: đổi model embedding là phải embed lại toàn bộ; lưu tên model cạnh vector, không trộn vector hai model.
- Nối tiếp: "Câu hỏi có mã lỗi thì sao?" → vector tìm kém với mã chính xác, cần tìm kiếm lai.
- Bước giữa trước khi tách hệ: read replica PostgreSQL chỉ phục vụ tìm kiếm.
