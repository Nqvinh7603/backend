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

RAG nội bộ, quyền phức tạp thì ở lại PostgreSQL. Cần facet, gợi ý khi gõ, sửa lỗi gõ thì dùng Elasticsearch.

```mermaid
flowchart TD
  Q["Cần facet, gợi ý,<br/>sửa lỗi gõ?"] -->|"có"| E["Elasticsearch,<br/>đồng bộ qua CDC"]
  Q -->|"không"| G["PostgreSQL:<br/>tsvector + pgvector"]
  E --> M["Quyết bằng số đo:<br/>recall@k, MRR, p95"]
  G --> M
```

**3 ý phải nói:**

1. PostgreSQL lọc quyền ngay trong câu truy vấn.
2. Elasticsearch nhận dữ liệu qua CDC, trễ vài giây.
3. Chọn bằng số đo trên câu hỏi thật.

## 1. PostgreSQL lọc quyền ngay trong truy vấn

Một nhân viên chuyển phòng, quản trị rút quyền xem tài liệu lương, vài giây sau người đó hỏi bot về lương. Nếu tìm trong PostgreSQL, câu truy vấn join với bảng quyền nên thấy thay đổi ngay khi transaction rút quyền commit.

Nếu tìm trong Elasticsearch, thay đổi còn đang đi qua CDC. Trong vài giây đó tài liệu lương vẫn hiện ra. Với bot nội bộ kiểu này nên chọn PostgreSQL: `tsvector` lo full-text, pgvector lo vector, một câu SQL gộp hai danh sách bằng RRF.

## 2. Elasticsearch có facet, gợi ý, sửa lỗi gõ

Trang bán hàng thì khác. Khách gõ "ipohne" vẫn phải ra iPhone, gõ ba chữ đã có gợi ý, cột bên trái đếm số máy theo hãng. Elasticsearch có sẵn cả ba. PostgreSQL có `pg_trgm` để bắt lỗi gõ ở mức vừa phải, còn facet và gợi ý thì phải tự viết. Lúc này Elasticsearch đáng tiền.

## 3. Chi phí vận hành cụm Elasticsearch

- Chạy và theo dõi đường đồng bộ CDC.
- Nạp lại dữ liệu khi đổi mapping.
- Dò và sửa chỗ hai bên lệch nhau.
- Chép quyền sang từng document, chấp nhận trễ.

## Câu hỏi nối tiếp

- **Bao nhiêu tài liệu thì PostgreSQL không kham nổi?** Không có con số chung. Đo p95 và recall@k trên dữ liệu thật.
- **Dùng Elasticsearch thì lọc quyền ra sao?** Đưa quyền vào document để lọc lúc tìm, rồi kiểm lại với database trước khi trả.
- **Bẫy:** Dựng Elasticsearch ngay từ đầu vì nghĩ tìm kiếm thì phải có nó. Đội nhỏ ôm thêm một cụm và một đường đồng bộ, trong khi chưa dùng tới facet hay gợi ý.
