---
title: "RAG with PostgreSQL and pgvector: embeddings, HNSW indexes and permission filtering"
description: "Answering from internal documents without leaking rows the user may not see: embeddings and chunks, pgvector's HNSW index, why filtering after the index loses results, why permissions belong in the SQL rather than the prompt, and how to review RAG code written by AI."
date: 2026-11-27
area: database
level: senior
kind: concept
series: backend-advanced
tags: [rag, pgvector, embedding, hnsw, vector-search, postgresql, spring-ai]
coverIcon: "postgresql"
---

> **Backend in the AI era** series: [1. Calling an LLM from the backend](/en/posts/goi-llm-tu-backend) · [2. LLM API cost and latency](/en/posts/chi-phi-va-do-tre-llm-api) · [3. Prompt injection and LLM application security](/en/posts/prompt-injection-va-bao-mat-ung-dung-llm) · [4. Reviewing AI-written code](/en/posts/duyet-code-ai-viet) · **5. RAG with pgvector** · [6. Hybrid search](/en/posts/tim-kiem-lai-full-text-vector-rerank) · [7. Observability for LLM calls](/en/posts/observability-cho-llm-call) · [8. Evaluating LLM output](/en/posts/danh-gia-output-llm) · [9. Tool calling and agents](/en/posts/goi-tool-va-agent-trong-backend) · [10. An AI-agent-friendly codebase](/en/posts/codebase-than-thien-voi-ai-agent)

:::summary
```mermaid
flowchart LR
  Q["Question + user"] --> E["Embed the question"]
  E --> S["SQL: WHERE permissions<br/>ORDER BY distance"]
  S --> P["Prompt + 5 chunks"]
  P --> L["LLM answers, cites sources"]
```

- RAG: find the document chunks closest to the question, put them in the prompt, let the LLM answer with citations.
- Anything in the prompt can come out of the model; filter permissions **in the query**, not in the prompt.
- pgvector is enough for a few million chunks when the data already lives in PostgreSQL: one transaction, one backup, joins with permission tables.
- HNSW applies `WHERE` **after** scanning: a tight filter turns 5 results into 1; enable `hnsw.iterative_scan` or split the index.
- Changing the embedding model means re-embedding everything; store the model name next to the vector.

**Read on if:** you're about to build an "ask our company docs" bot, or you're reviewing AI-written RAG code with a `similaritySearch` and no sign of `tenant`.
:::

::::sheet
### What RAG is
**Retrieval-augmented generation**: retrieve relevant documents first, then call the LLM with them in the prompt. Two paths: **ingest** (chunk, embed, store) and **ask** (embed the question, find the nearest, call the LLM).

- **Embedding**: a vector of floats (768–3072 dimensions) that represents meaning
- **Chunk**: a 200–800 token passage, overlapping by 10–20%
- Cosine distance: the `<=>` operator; L2: `<->`; negative inner product: `<#>`

### Indexes in pgvector
| Index | Fits when |
| --- | --- |
| No index (exact scan) | < 50,000 rows after filtering |
| HNSW | the default; good recall, slow build, RAM-hungry |
| IVFFlat | fast build, needs existing data to cluster |

### Permission filtering
Approximate indexes apply `WHERE` **after** scanning `hnsw.ef_search` (default 40) candidates. A condition matching 10% of rows leaves about 4 results on average.

```sql
SET hnsw.iterative_scan = relaxed_order; -- pgvector 0.8+
```

### Remember
- Permissions live in the SQL, taken from the authenticated principal.
- Store `embedding_model` next to the vector.
- Vector indexes go up to 2,000 dimensions (`vector`), 4,000 (`halfvec`).
### Interview points
- Why not let the LLM filter permissions? → Whatever reaches the prompt can leak.
- Filtering loses results? → The index filters after scanning; iterative scans, partial indexes, partitions.
- When do you need a separate vector DB? → Hundreds of millions of vectors, or search load slowing OLTP.
### Common mistakes
- Taking `tenant` from a request parameter instead of the token.
- Building filter strings from user input.
- Mixing vectors from two embedding models in one column.
::::

## 1. The real problem

An internal Q&A bot holds 40,000 documents from 12 branches. An employee in the Da Nang branch asks about "the Tet bonus policy" and gets the Hanoi branch's bonus table, with a citation. The prompt says "only answer within the user's permissions".

## 2. Why data leaks

**Key idea:** an LLM has no notion of permissions; it uses every word in the prompt. The leak happens at retrieval, before the model is called.

