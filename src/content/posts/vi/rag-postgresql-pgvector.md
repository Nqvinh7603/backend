---
title: "RAG với PostgreSQL và pgvector: embedding, index HNSW và lọc theo quyền"
description: "Trả lời từ tài liệu nội bộ mà không lộ dòng người dùng không được xem: embedding và chunk, index HNSW của pgvector, vì sao lọc sau index làm mất kết quả, quyền đặt ở câu SQL chứ không ở prompt; cách duyệt code RAG do AI viết."
date: 2026-11-27
area: database
level: senior
access: pro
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

**Đọc tiếp nếu:** bạn sắp làm chatbot hỏi tài liệu.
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

## 1. Vấn đề

Bot hỏi đáp nội bộ có 40.000 tài liệu của 12 chi nhánh. Nhân viên Đà Nẵng hỏi "chính sách thưởng Tết" và nhận bảng lương thưởng của chi nhánh Hà Nội. Prompt có ghi "chỉ trả lời theo quyền của người dùng".

## 2. Ý chính

**RAG** (retrieval-augmented generation) có hai đường. Đường **nạp** chia tài liệu thành đoạn (chunk), đổi mỗi đoạn thành vector bằng model **embedding**, lưu kèm siêu dữ liệu quyền. Đường **hỏi** embed câu hỏi, lấy k đoạn có vector gần nhất, đưa vào prompt.

LLM không có khái niệm quyền; nó dùng mọi chữ có trong prompt. Rò rỉ xảy ra ở **bước tìm kiếm**: `SELECT` thiếu `WHERE tenant_id = ?`. Coi tìm kiếm vector là một câu SQL có `ORDER BY` khoảng cách; quy tắc phân quyền, index, kế hoạch truy vấn vẫn áp dụng. `tenant_id` lấy từ principal đã xác thực.

| Chỗ hỏng | Triệu chứng | Gốc rễ |
| --- | --- | --- |
| Lọc quyền trong prompt | lộ dữ liệu chi nhánh khác | model không thi hành quyền |
| Lọc sau index gần đúng | "không tìm thấy" dù tài liệu có | HNSW lọc `WHERE` sau khi quét |
| Đổi model embedding | kết quả tìm vô nghĩa | vector hai model không so được |

### 2.1 Lưu vector ở đâu?

| Lựa chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| pgvector, không index | mỗi tenant < 50.000 đoạn, cần recall 100% | cả bảng hàng triệu dòng, lọc lỏng |
| pgvector + **HNSW** | 100.000 đến vài triệu đoạn, dữ liệu đã ở PostgreSQL | RAM không chứa nổi index |
| Vector DB riêng | hàng trăm triệu vector, vận hành được thêm một hệ | cần join với bảng quyền trong cùng transaction |

## 3. Trong Java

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

Index `USING hnsw (embedding vector_cosine_ops)` chỉ dùng được cho `<=>`; viết `<->` là quét cả bảng. Spring AI gói việc này thành `PgVectorStore`; filter dựng bằng `FilterExpressionBuilder`, không ghép chuỗi.

::::deep[Lọc sau index, tham số HNSW và đổi model embedding]
- **Vì sao 5 kết quả còn 1**: HNSW trả `ef_search` (mặc định 40) ứng viên gần nhất trên **toàn bảng**, rồi mới áp `WHERE`. Điều kiện khớp 10% dòng thì còn khoảng 4; tenant chiếm 1% thường nhận 0.
- **Sửa**: `SET hnsw.iterative_scan = relaxed_order` (pgvector 0.8+) quét thêm tới `hnsw.max_scan_tuples`; partial index hoặc partition cho vài tenant lớn; tenant nhỏ thì lọc B-tree rồi quét chính xác (20.000 vector 1.536 chiều chỉ vài chục ms).
- **Giới hạn**: HNSW tối đa 2.000 chiều với `vector`, 4.000 với `halfvec`. `<=>` trả **khoảng cách** (1 − similarity): `similarityThreshold(0.8)` của Spring AI là khoảng cách ≤ 0,2.
- **Chia đoạn** 200–800 token, chồng 10–20%, cắt theo heading. Lưu `source` để trích nguồn.
- **Đổi quyền tài liệu** thì cập nhật `acl_groups` của mọi chunk trong cùng transaction: lý do lớn nhất để giữ vector cạnh dữ liệu gốc.
- **Đổi model embedding**: cột hoặc bảng mới, embed lại ở nền, chuyển truy vấn khi xong. Không trộn vector của hai model.
- Câu hỏi có mã chính xác ("lỗi E1042") thì vector tìm kém; kết hợp full-text.
::::

