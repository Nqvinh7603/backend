---
title: "Làm tìm kiếm lai ngay trong PostgreSQL hay đưa sang Elasticsearch? Bạn quyết định dựa vào gì?"
level: senior
access: pro
order: 520
subtopic: rag-search
tags: [hybrid-search, elasticsearch, postgresql, trade-off]
posts: [tim-kiem-lai-full-text-vector-rerank]
related: [hybrid-search-and-reciprocal-rank-fusion, llm-reduce-latency-p99, what-is-rag-and-when-pgvector-is-enough]
quiz:
  question: "Bot RAG nội bộ, quyền tài liệu phức tạp và phải đúng ngay khi đổi; không cần facet hay gợi ý khi gõ. Làm tìm kiếm lai ở đâu?"
  options:
    - "PostgreSQL (`tsvector` + pgvector), lọc quyền trong cùng DB"
    - "Elasticsearch, vì PostgreSQL không có full-text search thật sự"
    - "Elasticsearch, vì đồng bộ qua CDC giữ quyền đúng tức thì"
    - "Hai vector database riêng, mỗi nhánh tìm kiếm một cái"
  answer: 0
  why: "Quyền phức tạp và cần đúng ngay thì PostgreSQL hợp: full-text, pgvector và bảng quyền trong cùng một DB. Elasticsearch qua CDC trễ vài giây và thêm một hệ phải vận hành."
  wrong:
    - "PostgreSQL có full-text search thật: `tsvector`, index GIN và xếp hạng bằng `ts_rank`."
    - "CDC đồng bộ bất đồng bộ nên trễ vài giây; trong lúc đó quyền vừa thu hồi vẫn tìm ra tài liệu."
    - "Nhánh full-text không phải tìm kiếm vector, và quyền vẫn nằm ở DB khác nên phải đồng bộ sang hai hệ."
---

## Trả lời ngắn

Nhìn vào **tính năng tìm kiếm cần có** và **nơi giữ quyền**. RAG nội bộ, quyền phức tạp → **PostgreSQL**; cần **facet, gợi ý khi gõ, sửa lỗi gõ** → **Elasticsearch**.

```mermaid
flowchart TD
  Q["Cần facet, gợi ý,<br/>sửa lỗi gõ?"] -->|"có"| E["Elasticsearch,<br/>đồng bộ qua CDC"]
  Q -->|"không"| G["PostgreSQL:<br/>tsvector + pgvector"]
  E --> M["Quyết bằng số đo:<br/>recall@k, MRR, p95"]
  G --> M
```

**3 ý phải nói:**

1. PostgreSQL: lọc quyền trong cùng transaction.
2. Elasticsearch trễ vài giây qua CDC.
3. Chọn bằng số đo trên câu hỏi thật.

## 1. PostgreSQL làm được gì?

Giống nấu ăn ở nhà: bếp nhà đủ cho bữa cơm gia đình; mở nhà hàng với thực đơn dài mới cần bếp chuyên nghiệp.

- Full-text bằng `tsvector`, vector bằng pgvector.
- Gộp RRF trong một câu SQL.
- Bảng quyền ở cùng database, dữ liệu và quyền đúng ngay khi đổi.

## 2. Elasticsearch làm sẵn gì?

| Tính năng | PostgreSQL | Elasticsearch |
|---|---|---|
| Sửa lỗi gõ (fuzzy) | hạn chế | có sẵn |
| Facet, đếm theo nhóm | tự viết | có sẵn |
| Gợi ý khi gõ | tự viết | có sẵn |
| Vận hành | không thêm hệ | thêm một cụm |

## 3. Hệ thứ hai tốn gì?

Đồng bộ dữ liệu (CDC), backfill khi đổi schema, xử lý lệch dữ liệu, và quyền cập nhật trễ vài giây.

## Câu hỏi nối tiếp

- **Quy mô bao nhiêu thì PostgreSQL không đủ?** Không có con số chung; đo latency và recall trên dữ liệu thật.
- **Lọc quyền ở Elasticsearch thế nào?** Đồng bộ quyền vào document hoặc lọc lại sau khi lấy kết quả.
- **Bẫy:** "Tìm kiếm thì phải dùng Elasticsearch." Nhiều hệ RAG nội bộ chạy tốt trên PostgreSQL.
