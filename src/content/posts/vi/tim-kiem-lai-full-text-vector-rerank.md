---
title: "Tìm kiếm lai: full-text, vector và rerank"
description: "Tìm theo từ khoá trượt từ đồng nghĩa, tìm theo vector trượt mã chính xác: ghép hai nhánh bằng Reciprocal Rank Fusion ngay trong PostgreSQL, rerank top 50 bằng cross-encoder, đo bằng recall@k thay vì cảm giác."
date: 2026-11-27
area: database
level: senior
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
  F --> R["Rerank top 50<br/>cross-encoder"]
  R --> T["Top 5"]
```

- Full-text bắt đúng từ, mã, tên riêng; vector bắt đồng nghĩa và cách diễn đạt khác. Mỗi bên trượt đúng chỗ bên kia giỏi.
- Điểm hai bên không cùng thang; ghép theo **hạng** bằng Reciprocal Rank Fusion, `k = 60`.
- Rerank bằng cross-encoder chính xác hơn nhưng chậm: chỉ chạy trên 30–50 ứng viên đã ghép.
- Đo bằng recall@k và MRR trên tập câu hỏi thật, không chỉnh trọng số bằng cảm giác.
- Dữ liệu đã ở PostgreSQL thì làm hết trong một câu SQL; cần sửa lỗi gõ, facet, nhiều ngôn ngữ thì Elasticsearch.

**Đọc tiếp nếu:** bot RAG của bạn trả lời sai khi người dùng gõ mã lỗi hay mã sản phẩm, hoặc ô tìm kiếm không ra "áo mưa" khi gõ "áo chống nước".
:::

::::sheet
### Hai nhánh tìm kiếm
| | Full-text (từ khoá) | Vector (ngữ nghĩa) |
| --- | --- | --- |
| Giỏi | mã, số, tên riêng, từ hiếm | đồng nghĩa, diễn đạt khác, khác ngôn ngữ |
| Trượt | "chống nước" vs "không thấm" | "E1042" vs "E1024" |
| PostgreSQL | `tsvector`, `@@`, `ts_rank_cd` | pgvector `<=>` |

### Reciprocal Rank Fusion
Mỗi tài liệu: `score = Σ 1 / (k + hạng)` trên các nhánh nó xuất hiện. `k = 60` là mặc định thường dùng (Elasticsearch `rank_constant` mặc định 60). Không cần chuẩn hoá điểm.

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

## 1. Vấn đề thật

Bot hỗ trợ dùng vector search. Khách hỏi "máy báo lỗi E1042", bot trả lời hướng dẫn của lỗi E1024 vì hai đoạn gần như giống nhau về nghĩa. Ô tìm kiếm cũ dùng từ khoá thì gõ "áo chống nước" không ra sản phẩm "áo mưa không thấm". Trên 300 câu hỏi thật, mỗi cách tìm đúng trong top 10 chưa tới 70%.

## 2. Vì sao một nhánh là không đủ

**Ý chính:** tìm theo từ khoá so **ký tự**, tìm theo vector so **nghĩa gần đúng**. Hai cách sai ở những chỗ khác nhau, nên ghép lại sửa được phần lớn lỗi của nhau.

```mermaid
flowchart TB
  A["'lỗi E1042'"] --> K1["Full-text: khớp đúng E1042 ✓"]
  A --> V1["Vector: E1024 gần nghĩa ✗"]
  B["'áo chống nước'"] --> K2["Full-text: không có từ 'chống' ✗"]
  B --> V2["Vector: 'áo mưa không thấm' ✓"]
