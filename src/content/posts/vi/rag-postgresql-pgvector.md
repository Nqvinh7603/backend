---
title: "RAG với PostgreSQL và pgvector: embedding, index HNSW và lọc theo quyền"
description: "Trả lời từ tài liệu nội bộ mà không lộ dòng người dùng không được xem: embedding và chunk, index HNSW của pgvector, vì sao lọc sau index làm mất kết quả, quyền đặt ở câu SQL chứ không ở prompt; cách duyệt code RAG do AI viết."
date: 2026-11-27
area: database
level: senior
kind: concept
series: backend-advanced
tags: [rag, pgvector, embedding, hnsw, vector-search, postgresql, spring-ai]
coverIcon: "postgresql"
---

> Cụm bài **Backend thời AI**: [1. Gọi LLM từ backend](/posts/goi-llm-tu-backend) · [2. Chi phí và độ trễ LLM API](/posts/chi-phi-va-do-tre-llm-api) · [3. Prompt injection và bảo mật ứng dụng LLM](/posts/prompt-injection-va-bao-mat-ung-dung-llm) · [4. Duyệt code AI viết](/posts/duyet-code-ai-viet) · **5. RAG với pgvector** · [6. Tìm kiếm lai](/posts/tim-kiem-lai-full-text-vector-rerank) · [7. Observability cho LLM call](/posts/observability-cho-llm-call) · [8. Đánh giá output LLM](/posts/danh-gia-output-llm) · [9. Gọi tool và agent](/posts/goi-tool-va-agent-trong-backend) · [10. Codebase thân thiện với AI agent](/posts/codebase-than-thien-voi-ai-agent)

:::summary
```mermaid
flowchart LR
  Q["Câu hỏi + user"] --> E["Embed câu hỏi"]
  E --> S["SQL: WHERE quyền<br/>ORDER BY khoảng cách"]
  S --> P["Prompt + 5 đoạn"]
  P --> L["LLM trả lời, trích nguồn"]
```

- RAG: tìm đoạn tài liệu gần câu hỏi nhất, nhét vào prompt, để LLM trả lời có trích nguồn.
- Chữ nào đã vào prompt thì model đều nói ra được; quyền phải lọc **trong câu truy vấn**, không trong prompt.
- pgvector đủ cho vài triệu đoạn nếu dữ liệu đã ở PostgreSQL: một transaction, một backup, join được với bảng quyền.
- Index HNSW lọc `WHERE` **sau** khi quét: lọc chặt thì 5 kết quả còn 1; bật `hnsw.iterative_scan` hoặc tách index.
- Đổi model embedding là phải embed lại toàn bộ; lưu tên model cạnh vector.

**Đọc tiếp nếu:** bạn sắp làm chatbot "hỏi tài liệu công ty", hoặc đang duyệt code RAG AI viết có `similaritySearch` mà không thấy chữ `tenant`.
:::

::::sheet
### RAG là gì
**Retrieval-augmented generation**: tìm tài liệu liên quan trước, rồi mới gọi LLM với tài liệu đó trong prompt. Hai đường: **nạp** (chia đoạn, embed, lưu) và **hỏi** (embed câu hỏi, tìm gần nhất, gọi LLM).

- **Embedding**: vector số thực (768–3072 chiều) biểu diễn nghĩa của đoạn văn
- **Chunk**: đoạn 200–800 token, chồng nhau 10–20%
- Khoảng cách cosine: toán tử `<=>`; L2: `<->`; tích vô hướng âm: `<#>`

### Index trong pgvector
| Index | Hợp khi |
| --- | --- |
| Không index (quét chính xác) | < 50.000 dòng sau khi lọc |
| HNSW | mặc định; recall tốt, build chậm, tốn RAM |
| IVFFlat | build nhanh, cần dữ liệu có sẵn để chia cụm |

### Lọc theo quyền
Index gần đúng lọc `WHERE` **sau** khi quét `hnsw.ef_search` (mặc định 40) ứng viên. Điều kiện khớp 10% dòng thì trung bình chỉ còn ~4 kết quả.