## 4. Làm việc với AI

**Giao cho AI:** code chia đoạn và nạp dữ liệu, migration schema, 50 cặp câu hỏi–đoạn đúng để đo recall.

**Tự kiểm:**

- [ ] Mọi truy vấn vector có điều kiện tenant và nhóm, lấy từ principal đã xác thực.
- [ ] Không ghép chuỗi filter từ input người dùng.
- [ ] Toán tử trong `ORDER BY` khớp ops class; `EXPLAIN` thấy index scan.
- [ ] Có test: user tenant A không bao giờ nhận chunk của tenant B, kể cả khi hỏi đúng nội dung của B.

## 5. Bài tập

### Bài 1: Duyệt endpoint "đã lọc theo phòng ban"

Tìm lỗi và viết test chứng minh.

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
- `dept` lấy từ query param: ai cũng gửi được `dept=hr`. Phòng ban phải lấy từ principal (`@AuthenticationPrincipal`).
- Ghép chuỗi: `dept=x' || dept != 'x` biến filter thành luôn đúng, đọc mọi phòng ban.
- Test: user phòng `sales` gọi `/ask?dept=hr` và `/ask?dept=x' || dept != 'x`; bắt prompt bằng một `ChatModel` giả, assert không chunk nào có `dept != sales`.
- Sửa: `b.eq("dept", principal.dept())` với `FilterExpressionBuilder`.
::::

### Bài 2: Đọc sự cố recall

Sau khi thêm điều kiện `tenant_id`, tỉ lệ "không có thông tin" tăng từ 4% lên 31%, gần như toàn ở tenant nhỏ; tenant lớn bình thường. `EXPLAIN` thấy `Index Scan using chunk_embedding_idx`. AI đề xuất "tăng `topK` lên 50". Chẩn đoán và sửa.

::::deep[Lời giải Bài 2]
- HNSW lấy 40 ứng viên gần nhất trên toàn bảng rồi mới lọc `tenant_id`; tenant nhỏ hiếm khi có đoạn nào trong 40 ứng viên. Tăng `topK` không đổi số ứng viên HNSW quét (do `ef_search` quyết định) và nhét thêm đoạn không liên quan vào prompt.
- Sửa nhanh: `SET hnsw.iterative_scan = relaxed_order` ở session hoặc `ALTER DATABASE`.
- Sửa gốc: tenant nhỏ lọc B-tree rồi quét chính xác; tenant lớn có partial index riêng. Đo lại recall bằng bộ câu hỏi chuẩn theo từng nhóm tenant.
::::

## Tóm tắt

- RAG: nạp (chia đoạn, embed, lưu quyền) và hỏi (embed, tìm k đoạn, prompt).
- Quyền nằm trong câu truy vấn, lấy từ principal; không nằm trong prompt.
- pgvector + HNSW đủ cho vài triệu đoạn khi dữ liệu đã ở PostgreSQL.
- HNSW lọc sau khi quét: bật iterative scan hoặc tách index cho tenant nhỏ.
- Toán tử khớp ops class; đổi model embedding là embed lại toàn bộ.

Đọc tiếp: [Tìm kiếm lai: full-text, vector và rerank](/posts/tim-kiem-lai-full-text-vector-rerank).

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