```

Model embedding nén cả đoạn văn thành một vector; "E1042" và "E1024" chỉ khác hai ký tự nên gần như cùng vị trí. Inverted index thì chỉ biết từ nào có trong tài liệu, không biết "chống nước" và "không thấm" cùng nghĩa. Elasticsearch, OpenSearch, Vespa, Weaviate đều có chế độ hybrid vì lý do này.

| Kiểu câu hỏi | Full-text | Vector |
| --- | --- | --- |
| Mã, số hiệu, SKU, tên hàm | tốt | kém |
| Đồng nghĩa, diễn đạt dài | kém | tốt |
| Câu không dấu tiếng Việt | tốt nếu bỏ dấu khi index | tuỳ model |
| Câu hỏi khác ngôn ngữ tài liệu | kém | tốt với model đa ngôn ngữ |

## 3. Mô hình tư duy

**Ý chính:** tìm rộng bằng hai nhánh rẻ, ghép theo hạng, rồi mới dùng model đắt để sắp lại phần đầu danh sách.

Điểm BM25 hay `ts_rank_cd` không có giới hạn trên và đổi theo độ dài tài liệu; khoảng cách cosine nằm trong [0, 2]. Cộng có trọng số hai thứ này thì một bên lấn át bên kia. RRF chỉ dùng hạng: tài liệu đứng đầu ở cả hai nhánh được 2/61, đứng đầu một nhánh được 1/61.

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Chỉ full-text | mã, tên, log, câu hỏi ngắn chính xác | người dùng hỏi bằng câu tự nhiên |
| Chỉ vector | câu hỏi tự nhiên, ít mã | có mã, số hiệu, tên riêng quan trọng |
| Hybrid RRF | mặc định cho RAG và ô tìm kiếm | không đo được kết quả, chỉ "thêm cho chắc" |
| Hybrid + rerank | top 5 quyết định câu trả lời, chịu thêm vài trăm ms | autocomplete cần < 50 ms |
| Cộng điểm có trọng số | đã chuẩn hoá điểm và chỉnh trọng số trên tập đo | chưa có tập đo |

## 4. Trong Java

**Ý chính:** một câu SQL chạy hai nhánh trong CTE và ghép bằng RRF; Java chỉ truyền tham số. Lọc tenant ở **cả hai** nhánh.

```java
List<Long> hybridSearch(String tenant, String q, float[] v) {
    return jdbc.sql("""
        WITH kw AS (                                       -- nhánh full-text, top 50
          SELECT id, row_number() OVER (ORDER BY rank DESC) AS r
          FROM (SELECT id, ts_rank_cd(tsv, query) AS rank
                FROM chunk, websearch_to_tsquery('simple', f_unaccent(:q)) query
                WHERE tenant_id = :tenant AND tsv @@ query
                ORDER BY rank DESC LIMIT 50) k),
        vec AS (                                           -- nhánh vector, top 50 (dùng HNSW)
          SELECT id, row_number() OVER (ORDER BY dist) AS r
          FROM (SELECT id, embedding <=> CAST(:v AS vector) AS dist
                FROM chunk WHERE tenant_id = :tenant
                ORDER BY embedding <=> CAST(:v AS vector) LIMIT 50) v)
        SELECT id, SUM(1.0 / (60 + r)) AS score          -- Reciprocal Rank Fusion
        FROM (SELECT * FROM kw UNION ALL SELECT * FROM vec) both_lists
        GROUP BY id ORDER BY score DESC LIMIT 30
        """)
        .param("tenant", tenant).param("q", q).param("v", Arrays.toString(v))
        .query((rs, i) -> rs.getLong("id"))
        .list();
}
```

Ngôn ngữ khác: câu SQL dùng được nguyên văn từ Go, Python, Node. Elasticsearch có retriever `rrf` ghép một `standard` (BM25) với một `knn`. Đã kiểm với pgvector 0.8.x và tài liệu Elasticsearch về RRF.

::::deep[Full-text tiếng Việt trong PostgreSQL: cột tsvector và unaccent]
PostgreSQL không có từ điển tiếng Việt. Cấu hình `simple` (tách theo khoảng trắng, chữ thường) cộng `unaccent` để tìm không dấu là đủ dùng cho phần lớn trường hợp.

```sql
CREATE EXTENSION IF NOT EXISTS unaccent;

-- unaccent() không IMMUTABLE nên không dùng thẳng trong cột generated; bọc lại:
CREATE FUNCTION f_unaccent(text) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
  RETURN public.unaccent('public.unaccent'::regdictionary, $1);

ALTER TABLE chunk ADD COLUMN tsv tsvector
  GENERATED ALWAYS AS (to_tsvector('simple', f_unaccent(coalesce(text, '')))) STORED;