```sql
SET hnsw.iterative_scan = relaxed_order; -- pgvector 0.8+
```

### Ghi nhớ
- Quyền nằm trong SQL, lấy từ principal đã xác thực.
- Lưu `embedding_model` cạnh vector.
- Vector index tối đa 2.000 chiều (`vector`), 4.000 (`halfvec`).
### Điểm phỏng vấn
- Vì sao không để LLM tự lọc quyền? → Thứ đã vào prompt đều có thể bị lộ.
- Lọc làm mất kết quả? → Index lọc sau quét; iterative scan, partial index, partition.
- Khi nào cần vector DB riêng? → Hàng trăm triệu vector, hoặc tải tìm kiếm làm chậm OLTP.
### Lỗi thường gặp
- Lấy `tenant` từ request param thay vì từ token.
- Ghép chuỗi filter từ input người dùng.
- Trộn vector của hai model embedding trong một cột.
::::

## 1. Vấn đề thật

Bot hỏi đáp nội bộ có 40.000 tài liệu của 12 chi nhánh. Một nhân viên chi nhánh Đà Nẵng hỏi "chính sách thưởng Tết" và nhận được bảng lương thưởng của chi nhánh Hà Nội, có trích nguồn hẳn hoi. Prompt có ghi "chỉ trả lời theo quyền của người dùng".

## 2. Vì sao lộ dữ liệu

**Ý chính:** LLM không có khái niệm quyền; nó dùng mọi chữ có trong prompt. Rò rỉ xảy ra ở bước tìm kiếm, trước khi model được gọi.

```mermaid
flowchart TB
  subgraph Nap["Nạp (offline)"]
    D["Tài liệu + ACL"] --> C["Chia đoạn"] --> V["Embed"] --> T[("chunk: text, embedding,<br/>tenant_id, acl_groups")]
  end
  subgraph Hoi["Hỏi (mỗi request)"]
    U["User đã xác thực"] --> Q["Embed câu hỏi"]
    Q --> R["Tìm k đoạn gần nhất<br/>CHỈ trong phạm vi quyền"]
    T --> R
    R --> M["Prompt"] --> L["LLM"]
  end
```

RAG gồm hai đường. Đường nạp chia tài liệu thành đoạn (chunk), đổi mỗi đoạn thành vector bằng model embedding và lưu kèm siêu dữ liệu quyền. Đường hỏi embed câu hỏi, lấy k đoạn có vector gần nhất rồi đưa vào prompt.

Lỗi này giống mọi lỗi phân quyền khác: `SELECT` thiếu `WHERE tenant_id = ?`. Elasticsearch, Pinecone hay Qdrant đều gặp y hệt. Ba chỗ hay hỏng:

| Chỗ hỏng | Triệu chứng | Gốc rễ |
| --- | --- | --- |
| Lọc quyền trong prompt | lộ dữ liệu chi nhánh khác | model không thi hành quyền |
| Lọc sau index gần đúng | "không tìm thấy" dù tài liệu có | HNSW lọc `WHERE` sau khi quét |
| Đổi model embedding | kết quả tìm vô nghĩa | vector hai model không so được với nhau |

## 3. Mô hình tư duy

**Ý chính:** coi tìm kiếm vector là một câu SQL có `ORDER BY` khoảng cách; mọi quy tắc phân quyền, index và kế hoạch truy vấn vẫn áp dụng.

Ba câu hỏi trước khi chọn: dữ liệu gốc nằm đâu, bao nhiêu vector **sau khi lọc quyền**, và tải tìm kiếm có làm chậm giao dịch chính không.

| Lựa chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| pgvector, không index | mỗi tenant < 50.000 đoạn; cần recall 100% | cả bảng hàng triệu dòng, lọc lỏng |
| pgvector + HNSW | 100.000 đến vài triệu đoạn, dữ liệu đã ở PostgreSQL | RAM không chứa nổi index |
| pgvector + partition hoặc partial index theo tenant | ít tenant lớn, lọc chặt | hàng nghìn tenant nhỏ |
| Vector DB riêng | hàng trăm triệu vector, team vận hành được thêm một hệ | cần join với bảng quyền trong cùng transaction |

