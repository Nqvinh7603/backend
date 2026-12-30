---
title: "RAG với PostgreSQL và pgvector: embedding, index HNSW và lọc theo quyền"
description: "Nhân viên Đà Nẵng hỏi thưởng Tết, bot đưa ra bảng lương của chi nhánh Hà Nội. Quyền xem tài liệu phải nằm trong câu SQL, và vì sao thêm điều kiện lọc xong thì index vector của pgvector có lúc trả thiếu kết quả."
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
RAG là tìm vài đoạn tài liệu gần câu hỏi nhất rồi đưa cho model đọc trước khi trả lời. Chữ nào đã vào prompt thì model đều có thể nói ra, nên ai được xem gì phải lọc ngay trong câu truy vấn. Dữ liệu đang ở PostgreSQL và có tới vài triệu đoạn thì pgvector là đủ, chỉ cần để ý chuyện index lọc sau khi quét.
:::

::::sheet
### RAG là gì
**RAG** (retrieval-augmented generation) tìm tài liệu liên quan trước, rồi đưa vào prompt cho LLM đọc. Luồng nạp chia đoạn, embed và lưu tài liệu. Luồng hỏi embed câu hỏi rồi tìm đoạn gần nhất.

- **Embedding** là vector số thực (768–3072 chiều) biểu diễn nghĩa của đoạn văn.
- **Chunk** là đoạn 200–800 token, hai đoạn liền nhau chồng 10–20%.
- Toán tử `<=>` tính khoảng cách cosine, `<->` tính L2, `<#>` tính tích vô hướng âm.

### Index HNSW và IVFFlat trong pgvector
| Index | Hợp khi |
| --- | --- |
| Không index (quét chính xác) | dưới 50.000 dòng sau khi lọc |
| HNSW | lựa chọn thường dùng; recall tốt, build chậm, tốn RAM |
| IVFFlat | cần build nhanh, đã có dữ liệu để chia cụm |

### Lọc theo quyền khi tìm bằng index HNSW
Index lấy `hnsw.ef_search` ứng viên (mặc định 40) rồi mới xét `WHERE`. Nếu không quét tiếp, điều kiện khớp 10% số dòng chỉ còn trung bình khoảng 4 kết quả.

```sql
SET hnsw.iterative_scan = strict_order; -- pgvector 0.8; từ 1.0 đã bật sẵn
```

### Ghi nhớ
- Lọc quyền trong SQL theo principal đã xác thực.
- Lưu `embedding_model` cạnh vector.
- Index tối đa 2.000 chiều (`vector`), 4.000 (`halfvec`).
### Điểm phỏng vấn
- Vì sao không để LLM tự lọc quyền? → Nội dung đã vào prompt đều có thể bị lộ.
- Vì sao thêm `WHERE` thì thiếu kết quả? → Index lọc sau khi quét; dùng iterative scan, partial index hoặc B-tree.
- Khi nào cần database vector riêng? → Khi có hàng trăm triệu vector, hoặc tìm kiếm làm chậm OLTP.
### Lỗi thường gặp
- Lấy `tenant` từ request param thay vì từ token.
- Ghép chuỗi điều kiện lọc từ dữ liệu người dùng gửi lên.
- Trộn vector của hai model embedding trong một cột.
::::

Công ty có 12 chi nhánh, 40.000 tài liệu nội bộ và một con bot trả lời từ số tài liệu đó. Một nhân viên Đà Nẵng hỏi "chính sách thưởng Tết", bot trả lời kèm bảng lương thưởng của chi nhánh Hà Nội. Prompt đã dặn "chỉ trả lời theo quyền của người dùng", nhưng lúc model đọc câu đó thì bảng lương đã nằm ngay bên dưới.

## RAG và cách lọc quyền trong câu SQL tìm tài liệu

**Lọc quyền bằng `WHERE` trong câu SQL tìm tài liệu, để đoạn người dùng không được xem không bao giờ vào prompt.**

```mermaid
flowchart LR
  Q["Câu hỏi + user"] --> E["Embed câu hỏi"]
  E --> S["SQL: WHERE quyền<br/>ORDER BY khoảng cách"]
  S --> P["Prompt + 5 đoạn"]
  P --> L["LLM trả lời, trích nguồn"]
```

RAG (retrieval-augmented generation) chạy như sau:

1. Từ trước, cắt tài liệu thành đoạn vài trăm token. Model embedding đổi mỗi đoạn thành một dãy số, gần nghĩa thì số gần nhau.
2. Đổi câu hỏi thành dãy số và tìm vài đoạn gần nhất.
3. Dán các đoạn đó vào prompt rồi gọi model.

Chỗ rò rỉ là bước 2: câu `SELECT` xếp theo khoảng cách mà thiếu `WHERE`.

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