CREATE INDEX ON chunk USING gin (tsv);
```

- `websearch_to_tsquery` hiểu cú pháp quen thuộc: `"cụm chính xác"`, `-loại trừ`, `or`; không ném lỗi với input lạ như `to_tsquery`.
- Mã như `E1042` hay `SKU-889`: `simple` giữ nguyên token, nhưng dấu gạch có thể tách token; kiểm bằng `SELECT to_tsvector('simple', 'SKU-889')`.
- Cần sửa lỗi gõ ("ao mua" → "áo mưa" đã ổn nhờ unaccent, nhưng "aó mựa" thì không): `pg_trgm` với `similarity()` cho tên ngắn, hoặc chuyển sang Elasticsearch (xem [Elasticsearch: analyzer và inverted index](/posts/elasticsearch-indexing-co-ban)).
::::

::::deep[RRF chi tiết, cộng có trọng số và Elasticsearch]
- Công thức: với mỗi tài liệu d, `score(d) = Σ_nhánh 1 / (k + rank(d))`, hạng bắt đầu từ 1. `k` lớn làm phần đuôi danh sách có trọng lượng gần bằng phần đầu; `k = 60` là giá trị bài báo gốc (Cormack và cộng sự, 2009) dùng và là mặc định `rank_constant` của Elasticsearch.
- Mỗi nhánh lấy rộng (`rank_window_size`, ở đây 50) rồi mới ghép; lấy 5 mỗi nhánh thì RRF không có gì để ghép.
- Muốn nghiêng về một nhánh: nhân hệ số cho số hạng của nhánh đó (RRF có trọng số), chỉnh trên tập đo.
- Cộng điểm có trọng số chỉ đúng sau khi chuẩn hoá từng nhánh (min-max theo từng truy vấn). Cách này nhạy với điểm ngoại lai; RRF ít tham số hơn nên là điểm xuất phát tốt.

Elasticsearch:

```json
{
  "retriever": {
    "rrf": {
      "retrievers": [
        { "standard": { "query": { "match": { "text": "lỗi E1042" } } } },
        { "knn": { "field": "embedding", "query_vector": [0.12, -0.03], "k": 50, "num_candidates": 200 } }
      ],
      "rank_window_size": 50,
      "rank_constant": 60
    }
  }
}
```
::::

::::deep[Rerank: cross-encoder, độ trễ và fallback]
- Vector search dùng **bi-encoder**: câu hỏi và tài liệu được embed riêng, so bằng khoảng cách. **Cross-encoder** đọc cả cặp (câu hỏi, tài liệu) trong một lần chạy model nên bắt được quan hệ chi tiết, đổi lại phải chạy một lần cho mỗi ứng viên.
- Lựa chọn: API rerank của nhà cung cấp, model mở chạy nội bộ (họ bge-reranker), hoặc dùng LLM chấm. Spring AI 2.1 có `DocumentPostProcessor` gắn vào `RetrievalAugmentationAdvisor` (ví dụ `DecisionDocumentReranker`) để rerank sau khi lấy tài liệu.
- Ngân sách: chỉ rerank 30–50 ứng viên; đặt timeout (ví dụ 300 ms), quá hạn thì dùng thứ tự RRF. Rerank lỗi không được làm cả request lỗi.
- Đo trước khi thêm: rerank tăng MRR bao nhiêu trên tập đo, độ trễ p95 thêm bao nhiêu.

Chỉ số đo truy hồi:

| Chỉ số | Ý nghĩa |
| --- | --- |
| recall@k | tỉ lệ câu hỏi có tài liệu đúng nằm trong top k |
| MRR | trung bình 1/hạng của tài liệu đúng đầu tiên |
| nDCG@k | có tính mức độ liên quan và vị trí |

Tập đo dựng như tập vàng ở [Đánh giá output LLM](/posts/danh-gia-output-llm): câu hỏi thật, kèm id tài liệu đúng do người duyệt.
::::

## 5. Làm việc với AI

**Ý chính:** AI viết câu SQL hybrid và harness đo nhanh; bạn phải tự kiểm chiều sắp xếp, lọc quyền ở cả hai nhánh và cách ghép điểm.

**Giao cho AI:** viết CTE hybrid, migration cột `tsvector`, script tính recall@k và MRR từ tập đo, sinh biến thể câu hỏi (không dấu, viết tắt, có mã).

**Tự kiểm trong code AI viết:**

- [ ] Nhánh vector sắp `<=>` **tăng dần** (khoảng cách nhỏ là gần).
- [ ] Mỗi nhánh có `LIMIT` rộng (30–100) trước khi ghép.
- [ ] Ghép theo hạng (RRF) hoặc điểm đã chuẩn hoá, không cộng điểm thô.
- [ ] Điều kiện tenant và quyền có ở **cả hai** nhánh.
- [ ] Rerank có timeout và fallback, chỉ chạy trên vài chục ứng viên.
- [ ] Có số recall@k trước và sau thay đổi trên cùng tập đo.

**Prompt mẫu:**

```text
Bảng chunk có cột tsv (tsvector) và embedding (vector(1536)), lọc theo tenant_id.
1. Viết câu SQL hybrid dùng RRF k=60, mỗi nhánh top 50, trả về top 30.
2. Giải thích chiều ORDER BY của từng nhánh và vì sao.
3. Viết script đọc eval.jsonl (câu hỏi, id đúng), in recall@5, recall@20, MRR
   cho: chỉ full-text, chỉ vector, hybrid.
Không thêm rerank cho tới khi có số.
```

## 6. Bài tập thời AI

**Ý chính:** luyện phán đoán: tìm lỗi trong câu SQL hybrid, chọn nơi làm tìm kiếm, đọc sự cố độ trễ.

### Bài 1: Duyệt câu SQL AI viết

AI viết nhánh vector dưới đây, mô tả "lấy 50 đoạn liên quan nhất để ghép RRF". Recall của hybrid **thấp hơn** chỉ full-text. Tìm lỗi.

```sql
vec AS (
  SELECT id, row_number() OVER (ORDER BY dist DESC) AS r
  FROM (SELECT id, embedding <=> CAST(:v AS vector) AS dist
        FROM chunk WHERE tenant_id = :tenant
        ORDER BY embedding <=> CAST(:v AS vector) DESC LIMIT 50) v)