```mermaid
flowchart TB
  subgraph Ingest["Ingest (offline)"]
    D["Documents + ACL"] --> C["Chunk"] --> V["Embed"] --> T[("chunk: text, embedding,<br/>tenant_id, acl_groups")]
  end
  subgraph Ask["Ask (per request)"]
    U["Authenticated user"] --> Q["Embed question"]
    Q --> R["Find k nearest chunks<br/>ONLY within permissions"]
    T --> R
    R --> M["Prompt"] --> L["LLM"]
  end
```

RAG has two paths. Ingest splits documents into chunks, turns each into a vector with an embedding model, and stores it with permission metadata. Ask embeds the question, takes the k nearest chunks and puts them in the prompt.

This bug is like any other authorization bug: a `SELECT` missing `WHERE tenant_id = ?`. Elasticsearch, Pinecone and Qdrant hit exactly the same thing. Three places it breaks:

| Where it breaks | Symptom | Root cause |
| --- | --- | --- |
| Permissions in the prompt | another branch's data leaks | the model doesn't enforce permissions |
| Filtering after an approximate index | "not found" although the document exists | HNSW applies `WHERE` after scanning |
| Changing the embedding model | meaningless results | vectors from two models aren't comparable |

## 3. Mental model

**Key idea:** treat vector search as a SQL query with an `ORDER BY` distance; every rule about authorization, indexes and query plans still applies.

Three questions before choosing: where does the source data live, how many vectors remain **after the permission filter**, and will search load slow down the main transactions.

| Option | Use when | Don't use when |
| --- | --- | --- |
| pgvector, no index | each tenant < 50,000 chunks; you need 100% recall | millions of rows in one table, loose filters |
| pgvector + HNSW | 100,000 to a few million chunks, data already in PostgreSQL | the index doesn't fit in RAM |
| pgvector + partition or partial index per tenant | a few big tenants, tight filters | thousands of small tenants |
| Separate vector DB | hundreds of millions of vectors, a team that can run one more system | you need joins with permission tables in one transaction |

Permission rule: `tenant_id` and visible groups come from the authenticated principal (JWT, session), never from the body or the question.

## 4. In Java

**Key idea:** one SQL query with `JdbcClient` is enough and keeps the permission condition visible. Spring AI wraps the same thing as a `VectorStore`.

```java
record Chunk(long id, String text, String source) {}

List<Chunk> search(Principal user, float[] q) {
    return jdbc.sql("""
            SELECT id, text, source FROM chunk
            WHERE tenant_id = :tenant
              AND acl_groups && CAST(:groups AS text[])   -- overlaps the user's groups
              AND embedding_model = 'text-embedding-3-small'
            ORDER BY embedding <=> CAST(:q AS vector)      -- cosine distance
            LIMIT 5
            """)
        .param("tenant", user.tenantId())                  // from the token, not the request
        .param("groups", user.groups().toArray(String[]::new))
        .param("q", Arrays.toString(q))                    // "[0.1, 0.2, ...]"
        .query(Chunk.class)
        .list();
}
```

Other languages: Python has `pgvector-python` for psycopg and SQLAlchemy; Go uses `pgvector-go`; Node.js has the `pgvector` package for `pg`. The SQL stays the same. Checked against pgvector 0.8.x, PostgreSQL 17–18 and the Spring AI 2.1 docs.

::::deep[Schema, the HNSW index and its parameters]

```sql
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE chunk (
  id              bigserial PRIMARY KEY,
  tenant_id       text      NOT NULL,
  acl_groups      text[]    NOT NULL,
  source          text      NOT NULL,          -- document path, for citations
  text            text      NOT NULL,
  embedding_model text      NOT NULL,
  embedding       vector(1536) NOT NULL
);

CREATE INDEX ON chunk USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);          -- the defaults
CREATE INDEX ON chunk (tenant_id);
CREATE INDEX ON chunk USING gin (acl_groups);
```

| Parameter | Default | Raising it |
| --- | --- | --- |
| `m` | 16 | better recall, bigger index |
| `ef_construction` | 64 | slower build, better graph |
| `hnsw.ef_search` (query time) | 40 | better recall, slower queries |
| `hnsw.max_scan_tuples` (iterative scans) | 20,000 | scans more before stopping |

- The operator must match the ops class: a `vector_cosine_ops` index only serves `<=>`. Write `ORDER BY embedding <-> ...` and the planner skips the index and scans the table.
- `<=>` returns cosine **distance** (1 − similarity). Spring AI's `similarityThreshold(0.8)` is a similarity, i.e. distance ≤ 0.2.
- HNSW indexes go up to 2,000 dimensions with `vector` and 4,000 with `halfvec`. For a 3,072-dimension model, store `halfvec(3072)` or reduce dimensions if the model supports it.
- Building the index after loading the data is much faster than inserting into an indexed table. Raise `maintenance_work_mem` so the graph fits in memory during the build.
- Check the plan with `EXPLAIN ANALYZE` (see [EXPLAIN ANALYZE on PostgreSQL](/en/posts/explain-analyze-postgres-thuc-hanh)): you should see `Index Scan using chunk_embedding_idx`.
::::

