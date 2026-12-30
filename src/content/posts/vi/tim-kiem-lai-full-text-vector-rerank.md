---
title: "Tìm kiếm lai: full-text, vector và rerank"
description: "Khách hỏi lỗi E1042, bot đưa hướng dẫn của lỗi E1024. Tìm theo nghĩa và tìm theo từ khoá mỗi bên mù một kiểu, ghép hai bên trong một câu SQL thì đỡ hẳn, và lúc nào mới đáng thêm bước rerank."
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
Tìm theo từ khoá bắt đúng mã và tên riêng nhưng không hiểu từ đồng nghĩa, tìm theo vector thì ngược lại. Cho cả hai cùng chạy, mỗi bên lấy 50 kết quả, rồi ghép theo thứ hạng bằng Reciprocal Rank Fusion. Rerank để sau, khi đã có một tập câu hỏi cho thấy nó đáng thêm vài trăm mili giây.
:::

::::sheet
### So sánh full-text search và vector search
| | Full-text (từ khoá) | Vector (ngữ nghĩa) |
| --- | --- | --- |
| Tìm tốt | mã, số, tên riêng, từ hiếm | đồng nghĩa, diễn đạt khác, khác ngôn ngữ |
| Tìm sai | gõ "chống nước", sót "không thấm" | nhầm "E1042" với "E1024" |
| PostgreSQL | `tsvector`, `@@`, `ts_rank_cd` | pgvector `<=>` |

### Ghép kết quả bằng Reciprocal Rank Fusion
**Reciprocal Rank Fusion** cộng `1 / (k + hạng)` của tài liệu ở mỗi nhánh có nó, nên không cần đưa điểm về cùng thang. Giá trị thường dùng là `k = 60`.

### Rerank bằng cross-encoder
**Cross-encoder** đọc câu hỏi cùng lúc với từng tài liệu nên chính xác hơn so hai vector. Chỉ chạy nó trên 30–50 ứng viên, quá timeout thì dùng thứ tự RRF.

### Ghi nhớ
- Ghép theo thứ hạng, đừng cộng điểm thô.
- Lọc quyền ở cả hai nhánh.
- Đo recall@k trước và sau mỗi thay đổi.
### Điểm phỏng vấn
- Vì sao cần hybrid search? → Full-text sót từ đồng nghĩa, vector nhầm mã.
- Vì sao dùng RRF? → Hai loại điểm không cần cùng thang.
- Rerank đặt ở đâu? → Sau bước ghép, trên vài chục ứng viên.
### Lỗi thường gặp
- Cộng `0,5 × bm25 + 0,5 × cosine` dù khác thang điểm.
- Quên lọc tenant ở nhánh full-text.
- Rerank 500 ứng viên ngay trong request.
::::

Khách nhắn: "Máy báo lỗi E1042". Bot hỗ trợ tìm bằng vector và gửi lại hướng dẫn xử lý lỗi E1024, rành mạch mà sai hoàn toàn. Cùng tuần đó, ô tìm kiếm theo từ khoá của shop không ra món nào cho "áo chống nước", dù kho còn đầy "áo mưa không thấm".

## Vector search nhầm mã lỗi, full-text search sót từ đồng nghĩa

**Vector hiểu nghĩa nhưng nhầm mã, từ khoá đúng mã nhưng sót từ đồng nghĩa, nên hãy tìm bằng cả hai.**

| | Vector | Từ khoá (full-text) |
| --- | --- | --- |
| Cách làm | Nén đoạn văn thành dãy số thể hiện nghĩa | So từng chữ |
| E1042 và E1024 | Nằm sát nhau, dễ nhầm | Không nhầm |
| "Chống nước" và "không thấm" | Hiểu là gần nghĩa | Không biết là một |

Cách này gọi là tìm kiếm lai (hybrid search). Tiếng Việt gõ không dấu thì nhánh từ khoá làm tốt nếu lúc lập chỉ mục đã bỏ dấu.

## Ghép kết quả bằng Reciprocal Rank Fusion

**Ghép hai danh sách theo thứ hạng, đừng cộng điểm, vì hai loại điểm không cùng thang đo.**

```mermaid
flowchart LR
  Q["Câu hỏi"] --> K["Full-text<br/>top 50"]
  Q --> V["Vector<br/>top 50"]
  K --> F["RRF: Σ 1/(60 + hạng)"]
  V --> F
  F --> R["Rerank top 30–50"]
  R --> A["Top 5 cho LLM"]
```

Điểm từ khoá không có giới hạn trên, khoảng cách cosine chỉ từ 0 tới 2. Cộng thẳng thì bên có điểm lớn lấn át bên kia. Reciprocal Rank Fusion chỉ giữ thứ hạng, mỗi bên cho 1/(60 + hạng):