Quy tắc quyền: `tenant_id` và nhóm được xem lấy từ principal đã xác thực (JWT, session), không bao giờ từ body hay câu hỏi.

## 4. Trong Java

**Ý chính:** một câu SQL với `JdbcClient` là đủ, và nhìn thấy rõ điều kiện quyền. Spring AI gói cùng việc đó thành `VectorStore`.

```java
record Chunk(long id, String text, String source) {}

List<Chunk> search(Principal user, float[] q) {
    return jdbc.sql("""
            SELECT id, text, source FROM chunk
            WHERE tenant_id = :tenant
              AND acl_groups && CAST(:groups AS text[])   -- giao nhau với nhóm của user
              AND embedding_model = 'text-embedding-3-small'
            ORDER BY embedding <=> CAST(:q AS vector)      -- cosine distance
            LIMIT 5
            """)
        .param("tenant", user.tenantId())                  // từ token, không từ request
        .param("groups", user.groups().toArray(String[]::new))
        .param("q", Arrays.toString(q))                    // "[0.1, 0.2, ...]"
        .query(Chunk.class)
        .list();
}
```

Ngôn ngữ khác: Python có `pgvector-python` cho psycopg và SQLAlchemy; Go dùng `pgvector-go`; Node.js có gói `pgvector` cho `pg`. Câu SQL giữ nguyên. Đã kiểm với pgvector 0.8.x, PostgreSQL 17–18 và tài liệu Spring AI 2.1.

::::deep[Schema, index HNSW và các tham số]

```sql
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE chunk (
  id              bigserial PRIMARY KEY,
  tenant_id       text      NOT NULL,
  acl_groups      text[]    NOT NULL,
  source          text      NOT NULL,          -- đường dẫn tài liệu để trích nguồn
  text            text      NOT NULL,
  embedding_model text      NOT NULL,
  embedding       vector(1536) NOT NULL
);

CREATE INDEX ON chunk USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);          -- giá trị mặc định
CREATE INDEX ON chunk (tenant_id);
CREATE INDEX ON chunk USING gin (acl_groups);
```

| Tham số | Mặc định | Tăng lên thì |
| --- | --- | --- |
| `m` | 16 | recall tốt hơn, index to hơn |
| `ef_construction` | 64 | build chậm hơn, graph tốt hơn |
| `hnsw.ef_search` (lúc truy vấn) | 40 | recall tốt hơn, truy vấn chậm hơn |
| `hnsw.max_scan_tuples` (iterative scan) | 20.000 | quét thêm trước khi dừng |

- Toán tử phải khớp ops class: index `vector_cosine_ops` chỉ dùng được cho `<=>`. Viết `ORDER BY embedding <-> ...` thì planner bỏ index và quét cả bảng.
- `<=>` trả về **khoảng cách** cosine (1 − similarity). `similarityThreshold(0.8)` của Spring AI là similarity, tức khoảng cách ≤ 0,2.
- Index HNSW tối đa 2.000 chiều với `vector`, 4.000 với `halfvec`. Model 3.072 chiều: lưu `halfvec(3072)` hoặc giảm chiều nếu model hỗ trợ.
- Build index sau khi nạp dữ liệu nhanh hơn nhiều so với tạo index rồi insert. Tăng `maintenance_work_mem` để graph nằm gọn trong RAM khi build.
- Kiểm tra kế hoạch bằng `EXPLAIN ANALYZE` (xem [EXPLAIN ANALYZE trên PostgreSQL](/posts/explain-analyze-postgres-thuc-hanh)): phải thấy `Index Scan using chunk_embedding_idx`.
::::

::::deep[Lọc sau index: vì sao 5 kết quả còn 1, và ba cách sửa]
Index gần đúng (HNSW, IVFFlat) trả về `ef_search` ứng viên gần nhất, **rồi** PostgreSQL mới áp `WHERE`. Theo README của pgvector, với `ef_search = 40` và điều kiện khớp 10% số dòng, trung bình chỉ còn khoảng 4 dòng. Tenant nhỏ (1% dữ liệu) thường nhận 0 kết quả, bot trả lời "không có thông tin".

