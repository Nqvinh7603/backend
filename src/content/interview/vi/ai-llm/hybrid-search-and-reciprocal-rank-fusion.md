---
title: "Tìm kiếm lai (hybrid search) là gì, và vì sao ghép kết quả bằng Reciprocal Rank Fusion?"
level: mid
access: free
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
  why: "Hai điểm khác thang nên cộng hay nhân đều để một bên lấn át; RRF chỉ dùng hạng nên không cần chuẩn hoá. Bỏ nhánh full-text thì trượt mã, số, tên riêng."
---

## Trả lời ngắn

**Tìm kiếm lai** chạy song song **full-text** và **vector** rồi ghép kết quả, vì mỗi bên trượt đúng chỗ bên kia giỏi. Điểm hai bên **không cùng thang** nên ghép theo **hạng** bằng **RRF**.

```mermaid
flowchart TD
  Q["Câu hỏi"] --> F["Full-text: mã, tên riêng"]
  Q --> V["Vector: đồng nghĩa"]
  F -->|"hạng"| R["RRF: Σ 1/(k + hạng)"]
  V -->|"hạng"| R
  R --> T["Top 10 kết quả"]
```

**3 ý phải nói:**

1. **Full-text** bắt đúng **mã, số, tên riêng**; **vector** bắt **đồng nghĩa** và cách diễn đạt khác.
2. BM25 và cosine **khác thang**, cộng điểm là sai: dùng **RRF** `score = Σ 1 / (k + hạng)`, thường **`k = 60`**.
3. Mỗi nhánh **lấy rộng**, **lọc quyền ở cả hai nhánh**, và chứng minh bằng **recall@k, MRR**.

## 1. Mỗi nhánh trượt ở đâu?

| Câu hỏi | Full-text | Vector |
|---|---|---|
| "lỗi E1042" | Khớp đúng | E1024 gần nghĩa, dễ nhầm |
| "áo chống nước" | Không có từ "chống" trong "áo mưa không thấm" | Tìm ra |

- Embedding nén cả đoạn thành một vector: **hai mã chỉ khác hai ký tự** nằm gần như cùng chỗ.
- Inverted index chỉ biết từ nào có trong tài liệu, **không biết đồng nghĩa**.

## 2. Vì sao không cộng điểm?

- `ts_rank_cd` hay BM25 **không có giới hạn trên**, đổi theo độ dài tài liệu; khoảng cách cosine nằm trong **[0, 2]**.
- Cộng có trọng số hai thứ đó thì **một bên lấn át**.
- RRF chỉ dùng hạng: đứng đầu cả hai nhánh được **2/61**, đứng đầu một nhánh được **1/61**. Không cần chuẩn hoá, ít tham số.

## 3. Làm cho đúng?

- Mỗi nhánh **lấy rộng (30–100)** rồi mới ghép; lấy 5 mỗi nhánh thì RRF không có gì để ghép.
- **Lọc quyền ở cả hai nhánh**.
- Elasticsearch có retriever **`rrf`** với `rank_constant` mặc định 60; PostgreSQL viết hai CTE và `SUM(1.0 / (60 + r))`.
- Đo **recall@k** và **MRR** trên câu hỏi thật trước và sau.

## Câu hỏi nối tiếp

- **`k = 60` từ đâu ra?** Bài báo gốc (Cormack và cộng sự, 2009), cũng là mặc định của Elasticsearch.
- **Muốn nghiêng về một nhánh?** RRF có trọng số, chỉnh trên tập đo.
- **Bẫy:** "`0,5 × bm25 + 0,5 × cosine` là đủ." Không chuẩn hoá thì đó là chọn một nhánh một cách ngẫu nhiên.

::::deep[RRF trong một câu SQL PostgreSQL]
```sql
WITH ft AS (SELECT id, row_number() OVER (ORDER BY ts_rank_cd(tsv, q) DESC) r
            FROM chunk, websearch_to_tsquery('simple', :q) q
            WHERE tsv @@ q AND tenant_id = :t LIMIT 50),
     vec AS (SELECT id, row_number() OVER (ORDER BY embedding <=> :v) r
             FROM chunk WHERE tenant_id = :t ORDER BY embedding <=> :v LIMIT 50)
SELECT id, SUM(1.0 / (60 + r)) AS score
FROM (SELECT * FROM ft UNION ALL SELECT * FROM vec) x
GROUP BY id ORDER BY score DESC LIMIT 10;
```
Tài liệu chỉ xuất hiện ở một nhánh vẫn có điểm; xuất hiện ở cả hai thì cộng dồn.
::::
