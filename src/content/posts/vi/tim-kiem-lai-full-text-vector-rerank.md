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

Khách nhắn: "Máy báo lỗi E1042". Bot hỗ trợ tìm bằng vector và gửi lại hướng dẫn xử lý lỗi E1024, viết rất rành mạch, sai hoàn toàn. Cùng tuần đó, ở ô tìm kiếm của shop, vốn tìm theo từ khoá, có người gõ "áo chống nước" và không thấy món nào, dù kho còn đầy "áo mưa không thấm".

Hai công cụ khác nhau, hỏng theo hai kiểu khác nhau, và may là kiểu này lại đúng sở trường của kiểu kia.

## E1042 và E1024 trông giống hệt nhau

Tìm theo vector nén cả một đoạn văn thành một dãy số thể hiện nghĩa. Hai đoạn "cách xử lý lỗi E1042" và "cách xử lý lỗi E1024" gần như cùng nghĩa nên nằm sát nhau. Mã lỗi, mã hàng, tên hàm đều dễ bị như vậy.

Tìm theo từ khoá (full-text) thì so từng chữ. E1042 là E1042, không nhầm được. Nhưng nó không biết "chống nước" và "không thấm" là một. Tiếng Việt gõ không dấu thì nó làm tốt nếu lúc lập chỉ mục đã bỏ dấu sẵn.

Vậy câu hỏi của người dùng cứ đưa cho cả hai bên. Còn lại là ghép hai danh sách làm một.

## Ghép hai danh sách theo thứ hạng

Phản xạ đầu tiên là lấy nửa điểm bên này cộng nửa điểm bên kia. Khó ở chỗ hai loại điểm không cùng thước đo: điểm từ khoá có thể lên tới bao nhiêu cũng được, còn khoảng cách cosine chỉ từ 0 tới 2. Cộng vào thì một bên nuốt mất bên kia, và mỗi câu hỏi lại lệch một kiểu.

Reciprocal Rank Fusion bỏ điểm đi, chỉ giữ thứ hạng. Mỗi kết quả được 1/(60 + hạng) ở mỗi bên nó có mặt, rồi cộng lại. Đứng đầu cả hai bên được 2/61, đứng đầu một bên được 1/61. Số 60 là giá trị quen dùng, hiếm khi phải chỉnh.

```mermaid
flowchart LR
  Q["Câu hỏi"] --> K["Full-text<br/>top 50"]
  Q --> V["Vector<br/>top 50"]
  K --> F["RRF: Σ 1/(60 + hạng)"]
  V --> F
  F --> R["Rerank top 30–50"]
  R --> A["Top 5 cho LLM"]
```

Dữ liệu ở PostgreSQL thì cả hai nhánh nằm gọn trong một câu SQL:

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

Có hai chỗ dễ sót. Điều kiện `tenant_id` phải có ở cả hai nhánh, quên một bên là lộ dữ liệu khách khác. Và nhánh vector lấy 50 dòng trong khi index HNSW mặc định chỉ xét khoảng 40 ứng viên (`hnsw.ef_search`). pgvector 1.0 tự quét tiếp cho đủ, còn bản cũ thì đặt `ef_search` lên 100.

Nếu bạn còn cần sửa lỗi gõ hay đếm số kết quả theo từng bộ lọc thì Elasticsearch hợp hơn, và nó cũng có sẵn `rrf`.

## Đọc kỹ lại vài chục dòng đầu

Kết quả đúng thường đã nằm đâu đó trong 30 dòng đầu, chỉ là chưa lên tới 5 dòng đưa cho model. Rerank là đọc lại 30 tới 50 dòng ấy bằng một model kỹ hơn, gọi là cross-encoder. Nó đọc câu hỏi cùng lúc với từng tài liệu nên chính xác hơn so hai dãy số, đổi lại phải chạy một lần cho mỗi tài liệu.

Mình chỉ thêm bước này khi 5 dòng đầu quyết định câu trả lời và người dùng chịu được thêm vài trăm mili giây. Gợi ý lúc đang gõ thì không kịp. Khi thêm, đặt timeout khoảng 300 ms, quá hạn thì dùng luôn thứ tự cũ, đừng để rerank hỏng mà cả ô tìm kiếm hỏng theo.

## Năm mươi câu hỏi trước khi chỉnh gì

Mọi quyết định ở trên đều cần số để dựa vào, nếu không cả team sẽ thử vài câu rồi cãi nhau. Lấy chừng 50 câu hỏi thật, ghi tài liệu đúng cho từng câu, rồi đo hai con số. Recall@k là bao nhiêu phần trăm câu có tài liệu đúng trong k kết quả đầu. MRR cho biết nó đứng cao hay thấp: hạng 1 được 1 điểm, hạng 2 được nửa điểm, rồi lấy trung bình.

Ghép hai nhánh thường kéo recall lên. Rerank không thêm được tài liệu mới, nó chỉ đẩy MRR. Recall đang thấp mà đi thêm rerank là sửa nhầm chỗ.

## Bài tập

### Bài 1: Ghép vào lại tệ hơn

AI viết nhánh vector này, mô tả "lấy 50 đoạn liên quan nhất để ghép RRF". Đo ra thì recall sau khi ghép thấp hơn chỉ dùng full-text. Vì sao?

```sql
vec AS (
  SELECT id, row_number() OVER (ORDER BY dist DESC) AS r
  FROM (SELECT id, embedding <=> CAST(:v AS vector) AS dist
        FROM chunk WHERE tenant_id = :tenant
        ORDER BY dist DESC LIMIT 50) t)
```

::::deep[Lời giải Bài 1]
`<=>` trả về khoảng cách, càng nhỏ càng gần. Sắp `DESC` là lấy 50 đoạn xa câu hỏi nhất, rồi RRF cộng điểm cho chúng như thể chúng liên quan. Nhánh vector lúc này chỉ góp thêm rác.

Index HNSW cũng chỉ phục vụ chiều tăng dần có `LIMIT`, nên bản này còn quét cả bảng.

Sửa bằng cách bỏ cả hai chữ `DESC`. Để không lặp lại, thêm một test: có một đoạn gần như chép nguyên câu hỏi thì nó phải đứng hạng 1 ở nhánh vector.
::::

### Bài 2: Thêm rerank thì chậm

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
