---
title: "Tìm kiếm lai: full-text, vector và rerank"
description: "Tìm theo từ khoá trượt từ đồng nghĩa, tìm theo vector trượt mã chính xác: ghép hai nhánh bằng Reciprocal Rank Fusion ngay trong PostgreSQL, rerank top 50 bằng cross-encoder, đo bằng recall@k thay vì cảm giác."
date: 2026-11-27
area: database
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [hybrid-search, full-text-search, vector-search, rrf, rerank, pgvector, postgresql]
coverIcon: "lucide:search"
---

> Cụm bài **Backend thời AI**: [1. Gọi LLM từ backend](/posts/goi-llm-tu-backend) · [2. Chi phí và độ trễ LLM API](/posts/chi-phi-va-do-tre-llm-api) · [3. Prompt injection và bảo mật ứng dụng LLM](/posts/prompt-injection-va-bao-mat-ung-dung-llm) · [4. Duyệt code AI viết](/posts/duyet-code-ai-viet) · [5. RAG với pgvector](/posts/rag-postgresql-pgvector) · **6. Tìm kiếm lai** · [7. Observability cho LLM call](/posts/observability-cho-llm-call) · [8. Đánh giá output LLM](/posts/danh-gia-output-llm) · [9. Gọi tool và agent](/posts/goi-tool-va-agent-trong-backend) · [10. Codebase thân thiện với AI agent](/posts/codebase-than-thien-voi-ai-agent)

:::summary
```mermaid
flowchart LR
  Q["Câu hỏi"] --> K["Full-text<br/>top 50"]
  Q --> V["Vector<br/>top 50"]
  K --> F["RRF: Σ 1/(60 + hạng)"]
  V --> F
  F --> R["Rerank top 30–50"]
  R --> A["Top 5 cho LLM"]
```

- **Full-text** bắt đúng từ, mã, tên riêng; **vector** bắt đồng nghĩa và cách diễn đạt khác. Mỗi bên trượt đúng chỗ bên kia giỏi.
- Điểm hai bên không cùng thang; ghép theo **hạng** bằng **Reciprocal Rank Fusion**, `k = 60`.
- **Rerank** bằng cross-encoder chính xác hơn nhưng chậm: chỉ chạy trên 30–50 ứng viên đã ghép.
- Đo bằng **recall@k** và **MRR** trên tập câu hỏi thật, không chỉnh trọng số bằng cảm giác.
- Dữ liệu đã ở PostgreSQL thì làm trong một câu SQL; cần sửa lỗi gõ, facet thì Elasticsearch.

**Đọc tiếp nếu:** bot RAG của bạn trả lời sai khi người dùng gõ mã lỗi.
:::

::::sheet
### Hai nhánh tìm kiếm
| | Full-text (từ khoá) | Vector (ngữ nghĩa) |
| --- | --- | --- |
| Giỏi | mã, số, tên riêng, từ hiếm | đồng nghĩa, diễn đạt khác, khác ngôn ngữ |
| Trượt | "chống nước" vs "không thấm" | "E1042" vs "E1024" |
| PostgreSQL | `tsvector`, `@@`, `ts_rank_cd` | pgvector `<=>` |

### Reciprocal Rank Fusion
Mỗi tài liệu: `score = Σ 1 / (k + hạng)` trên các nhánh nó xuất hiện. `k = 60` là mặc định thường dùng (Elasticsearch `rank_constant` mặc định 60). Không cần normalize điểm.

### Rerank
Cross-encoder đọc cặp (câu hỏi, tài liệu) cùng lúc, chính xác hơn so vector riêng lẻ. Chạy trên 30–50 ứng viên, có timeout và fallback về thứ tự RRF.

### Ghi nhớ
- Ghép theo hạng, không cộng điểm thô.
- Lọc quyền ở **cả hai** nhánh.
- Đo recall@k trước và sau mỗi thay đổi.
### Điểm phỏng vấn
- Vì sao cần hybrid? → Hai nhánh trượt ở chỗ khác nhau.
- Vì sao RRF? → Không cần cùng thang điểm, ít tham số.
- Rerank đặt ở đâu? → Sau khi ghép, trên vài chục ứng viên.
### Lỗi thường gặp
- Cộng `0,5 × bm25 + 0,5 × cosine`.
- Quên lọc tenant ở nhánh full-text.
- Rerank 500 ứng viên đồng bộ trong request.
::::