- `tenantId` và nhóm lấy từ người đã đăng nhập. Lấy từ tham số request thì ai cũng tự đổi được.
- Quyền của tài liệu đổi thì cập nhật `acl_groups` của mọi đoạn trong cùng transaction. Làm được vậy vì vector nằm chung database với dữ liệu gốc.

## Index HNSW lọc WHERE sau khi quét nên trả thiếu kết quả

**HNSW lấy khoảng 40 đoạn gần nhất của toàn bảng rồi mới xét `WHERE`, nên chi nhánh nhỏ có thể không còn kết quả nào.**

Chi nhánh chiếm 10% số đoạn thì trung bình còn 4 đoạn, chiếm 1% thường không còn đoạn nào. Số 40 là `hnsw.ef_search`. Cách sửa tuỳ phiên bản và độ lớn của chi nhánh:

- pgvector 1.0 (tháng 12/2026): thiếu kết quả thì index tự quét tiếp.
- pgvector 0.8: phải tự chạy `SET hnsw.iterative_scan = strict_order`. Xem phiên bản bằng `SELECT extversion FROM pg_extension WHERE extname = 'vector'`.
- Chi nhánh nhỏ: dùng B-tree trên `tenant_id`, lọc ra vài nghìn đoạn rồi so từng đoạn. Cách này đúng tuyệt đối, còn quét tiếp dừng ở khoảng 20.000 dòng.
- Chi nhánh thật lớn: cho một partial index riêng.

Tạo index với `vector_cosine_ops` thì phải dùng toán tử `<=>`. Viết nhầm thành `<->` là PostgreSQL quét cả bảng.

## Giới hạn của pgvector và khi nào cần database vector riêng

**pgvector đủ tới vài triệu đoạn nếu index nằm vừa trong RAM. Tách ra database vector riêng khi lớn hơn nhiều, hoặc khi tìm kiếm làm chậm giao dịch chính.**

| Số đoạn | Nên dùng |
| --- | --- |
| Dưới khoảng 50.000 sau khi lọc | Chưa cần index vector |
| Tới vài triệu | pgvector với HNSW |
| Hàng trăm triệu, hoặc tìm kiếm làm chậm giao dịch chính | Xem database vector riêng, khi đó phải đồng bộ quyền sang nơi thứ hai |

Vector làm kém với mã chính xác như "lỗi E1042", nên ghép thêm [tìm theo từ khoá](https://steelreed.com/posts/tim-kiem-lai-full-text-vector-rerank/).

Luôn lưu tên model ở cột `embedding_model`, vì vector của hai model không so được với nhau. Đổi model thì thêm cột mới, chạy nền tính lại toàn bộ, rồi mới chuyển truy vấn sang.

## Bài tập

### Bài 1: Kiểm tra endpoint RAG lọc tài liệu theo phòng ban

Endpoint này được giới thiệu là "đã lọc theo phòng ban". Tìm lỗi và viết test chứng minh.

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
`dept` lấy từ query param, nên ai cũng gửi được `dept=hr`. Phòng ban phải lấy từ người đã đăng nhập, qua `@AuthenticationPrincipal`.

Chuỗi lọc còn được ghép bằng tay. Gửi `dept=x' || dept != 'x` là điều kiện luôn đúng, đọc được mọi phòng.

Test: đăng nhập bằng người phòng `sales`, gọi `/ask?dept=hr` rồi gọi với chuỗi ở trên. Dùng một `ChatModel` giả để bắt lấy prompt, kiểm trong đó không có đoạn nào ngoài phòng `sales`.

Sửa: dựng điều kiện bằng `FilterExpressionBuilder`, `b.eq("dept", principal.dept())`.
::::

### Bài 2: pgvector trả thiếu kết quả ở chi nhánh nhỏ

Hệ thống chạy pgvector 0.8. Sau khi thêm điều kiện `tenant_id`, tỉ lệ trả lời "không có thông tin" tăng từ 4% lên 31%, gần như toàn ở các chi nhánh nhỏ. `EXPLAIN` cho thấy `Index Scan using chunk_embedding_idx`. AI đề xuất tăng `topK` lên 50. Bạn thấy sao?

::::deep[Lời giải Bài 2]
Tăng `topK` không giúp gì. Số đoạn HNSW lấy ra do `ef_search` quyết định, vẫn là 40 đoạn gần nhất của cả bảng, và chi nhánh nhỏ hiếm khi có đoạn nào trong số đó. Với chi nhánh lớn thì `topK` 50 còn đưa thêm đoạn không liên quan vào prompt.

Sửa nhanh: bật `hnsw.iterative_scan = strict_order` bằng `ALTER DATABASE`, hoặc lên pgvector 1.0, nơi nó đã bật sẵn.

Sửa gốc: chi nhánh nhỏ lọc bằng B-tree rồi so chính xác, chi nhánh lớn có partial index. Sau đó đo lại bằng một bộ câu hỏi có đáp án, tách riêng từng nhóm chi nhánh.
::::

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