- Đứng đầu cả hai bên: 2/61. Đứng đầu một bên: 1/61.
- Số 60 là giá trị quen dùng, hiếm khi phải chỉnh.

Dữ liệu ở PostgreSQL thì cả hai nhánh nằm trong một câu SQL:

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

- `tenant_id` phải có ở cả hai nhánh, quên một bên là lộ dữ liệu khách khác.
- Nhánh vector lấy 50 dòng, nhưng index HNSW mặc định chỉ xét khoảng 40 ứng viên (`hnsw.ef_search`). pgvector 1.0 tự quét tiếp, bản cũ thì đặt `ef_search` lên 100.
- Cần sửa lỗi gõ hay đếm kết quả theo bộ lọc thì Elasticsearch hợp hơn, và cũng có sẵn `rrf`.

## Rerank 30 tới 50 kết quả đầu bằng cross-encoder

**Rerank xếp lại vài chục kết quả đầu cho chính xác hơn, đổi lại mỗi lần tìm chậm thêm vài trăm mili giây.**

Model rerank (cross-encoder) đọc câu hỏi cùng lúc với từng tài liệu nên chính xác hơn so hai dãy số, nhưng phải chạy một lần cho mỗi tài liệu.

| Tình huống | Rerank? |
| --- | --- |
| 5 dòng đầu quyết định câu trả lời, người dùng chờ thêm được | Có, trên 30 tới 50 dòng đầu |
| Gợi ý lúc đang gõ | Không, cần nhanh hơn thế |

Đặt timeout khoảng 300 ms, quá hạn hoặc lỗi thì dùng thứ tự cũ.

## Đo recall@k và MRR bằng 50 câu hỏi thật

**Có chừng 50 câu hỏi thật kèm tài liệu đúng thì mới biết thay đổi nào làm kết quả tốt lên.**

| Số đo | Cho biết | Bước nào cải thiện |
| --- | --- | --- |
| Recall@k | Bao nhiêu phần trăm câu có tài liệu đúng trong k kết quả đầu | Ghép hai nhánh |
| MRR | Tài liệu đúng đứng cao hay thấp: hạng 1 được 1 điểm, hạng 2 nửa điểm, rồi lấy trung bình | Rerank |

Rerank chỉ đưa tài liệu đúng lên cao hơn, nên recall@5 cũng có thể tăng. Recall@50 đang thấp thì nó không giúp được, vì tài liệu đúng chưa có trong nhóm ứng viên.

## Bài tập

### Bài 1: Recall giảm sau khi ghép nhánh vector

AI viết nhánh vector này, mô tả "lấy 50 đoạn liên quan nhất để ghép RRF". Đo ra thì recall sau khi ghép thấp hơn chỉ dùng full-text. Vì sao?

```sql
vec AS (
  SELECT id, row_number() OVER (ORDER BY dist DESC) AS r
  FROM (SELECT id, embedding <=> CAST(:v AS vector) AS dist
        FROM chunk WHERE tenant_id = :tenant
        ORDER BY dist DESC LIMIT 50) t)
```

::::deep[Lời giải Bài 1]
`<=>` trả về khoảng cách, càng nhỏ càng gần. Sắp `DESC` là lấy 50 đoạn xa câu hỏi nhất, rồi RRF cộng điểm cho chúng như thể chúng liên quan. Nhánh vector lúc này chỉ góp thêm kết quả không liên quan.

Index HNSW cũng chỉ phục vụ chiều tăng dần có `LIMIT`, nên bản này còn quét cả bảng.

Sửa bằng cách bỏ cả hai chữ `DESC`. Để không lặp lại, thêm một test: có một đoạn gần như chép nguyên câu hỏi thì nó phải đứng hạng 1 ở nhánh vector.
::::

### Bài 2: Rerank làm p95 của /search tăng lên 1,4 giây

Sau khi thêm rerank, p95 của `/search` từ 180 ms lên 1,4 giây, và 6% request quá hạn 2 giây ở gateway. Trace cho thấy span `rerank` mất 1,1 giây, mỗi request gửi 200 ứng viên, giờ cao điểm nhà cung cấp trả 429. Bạn làm gì ngay, và sửa gốc thế nào?

::::deep[Lời giải Bài 2]
200 ứng viên là quá nhiều. Thời gian đi theo số ứng viên, và lượng gửi đi lớn nên chạm hạn mức của nhà cung cấp, bị 429 rồi thử lại càng chậm thêm.

Làm ngay: tắt rerank bằng cờ cấu hình, dùng thứ tự RRF.

Sửa gốc: chỉ gửi 30 tới 50 ứng viên, timeout 300 ms rồi quay về thứ tự RRF, thêm circuit breaker cho API rerank. Đo lại MRR để chắc 50 ứng viên vẫn đủ.
::::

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