::::deep[Filtering after the index: why 5 results become 1, and three fixes]
Approximate indexes (HNSW, IVFFlat) return the `ef_search` nearest candidates, **then** PostgreSQL applies `WHERE`. Per the pgvector README, with `ef_search = 40` and a condition matching 10% of rows, you get about 4 rows on average. A small tenant (1% of data) often gets 0, and the bot answers "no information".

| Fix | When | Notes |
| --- | --- | --- |
| `SET hnsw.iterative_scan = relaxed_order` (0.8.0+) | turn it on by default | scans further up to `hnsw.max_scan_tuples`; order may be slightly off, wrap in a subquery with `ORDER BY` if needed |
| Partial index or partition per tenant | a few big tenants | each index is small, filtering is nearly free |
| No index, exact scan after a B-tree filter | small tenants | 20,000 vectors of 1,536 dimensions scan in tens of ms |

`strict_order` keeps exact distance order but is slower. The planner may pick the `tenant_id` B-tree and an exact scan by itself when the filter is very tight; check with `EXPLAIN`.
::::

::::deep[The same with Spring AI: PgVectorStore and QuestionAnswerAdvisor]
The `spring-ai-starter-vector-store-pgvector` starter creates `vector_store (id uuid, content text, metadata json, embedding vector(1536))` when `spring.ai.vectorstore.pgvector.initialize-schema=true` (default `false`). Defaults are `index-type: HNSW` and `distance-type: COSINE_DISTANCE`.

