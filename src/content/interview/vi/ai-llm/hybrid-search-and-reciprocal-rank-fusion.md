---
title: "Tìm kiếm lai (hybrid search) là gì, và vì sao ghép kết quả bằng Reciprocal Rank Fusion?"
level: mid
access: pro
order: 510
subtopic: rag-search
tags: [hybrid-search, rrf, full-text-search, vector-search]
posts: [tim-kiem-lai-full-text-vector-rerank]
related: [llm-reduce-latency-p99, hybrid-search-postgres-or-elasticsearch, what-is-rag-and-when-pgvector-is-enough]
quiz:
  question: "Tìm kiếm lai có điểm BM25 (0–25) và cosine (0–1). Ghép hai danh sách thế nào cho đúng?"
  options:
    - "Cộng thẳng hai điểm, tài liệu nào tổng cao hơn đứng trước"
    - "Chỉ giữ nhánh vector, vì nó đã hiểu cả từ đồng nghĩa"
    - "Nhân hai điểm với nhau để thưởng tài liệu xuất hiện ở cả hai"
    - "RRF theo hạng: `Σ 1/(k + hạng)`, thường `k = 60`"
  answer: 3
  why: "Hai điểm khác thang nên cộng thì BM25 lấn át, còn nhân thì tài liệu chỉ có ở một nhánh bị điểm 0; RRF chỉ dùng hạng nên không cần normalize. Bỏ nhánh full-text thì trượt mã, số, tên riêng."
  wrong:
    - "BM25 chạy tới 25 còn cosine tối đa 1, nên tổng gần như chỉ do BM25 quyết định."
    - "Vector bắt nghĩa tốt nhưng hay trượt mã lỗi, số, tên riêng; đó là phần full-text bắt được."
    - "Tài liệu chỉ có ở một nhánh nhận điểm 0 và rơi mất, trong khi tìm kiếm lai cần giữ cả kết quả một bên tìm thấy."
---

## Trả lời ngắn

**Tìm kiếm lai** chạy song song **full-text** và **vector** rồi ghép kết quả. Điểm hai bên **khác thang** nên ghép theo **hạng** bằng **RRF**.

```mermaid
flowchart TD
  Q["Câu hỏi"] --> F["Full-text: mã, tên riêng"]
  Q --> V["Vector: đồng nghĩa"]
  F -->|"hạng"| R["RRF: Σ 1/(k + hạng)"]
  V -->|"hạng"| R
  R --> T["Top 10 kết quả"]
```

**3 ý phải nói:**

1. Full-text bắt mã, số, tên riêng.
2. Vector bắt đồng nghĩa, cách nói khác.
3. RRF: điểm = tổng 1 / (60 + hạng).

## 1. Mỗi nhánh trượt ở đâu?

Giống tìm sách trong thư viện: hỏi đúng mã sách thì tra danh mục là ra ngay; hỏi "sách về cách nấu phở" thì thủ thư hiểu ý mới tìm được.

| Câu hỏi | Full-text | Vector |
|---|---|---|
| "lỗi ERR-4021" | trúng | hay trượt |
| "không đăng nhập được" vs tài liệu ghi "lỗi xác thực" | trượt | trúng |

## 2. Vì sao không cộng điểm?

BM25 có thể ra 0–25, cosine chỉ 0–1; cộng lại thì một bên lấn át. RRF chỉ dùng **hạng**, không cần normalize:

```sql
-- fts, vec: hai CTE, mỗi cái là top 50 (id, rank) của một nhánh
SELECT id, SUM(1.0 / (60 + rank)) AS score
FROM (SELECT id, rank FROM fts UNION ALL SELECT id, rank FROM vec) t
GROUP BY id ORDER BY score DESC LIMIT 10;
```

## 3. Làm cho đúng?

- Mỗi nhánh lấy rộng (top 50) rồi mới cắt.
- Lọc quyền ở **cả hai** nhánh.
- Chứng minh bằng số: recall@k, MRR trên câu hỏi thật.

## Câu hỏi nối tiếp

- **`k = 60` từ đâu ra?** Giá trị thường dùng từ bài báo gốc, giảm ảnh hưởng của vài hạng đầu.
- **Có cần reranker không?** Có thể thêm sau RRF cho top nhỏ nếu số đo cho thấy lợi.
- **Bẫy:** "Có vector rồi thì bỏ full-text." Mất khả năng tìm đúng mã, số, tên riêng.