## 1. Vấn đề

Bot hỗ trợ dùng vector search. Khách hỏi "máy báo lỗi E1042", bot trả hướng dẫn của lỗi **E1024** vì hai đoạn gần như cùng nghĩa. Ô tìm kiếm từ khoá thì gõ "áo chống nước" không ra "áo mưa không thấm".

## 2. Ý chính

Tìm theo từ khoá so **ký tự**, tìm theo vector so **nghĩa gần đúng**. Model embedding nén cả đoạn thành một vector, nên "E1042" và "E1024" gần như cùng vị trí. Inverted index thì không biết "chống nước" và "không thấm" cùng nghĩa. Hai cách sai ở chỗ khác nhau, nên ghép lại sửa được phần lớn lỗi của nhau.

| Kiểu câu hỏi | Full-text | Vector |
| --- | --- | --- |
| Mã, số hiệu, SKU, tên hàm | tốt | kém |
| Đồng nghĩa, diễn đạt dài | kém | tốt |
| Tiếng Việt không dấu | tốt nếu bỏ dấu khi index | tuỳ model |

### 2.1 Ghép thế nào?

Điểm BM25 hay `ts_rank_cd` không có giới hạn trên; khoảng cách cosine nằm trong [0, 2]. Cộng hai thứ này thì một bên lấn át. **RRF** chỉ dùng hạng: đứng đầu cả hai nhánh được 2/61, đứng đầu một nhánh được 1/61. Mỗi nhánh phải lấy rộng (50) trước khi ghép.

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Chỉ full-text | mã, tên, log, câu ngắn chính xác | người dùng hỏi bằng câu tự nhiên |
| Hybrid RRF | mặc định cho RAG và ô tìm kiếm | chưa có tập đo, "thêm cho chắc" |
| Hybrid + rerank | top 5 quyết định câu trả lời, chịu thêm vài trăm ms | autocomplete cần dưới 50 ms |

**Recall@k**: tỉ lệ câu hỏi có tài liệu đúng trong top k. **MRR**: trung bình của 1/hạng tài liệu đúng đầu tiên.

## 3. Trong Java

Một câu SQL chạy hai nhánh trong CTE và ghép bằng RRF; lọc tenant ở **cả hai** nhánh.

```java
List<Long> hybridSearch(String tenant, String q, float[] v) {
    return jdbc.sql("""
        WITH kw AS (
          SELECT id, row_number() OVER (ORDER BY ts_rank_cd(tsv, query) DESC) AS r
          FROM chunk, websearch_to_tsquery('simple', f_unaccent(:q)) query
          WHERE tenant_id = :tenant AND tsv @@ query
          ORDER BY r LIMIT 50),
        vec AS (
          SELECT id, row_number() OVER (ORDER BY dist) AS r   -- khoảng cách: nhỏ là gần
          FROM (SELECT id, embedding <=> CAST(:v AS vector) AS dist
                FROM chunk WHERE tenant_id = :tenant
                ORDER BY dist LIMIT 50) t)                     -- HNSW chỉ phục vụ ASC LIMIT
        SELECT id FROM (
          SELECT id, 1.0 / (60 + r) AS s FROM kw
          UNION ALL SELECT id, 1.0 / (60 + r) FROM vec) u
        GROUP BY id ORDER BY sum(s) DESC LIMIT 30""")
        .param("tenant", tenant).param("q", q).param("v", v)
        .query(Long.class).list();
}
```

Cột `tsv` dùng cấu hình `simple` cộng `unaccent` để tìm không dấu. Elasticsearch có retriever `rrf` làm cùng việc.

::::deep[Rerank: cross-encoder, độ trễ, fallback]
Vector search dùng **bi-encoder**: câu hỏi và tài liệu được embed riêng. **Cross-encoder** đọc cả cặp trong một lần chạy model nên bắt được quan hệ chi tiết, đổi lại phải chạy một lần cho mỗi ứng viên.

Lựa chọn: API rerank của nhà cung cấp, model mở chạy nội bộ (họ bge-reranker), hoặc LLM chấm. Chỉ rerank 30–50 ứng viên; timeout ví dụ 300 ms, quá hạn thì dùng thứ tự RRF. Rerank lỗi không được làm cả request lỗi. Đo trước khi thêm: MRR tăng bao nhiêu, p95 thêm bao nhiêu.
::::