| Cách | Khi nào | Lưu ý |
| --- | --- | --- |
| `SET hnsw.iterative_scan = relaxed_order` (0.8.0+) | mặc định nên bật | quét thêm tới `hnsw.max_scan_tuples`; kết quả có thể lệch thứ tự nhẹ, bọc bằng subquery `ORDER BY` lại nếu cần |
| Partial index hoặc partition theo tenant | vài tenant lớn | mỗi index nhỏ, lọc gần như miễn phí |
| Bỏ index, quét chính xác sau lọc B-tree | tenant nhỏ | 20.000 vector 1.536 chiều quét trong vài chục ms |

`strict_order` giữ đúng thứ tự khoảng cách nhưng chậm hơn. Planner có thể tự chọn B-tree `tenant_id` rồi quét chính xác khi lọc rất chặt; kiểm bằng `EXPLAIN`.
::::

::::deep[Cùng việc đó bằng Spring AI: PgVectorStore và QuestionAnswerAdvisor]
Starter `spring-ai-starter-vector-store-pgvector` tạo bảng `vector_store (id uuid, content text, metadata json, embedding vector(1536))` khi bật `spring.ai.vectorstore.pgvector.initialize-schema=true` (mặc định `false`). Mặc định `index-type: HNSW`, `distance-type: COSINE_DISTANCE`.

```java
FilterExpressionBuilder b = new FilterExpressionBuilder();
Filter.Expression scope = b.and(
        b.eq("tenant", user.tenantId()),               // từ principal
        b.in("dept", user.departments().toArray())).build();  // dept của tài liệu thuộc các phòng user được xem

String answer = chatClient.prompt()
        .user(question)
        .advisors(QuestionAnswerAdvisor.builder(vectorStore)
                .searchRequest(SearchRequest.builder()
                        .topK(5).similarityThreshold(0.75)
                        .filterExpression(scope).build())
                .build())
        .call()
        .content();
```

- Có thể đặt filter lúc chạy bằng `a.param(QuestionAnswerAdvisor.FILTER_EXPRESSION, "...")`, nhưng đó là **chuỗi**. Ghép input người dùng vào chuỗi này là injection y như ghép SQL; dùng `FilterExpressionBuilder`.
- `RetrievalAugmentationAdvisor` với `VectorStoreDocumentRetriever.builder().filterExpression(() -> ...)` nhận một `Supplier`, hợp để lấy tenant từ context mỗi request.
- Metadata của PgVectorStore là cột `json`, filter dịch sang JSONPath. Lọc quyền nặng thì bảng riêng với cột `tenant_id` thật và index B-tree vẫn dễ kiểm hơn.
::::

::::deep[Chia đoạn, trích nguồn và đổi model embedding]
- Đoạn 200–800 token, chồng 10–20%, cắt theo heading và đoạn văn chứ không cắt giữa câu. Đoạn quá dài thì vector "loãng", quá ngắn thì mất ngữ cảnh.
- Lưu `source` (đường dẫn, số trang, heading) để trả lời có trích nguồn và người dùng tự kiểm được.
- Khi tài liệu đổi quyền, cập nhật `acl_groups` của mọi chunk trong cùng transaction với bảng tài liệu: đây là lý do lớn nhất để giữ vector cạnh dữ liệu gốc ở PostgreSQL.
- Đổi model embedding: tạo cột hoặc bảng mới, embed lại toàn bộ ở nền, chuyển truy vấn sang khi xong, rồi xoá cột cũ. Không trộn vector của hai model.
- Câu hỏi có mã chính xác ("lỗi E1042", "SKU-889") thì vector tìm kém; kết hợp full-text ở [Tìm kiếm lai](/posts/tim-kiem-lai-full-text-vector-rerank).
::::

## 5. Làm việc với AI