```

::::deep[Lời giải Bài 1]
`<=>` trả về **khoảng cách**, không phải độ giống. `DESC` đưa 50 đoạn **xa nhất** lên đầu, rồi RRF cộng chúng vào như tài liệu liên quan. Hybrid tệ hơn full-text vì nhánh vector thêm nhiễu.

Test chứng minh: một case có đoạn trùng gần như nguyên văn câu hỏi phải đứng hạng 1 ở nhánh vector. Sửa: bỏ cả hai `DESC`. Kèm theo: index HNSW chỉ phục vụ `ORDER BY embedding <=> ... ASC LIMIT n`, nên bản `DESC` còn quét cả bảng. Cũng vì thế mà `row_number()` phải nằm ở truy vấn ngoài: đặt window function thẳng trên bảng thì planner phải đọc mọi dòng.
::::

### Bài 2: Chọn nơi làm tìm kiếm

Shop có 2 triệu sản phẩm, dữ liệu ở PostgreSQL. Cần: tìm không dấu, sửa lỗi gõ, facet theo hãng và khoảng giá, gợi ý khi đang gõ, cộng phần "hỏi bằng câu tự nhiên". AI đề xuất (A) hybrid trong PostgreSQL như mục 4, hoặc (B) Elasticsearch với BM25 + `knn` + retriever `rrf`, đồng bộ từ PostgreSQL bằng CDC. Chọn và nêu điều kiện đổi ý.

::::deep[Lời giải Bài 2]
Chọn **B**. Sửa lỗi gõ (fuzzy), facet (aggregation), gợi ý khi gõ và analyzer tiếng Việt là việc Elasticsearch làm sẵn; dựng lại trong PostgreSQL tốn công và chậm hơn ở 2 triệu dòng với nhiều facet. Cái giá: một hệ nữa phải vận hành, dữ liệu trễ vài giây qua CDC.

Đổi sang A khi: chỉ cần RAG nội bộ (không facet, không gợi ý khi gõ), dữ liệu cần lọc quyền phức tạp trong cùng transaction, hoặc team không đủ người vận hành Elasticsearch.
::::

### Bài 3: Đọc sự cố

Sau khi thêm rerank: p95 của `/search` từ 180 ms lên 1,4 s, 6% request timeout ở gateway (2 s). Trace: span `rerank` chiếm 1,1 s, mỗi request gửi 200 ứng viên; nhà cung cấp rerank trả 429 lúc cao điểm. Chẩn đoán, việc trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 3]
Rerank 200 ứng viên đồng bộ là quá nhiều: thời gian tỉ lệ với số ứng viên, và lượng gọi vượt quota nên bị 429, client retry làm chậm thêm.

15 phút: tắt rerank bằng cờ cấu hình, quay về thứ tự RRF. Sửa gốc: giảm cửa sổ rerank xuống 30–50. Đặt timeout 300 ms và fallback về RRF; circuit breaker cho API rerank (xem [Timeout, retry và circuit breaker](/posts/timeout-retry-va-circuit-breaker)); đo lại MRR để chắc 50 ứng viên vẫn đủ.
::::

## Ghi nhớ

- [ ] Giải thích được full-text và vector trượt ở đâu, cho ví dụ.
- [ ] Viết được câu SQL hybrid RRF trong PostgreSQL, lọc quyền ở cả hai nhánh.
- [ ] Giải thích được vì sao không cộng điểm thô và `k = 60` nghĩa là gì.
- [ ] Đặt rerank đúng chỗ: sau ghép, vài chục ứng viên, có timeout và fallback.
- [ ] Đo recall@k và MRR trước và sau mỗi thay đổi.
- [ ] Duyệt câu SQL hybrid AI viết theo checklist mục 5, nhất là chiều `ORDER BY`.

## Tham khảo

- [pgvector README: Hybrid search](https://github.com/pgvector/pgvector#hybrid-search) (gợi ý dùng cùng full-text, ghép bằng RRF hoặc cross-encoder)
- [Elasticsearch: Reciprocal rank fusion](https://www.elastic.co/docs/reference/elasticsearch/rest-apis/reciprocal-rank-fusion) (`rank_constant` mặc định 60)
- [PostgreSQL: Full Text Search](https://www.postgresql.org/docs/current/textsearch.html), [unaccent](https://www.postgresql.org/docs/current/unaccent.html)

Bài liên quan: [Elasticsearch: analyzer, inverted index và mapping](/posts/elasticsearch-indexing-co-ban).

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
