---
title: "RAG with PostgreSQL and pgvector: embeddings, HNSW indexes and permission filtering"
description: "Answering from internal documents without leaking rows the user may not see: embeddings and chunks, pgvector's HNSW index, why filtering after the index loses results, why permissions belong in the SQL rather than the prompt, and how to review RAG code written by AI."
date: 2026-11-27
area: database
level: senior
access: pro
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
  P --> L["LLM answers with sources"]
```

- RAG: find the document chunks closest to the question, put them in the prompt, and let the LLM answer with sources.
- Any text in the prompt can come out of the model; permissions must be filtered **in the query**, not in the prompt.
- pgvector is enough for a few million chunks if your data already lives in PostgreSQL: one transaction, one backup, joins with permission tables.
- An HNSW index applies `WHERE` **after** scanning: with tight filters, 5 results become 1; enable `hnsw.iterative_scan` or split the index.
- Changing the embedding model means re-embedding everything; store the model name next to the vector.

**Read on if:** you're about to build a document Q&A chatbot.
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

## 1. The problem

An internal Q&A bot holds 40,000 documents from 12 branches. An employee in Da Nang asks about "the Tet bonus policy" and gets the Hanoi branch's salary and bonus table. The prompt says "answer only according to the user's permissions".

## 2. Key idea

**RAG** (retrieval-augmented generation) has two paths. **Ingestion** splits documents into chunks, turns each into a vector with an **embedding** model, and stores permission metadata alongside. **Querying** embeds the question, fetches the k nearest chunks and puts them in the prompt.

An LLM has no notion of permissions; it uses every word in the prompt. The leak happens at **retrieval**: a `SELECT` missing `WHERE tenant_id = ?`. Treat vector search as SQL with an `ORDER BY` distance; permission rules, indexes and query plans all still apply. Take `tenant_id` from the authenticated principal.

| Failure point | Symptom | Root cause |
| --- | --- | --- |
| Filtering permissions in the prompt | other branches' data leaks | the model doesn't enforce permissions |
| Filtering after an approximate index | "not found" though the document exists | HNSW applies `WHERE` after scanning |
| Changing the embedding model | meaningless results | vectors from two models aren't comparable |

### 2.1 Where should the vectors live?

| Choice | Use when | Don't use when |
| --- | --- | --- |
| pgvector, no index | < 50,000 chunks per tenant, need 100% recall | millions of rows with loose filters |
| pgvector + **HNSW** | 100,000 to a few million chunks, data already in PostgreSQL | the index doesn't fit in RAM |
| A dedicated vector DB | hundreds of millions of vectors, you can run another system | you need joins with permission tables in one transaction |

## 3. In Java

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

An index `USING hnsw (embedding vector_cosine_ops)` only serves `<=>`; writing `<->` scans the whole table. Spring AI wraps this as `PgVectorStore`; build filters with `FilterExpressionBuilder`, never by concatenating strings.

::::deep[Post-index filtering, HNSW parameters and changing the embedding model]
- **Why 5 results become 1**: HNSW returns the `ef_search` (default 40) nearest candidates across the **whole table**, then applies `WHERE`. A condition matching 10% of rows leaves about 4; a tenant holding 1% often gets 0.
- **Fixes**: `SET hnsw.iterative_scan = relaxed_order` (pgvector 0.8+) keeps scanning up to `hnsw.max_scan_tuples`; partial indexes or partitions for a few large tenants; for small tenants, filter by B-tree then scan exactly (20,000 vectors of 1,536 dimensions take tens of ms).
- **Limits**: HNSW supports up to 2,000 dimensions with `vector`, 4,000 with `halfvec`. `<=>` returns a **distance** (1 − similarity): Spring AI's `similarityThreshold(0.8)` means distance ≤ 0.2.
- **Chunking**: 200–800 tokens, 10–20% overlap, split on headings. Store `source` for citations.
- **When a document's permissions change**, update every chunk's `acl_groups` in the same transaction: the biggest reason to keep vectors next to the source data.
- **Changing embedding models**: a new column or table, re-embed in the background, switch queries when done. Never mix two models' vectors.
- Questions with exact codes ("error E1042") search poorly with vectors; combine with full-text.
::::

## 4. Working with AI

**Delegate to AI:** chunking and ingestion code, schema migrations, 50 question–correct-chunk pairs for measuring recall.

**Check yourself:**

- [ ] Every vector query has tenant and group conditions taken from the authenticated principal.
- [ ] No filter strings built from user input.
- [ ] The `ORDER BY` operator matches the index ops class; `EXPLAIN` shows an index scan.
- [ ] A test proves a tenant A user never gets tenant B chunks, even when asking about B's exact content.

## 5. Exercises

### Exercise 1: Review an endpoint "filtered by department"

Find the bugs and write a test that proves them.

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
- `dept` comes from a query parameter: anyone can send `dept=hr`. The department must come from the principal (`@AuthenticationPrincipal`).
- String concatenation: `dept=x' || dept != 'x` turns the filter into always-true, reading every department.
- Test: a `sales` user calls `/ask?dept=hr` and `/ask?dept=x' || dept != 'x`; capture the prompt with a fake `ChatModel` and assert no chunk has `dept != sales`.
- Fix: `b.eq("dept", principal.dept())` with `FilterExpressionBuilder`.
::::

### Exercise 2: Read a recall incident

After adding the `tenant_id` condition, "no information" answers rise from 4% to 31%, almost all for small tenants; large tenants are fine. `EXPLAIN` shows `Index Scan using chunk_embedding_idx`. AI suggests "raise `topK` to 50". Diagnose and fix.

::::deep[Solution to Exercise 2]
- HNSW takes the 40 nearest candidates across the whole table before filtering on `tenant_id`; small tenants rarely have a chunk among those 40. Raising `topK` doesn't change how many candidates HNSW scans (`ef_search` does) and stuffs irrelevant chunks into the prompt.
- Quick fix: `SET hnsw.iterative_scan = relaxed_order` per session or via `ALTER DATABASE`.
- Root fix: small tenants filter by B-tree then scan exactly; large tenants get their own partial index. Re-measure recall with a standard question set per tenant group.
::::

## Summary

- RAG: ingestion (chunk, embed, store permissions) and querying (embed, fetch k chunks, prompt).
- Permissions live in the query, taken from the principal; not in the prompt.
- pgvector + HNSW handles a few million chunks when data is already in PostgreSQL.
- HNSW filters after scanning: enable iterative scan or split indexes for small tenants.
- Match the operator to the ops class; a new embedding model means re-embedding everything.

Next: [Hybrid search: full-text, vectors and reranking](/en/posts/tim-kiem-lai-full-text-vector-rerank).

## Useful phrases for interviews

- "RAG lets the model answer from our documents instead of its training data."
- "We store the embedding next to the chunk and its ACL."
- "Chunks are 500 tokens with 15% overlap."
- "HNSW is an approximate nearest neighbour index, so recall isn't 100%."
- "Recall dropped for small tenants after we added the filter."
- "Post-filtering is why the query returned one row instead of five."
- "Tenant isolation is enforced in SQL, never in the prompt."