**Ý chính:** AI dựng pipeline RAG chạy được trong mười phút; thứ nó hay bỏ sót là phạm vi quyền, ops class khớp toán tử và recall khi lọc.

**Giao cho AI:** viết code chia đoạn và nạp dữ liệu, sinh migration schema, sinh 50 cặp câu hỏi–đoạn đúng để đo recall (xem [Đánh giá output LLM](/posts/danh-gia-output-llm)).

**Tự kiểm trong code AI viết:**

- [ ] Mọi truy vấn vector có điều kiện tenant và nhóm, lấy từ principal đã xác thực.
- [ ] Không ghép chuỗi filter từ input người dùng.
- [ ] Toán tử trong `ORDER BY` khớp ops class của index; `EXPLAIN` thấy index scan.
- [ ] Có test: user tenant A không bao giờ nhận chunk của tenant B, kể cả khi hỏi đúng nội dung của B.
- [ ] Lọc chặt vẫn đủ k kết quả: đã bật iterative scan hoặc có index riêng.
- [ ] Có cột `embedding_model`; truy vấn chỉ so vector cùng model.
- [ ] Câu trả lời có trích `source`, và khi không tìm thấy thì nói "không có thông tin".

**Prompt mẫu:**

```text
Đây là bảng chunk và hàm search() của service RAG nhiều tenant.
1. Liệt kê mọi đường dữ liệu từ request tới câu SQL; tenant_id lấy từ đâu?
2. Index HNSW có được dùng không? Viết câu EXPLAIN để tôi chạy.
3. Với tenant chiếm 1% dữ liệu, k=5, ef_search mặc định: dự đoán số kết quả.
4. Viết test Testcontainers (pgvector/pgvector:pg17) chứng minh không lộ chéo tenant.
Chưa sửa code.
```

## 6. Bài tập thời AI

**Ý chính:** luyện phán đoán: tìm chỗ lộ quyền, chọn nơi lưu vector, đọc sự cố recall.

### Bài 1: Duyệt endpoint AI viết

AI sinh endpoint dưới đây, mô tả "đã lọc theo phòng ban, an toàn". Tìm lỗi và viết test chứng minh.

```java
@GetMapping("/ask")
String ask(@RequestParam String q, @RequestParam String dept) {
    var docs = vectorStore.similaritySearch(SearchRequest.builder()
            .query(q).topK(5)
            .filterExpression("dept == '" + dept + "'").build());
    return chat.prompt().user(q + "\n\n" + join(docs)).call().content();
}
```

::::deep[Lời giải Bài 1]
Hai lỗi, đều là lỗi phân quyền:

- `dept` lấy từ query param: ai cũng gửi được `dept=hr`. Phòng ban phải lấy từ principal (`@AuthenticationPrincipal`).
- Ghép chuỗi: `dept=x' || dept != 'x` biến filter thành luôn đúng, đọc mọi phòng ban.

Test: đăng nhập user phòng `sales`, gọi `/ask?dept=hr` và `/ask?dept=x' || dept != 'x`, assert không chunk nào có `dept != sales` lọt vào prompt (bắt prompt bằng một `ChatModel` giả). Sửa: `b.eq("dept", principal.dept())` với `FilterExpressionBuilder`.
::::

### Bài 2: Chọn nơi lưu vector

Hệ thống có 3 triệu chunk, 200 tenant, 30 truy vấn/giây giờ cao điểm; dữ liệu gốc và ACL ở PostgreSQL. AI đề xuất (A) pgvector cùng database, hoặc (B) Qdrant riêng, đồng bộ qua Kafka. Chọn và nêu điều gì làm bạn đổi ý.

::::deep[Lời giải Bài 2]
Chọn **A**. 3 triệu vector 1.536 chiều khoảng 18 GB thô (4 byte × 1.536 × 3 triệu), HNSW vừa với một máy 64 GB; 30 qps là tải nhỏ. Lợi lớn nhất: đổi quyền tài liệu và đổi `acl_groups` trong **một transaction**, không có khoảng lệch dữ liệu như khi đồng bộ qua Kafka.