## 4. Làm việc với AI

**Giao cho AI:** CTE hybrid, migration cột `tsvector`, script tính recall@k và MRR từ tập đo, biến thể câu hỏi (không dấu, viết tắt, có mã).

**Tự kiểm trong code AI viết:**

- [ ] Nhánh vector sắp `<=>` **tăng dần**.
- [ ] Mỗi nhánh có `LIMIT` rộng (30–100) trước khi ghép.
- [ ] Điều kiện tenant và quyền có ở **cả hai** nhánh.
- [ ] Có số recall@k trước và sau thay đổi trên cùng tập đo.

## 5. Bài tập

### Bài 1: Nhánh vector AI viết

AI viết, mô tả "lấy 50 đoạn liên quan nhất để ghép RRF". Recall của hybrid **thấp hơn** chỉ full-text.

```sql
vec AS (
  SELECT id, row_number() OVER (ORDER BY dist DESC) AS r
  FROM (SELECT id, embedding <=> CAST(:v AS vector) AS dist
        FROM chunk WHERE tenant_id = :tenant
        ORDER BY dist DESC LIMIT 50) t)
```

Tìm lỗi.

::::deep[Lời giải Bài 1]
`<=>` trả **khoảng cách**, không phải độ giống. `DESC` đưa 50 đoạn **xa nhất** lên đầu, rồi RRF cộng chúng vào như tài liệu liên quan: nhánh vector chỉ thêm nhiễu.

Test: một case có đoạn gần như nguyên văn câu hỏi phải đứng hạng 1 ở nhánh vector. Sửa: bỏ cả hai `DESC`. Kèm theo: index HNSW chỉ phục vụ `ORDER BY embedding <=> ... ASC LIMIT n`, nên bản `DESC` còn quét cả bảng.
::::

### Bài 2: Rerank làm chậm

Sau khi thêm rerank, p95 `/search` từ 180 ms lên 1,4 s, 6% request timeout ở gateway (2 s). Trace: span `rerank` 1,1 s, mỗi request gửi 200 ứng viên; nhà cung cấp trả 429 lúc cao điểm. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
200 ứng viên đồng bộ là quá nhiều: thời gian tỉ lệ với số ứng viên, lượng gọi vượt quota nên bị 429, retry làm chậm thêm.

15 phút: tắt rerank bằng cờ cấu hình, quay về thứ tự RRF. Sửa gốc: cửa sổ rerank 30–50, timeout 300 ms với fallback về RRF, circuit breaker cho API rerank; đo lại MRR để chắc 50 ứng viên vẫn đủ.
::::

## Tóm tắt

- Full-text bắt mã và tên; vector bắt đồng nghĩa.
- Ghép theo hạng bằng RRF `k = 60`, mỗi nhánh lấy rộng.
- Lọc quyền ở cả hai nhánh.
- Rerank sau ghép, vài chục ứng viên, có timeout và fallback.
- Đo recall@k và MRR trước và sau mỗi thay đổi.

Đọc thêm: [Elasticsearch: analyzer, inverted index và mapping](/posts/elasticsearch-indexing-co-ban).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| hybrid search | /ˈhaɪbrɪd sɜːtʃ/ | tìm kiếm kết hợp từ khoá và vector | "Hybrid search fixed both the error-code and the synonym cases." |
| lexical search | /ˈlɛksɪkəl sɜːtʃ/ | tìm theo từ | "Lexical search is still the best for exact product codes." |
| reciprocal rank fusion | /rɪˈsɪprəkəl ræŋk ˈfjuːʒən/ | ghép danh sách theo nghịch đảo hạng | "Reciprocal rank fusion doesn't need the scores on the same scale." |
| reranker | /riːˈræŋkər/ | model sắp xếp lại kết quả | "We only send the top 50 candidates to the reranker." |
| cross-encoder | /krɒs ɪnˈkəʊdər/ | model đọc cặp câu hỏi–tài liệu cùng lúc | "A cross-encoder is more accurate but runs once per candidate." |
| recall at k | /rɪˈkɔːl æt keɪ/ | tỉ lệ có kết quả đúng trong top k | "Recall at 10 went from 68% to 84% with hybrid." |
| mean reciprocal rank | /miːn rɪˈsɪprəkəl ræŋk/ | trung bình nghịch đảo hạng đúng đầu tiên | "Reranking mainly improved mean reciprocal rank." |