```java
FilterExpressionBuilder b = new FilterExpressionBuilder();
Filter.Expression scope = b.and(
        b.eq("tenant", user.tenantId()),               // from the principal
        b.in("dept", user.departments().toArray())).build();  // the document's dept is one the user may see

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

- You can set the filter at runtime with `a.param(QuestionAnswerAdvisor.FILTER_EXPRESSION, "...")`, but that's a **string**. Concatenating user input into it is injection, exactly like concatenating SQL; use `FilterExpressionBuilder`.
- `RetrievalAugmentationAdvisor` with `VectorStoreDocumentRetriever.builder().filterExpression(() -> ...)` takes a `Supplier`, handy for reading the tenant from context per request.
- PgVectorStore's metadata is a `json` column and filters translate to JSONPath. For heavy permission filtering, your own table with a real `tenant_id` column and a B-tree index is easier to verify.
::::

::::deep[Chunking, citations and changing the embedding model]
- Chunks of 200–800 tokens, 10–20% overlap, split on headings and paragraphs, not mid-sentence. Too long and the vector gets "diluted"; too short and context is lost.
- Store `source` (path, page, heading) so answers cite sources and users can check them.
- When a document's permissions change, update the `acl_groups` of all its chunks in the same transaction as the document table: the biggest reason to keep vectors next to the source data in PostgreSQL.
- Changing the embedding model: add a new column or table, re-embed everything in the background, switch queries when done, then drop the old column. Never mix vectors from two models.
- Questions with exact codes ("error E1042", "SKU-889") retrieve poorly by vector alone; combine with full-text in [Hybrid search](/en/posts/tim-kiem-lai-full-text-vector-rerank).
::::

## 5. Working with AI

**Key idea:** AI builds a working RAG pipeline in ten minutes; what it tends to miss is the permission scope, the ops class matching the operator, and recall under filters.

**Hand to the AI:** chunking and ingestion code, schema migrations, generating 50 question–correct-chunk pairs to measure recall (see [Evaluating LLM output](/en/posts/danh-gia-output-llm)).

**Check yourself in AI-written code:**

- [ ] Every vector query has tenant and group conditions, taken from the authenticated principal.
- [ ] No filter strings built from user input.
- [ ] The `ORDER BY` operator matches the index ops class; `EXPLAIN` shows an index scan.
- [ ] A test proves a tenant A user never gets tenant B chunks, even when asking about B's exact content.
- [ ] Tight filters still return k results: iterative scans are on, or there's a dedicated index.
- [ ] There's an `embedding_model` column; queries only compare vectors from the same model.
- [ ] Answers cite `source`, and say "no information" when nothing is found.

**Sample prompt:**

```text
Here are the chunk table and the search() method of a multi-tenant RAG service.
1. Trace every data path from the request to the SQL; where does tenant_id come from?
2. Is the HNSW index used? Write the EXPLAIN for me to run.
3. For a tenant holding 1% of the data, k=5, default ef_search: predict the result count.
4. Write a Testcontainers test (pgvector/pgvector:pg17) proving no cross-tenant leak.
Don't change the code yet.
```

## 6. Exercises for the AI era

**Key idea:** train judgment: find the permission leak, choose where vectors live, read a recall incident.

### Exercise 1: Review an endpoint the AI wrote

The AI generated the endpoint below, described as "filtered by department, safe". Find the bug and write a test that proves it.

```java
@GetMapping("/ask")
String ask(@RequestParam String q, @RequestParam String dept) {
    var docs = vectorStore.similaritySearch(SearchRequest.builder()
            .query(q).topK(5)
            .filterExpression("dept == '" + dept + "'").build());
    return chat.prompt().user(q + "\n\n" + join(docs)).call().content();
}
```

::::deep[Solution to Exercise 1]
Two bugs, both authorization bugs:

- `dept` comes from a query parameter: anyone can send `dept=hr`. The department must come from the principal (`@AuthenticationPrincipal`).
- String concatenation: `dept=x' || dept != 'x` turns the filter into always-true and reads every department.

Test: log in as a `sales` user, call `/ask?dept=hr` and `/ask?dept=x' || dept != 'x`, assert no chunk with `dept != sales` reaches the prompt (capture the prompt with a fake `ChatModel`). Fix: `b.eq("dept", principal.dept())` with `FilterExpressionBuilder`.
::::

### Exercise 2: Choose where vectors live

The system has 3 million chunks, 200 tenants, 30 queries/second at peak; source data and ACLs are in PostgreSQL. The AI proposes (A) pgvector in the same database, or (B) a separate Qdrant synced through Kafka. Choose, and say what would change your mind.

::::deep[Solution to Exercise 2]
Choose **A**. 3 million 1,536-dimension vectors are about 18 GB raw (4 bytes × 1,536 × 3 million); HNSW fits on a 64 GB machine, and 30 qps is light. The biggest win: changing a document's permissions and its `acl_groups` happens in **one transaction**, with no sync lag as with Kafka.

Switch to B when vectors reach hundreds of millions, vector queries visibly raise p99 of the main transactions, or you need specialised features (quantisation, automatic sharding). A middle step: a PostgreSQL read replica that serves only search.
::::

### Exercise 3: Read an incident

After adding the `tenant_id` condition, "no information" answers jumped from 4% to 31%, almost all for small tenants. Big tenants are fine. `EXPLAIN` shows `Index Scan using chunk_embedding_idx`. Diagnose and fix.

::::deep[Solution to Exercise 3]
HNSW takes the 40 nearest candidates across the **whole table**, then filters by `tenant_id`; small tenants rarely have a chunk among those 40. Quick fix: `SET hnsw.iterative_scan = relaxed_order` (pgvector 0.8+) per session or via `ALTER DATABASE`. Root fix: exact scans after a B-tree filter for small tenants, partial indexes for big ones. Add a "queries returning < k results" metric per tenant to the dashboard (see [Observability for LLM calls](/en/posts/observability-cho-llm-call)).
::::

## Remember

- [ ] Draw RAG's ingest and ask paths.
- [ ] Explain why permissions belong in the query, not the prompt.
- [ ] Write a pgvector SQL query with a tenant filter and the operator matching the ops class.
- [ ] Explain post-filtering and three fixes (iterative scans, partial indexes, exact scans).
- [ ] Know when pgvector is enough and when you need a separate vector DB.
- [ ] Review AI-written RAG code with the checklist in section 5 and demand a cross-tenant leak test.

## References

- [pgvector README](https://github.com/pgvector/pgvector) (HNSW, iterative index scans, filtering, dimension limits)
- [Spring AI: PGvector](https://docs.spring.io/spring-ai/reference/api/vectordbs/pgvector.html), [Spring AI: RAG](https://docs.spring.io/spring-ai/reference/api/retrieval-augmented-generation.html)

Related: [Choosing a database](/en/posts/chon-database-sql-nosql-newsql), [Indexes inside: B-tree, clustered, heap](/en/posts/index-ben-trong-b-tree-clustered-heap), [RBAC, SSO and OAuth2](/en/posts/phan-quyen-rbac-sso-va-oauth2).

## Useful phrases for interviews

- "RAG lets the model answer from our documents instead of its training data."
- "We store the embedding next to the chunk and its ACL."
- "Chunks are 500 tokens with 15% overlap."
- "HNSW is an approximate nearest neighbour index, so recall isn't 100%."
- "Recall dropped for small tenants after we added the filter."
- "Post-filtering is why the query returned one row instead of five."
- "Tenant isolation is enforced in SQL, never in the prompt."