Đổi sang B khi: số vector tới hàng trăm triệu, truy vấn vector làm p99 của giao dịch chính tăng rõ, hoặc cần tính năng database chuyên dụng (lượng tử hoá, sharding tự động). Bước giữa: read replica PostgreSQL chỉ phục vụ tìm kiếm.
::::

### Bài 3: Đọc sự cố

Sau khi thêm điều kiện `tenant_id`, tỉ lệ câu trả lời "không có thông tin" tăng từ 4% lên 31%, gần như toàn ở tenant nhỏ. Tenant lớn vẫn bình thường. `EXPLAIN` cho thấy `Index Scan using chunk_embedding_idx`. Chẩn đoán và sửa.

::::deep[Lời giải Bài 3]
HNSW lấy 40 ứng viên gần nhất trên **toàn bảng** rồi mới lọc `tenant_id`; tenant nhỏ hiếm khi có đoạn nào trong 40 ứng viên đó. Sửa nhanh: `SET hnsw.iterative_scan = relaxed_order` (pgvector 0.8+) ở mức session hoặc `ALTER DATABASE`. Sửa gốc: tenant nhỏ quét chính xác sau lọc B-tree, tenant lớn có partial index riêng. Thêm chỉ số "tỉ lệ truy vấn trả < k kết quả" theo tenant vào dashboard (xem [Observability cho LLM call](/posts/observability-cho-llm-call)).
::::

## Ghi nhớ

- [ ] Vẽ được hai đường nạp và hỏi của RAG.
- [ ] Giải thích được vì sao quyền phải nằm trong câu truy vấn, không trong prompt.
- [ ] Viết được câu SQL pgvector có lọc tenant, đúng toán tử với ops class.
- [ ] Giải thích được lọc sau index và ba cách sửa (iterative scan, partial index, quét chính xác).
- [ ] Biết khi nào pgvector đủ, khi nào cần vector DB riêng.
- [ ] Duyệt code RAG AI viết theo checklist ở mục 5, đòi test chống lộ chéo tenant.

## Tham khảo

- [pgvector README](https://github.com/pgvector/pgvector) (HNSW, iterative index scans, filtering, giới hạn chiều)
- [Spring AI: PGvector](https://docs.spring.io/spring-ai/reference/api/vectordbs/pgvector.html), [Spring AI: RAG](https://docs.spring.io/spring-ai/reference/api/retrieval-augmented-generation.html)

Bài liên quan: [Chọn database](/posts/chon-database-sql-nosql-newsql), [Index bên trong: B-tree, clustered, heap](/posts/index-ben-trong-b-tree-clustered-heap), [Phân quyền RBAC, SSO và OAuth2](/posts/phan-quyen-rbac-sso-va-oauth2).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| retrieval-augmented generation | /rɪˈtriːvəl ɔːɡˈmɛntɪd ˌdʒɛnəˈreɪʃən/ | sinh câu trả lời có tìm tài liệu trước | "RAG lets the model answer from our documents instead of its training data." |
| embedding | /ɪmˈbɛdɪŋ/ | vector biểu diễn nghĩa | "We store the embedding next to the chunk and its ACL." |
| chunk | /tʃʌŋk/ | đoạn tài liệu | "Chunks are 500 tokens with 15% overlap." |
| approximate nearest neighbour | /əˈprɒksɪmət ˈnɪərɪst ˈneɪbər/ | tìm gần nhất gần đúng | "HNSW is an approximate nearest neighbour index, so recall isn't 100%." |
| recall | /rɪˈkɔːl/ | tỉ lệ tìm ra đúng thứ cần tìm | "Recall dropped for small tenants after we added the filter." |
| post-filtering | /pəʊst ˈfɪltərɪŋ/ | lọc sau khi quét index | "Post-filtering is why the query returned one row instead of five." |
| tenant isolation | /ˈtɛnənt ˌaɪsəˈleɪʃən/ | tách dữ liệu giữa khách hàng | "Tenant isolation is enforced in SQL, never in the prompt." |
