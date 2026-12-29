---
title: "RAG with PostgreSQL and pgvector: embeddings, HNSW indexes and permission filtering"
description: "An employee in Da Nang asks about the Tet bonus and the bot shows the Hanoi branch's salary table. Document permissions belong in the SQL, and adding that filter can make a pgvector index return too few results. Here is why."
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
RAG means finding the few passages closest to a question and giving them to the model to read before it answers. Anything that reaches the prompt can come out in the answer, so who may see what has to be filtered in the query itself. If your data is in PostgreSQL and you have up to a few million passages, pgvector is enough, as long as you know that its index filters after scanning.
:::

::::sheet
### What RAG is
**RAG** (retrieval-augmented generation) retrieves relevant documents first, then puts them in the prompt for the LLM. The ingest flow chunks, embeds and stores documents. The query flow embeds the question and finds the nearest chunks.

- An **embedding** is a vector of floats (768–3072 dimensions) that represents meaning.
- A **chunk** is a 200–800 token passage, overlapping by 10–20%.
- `<=>` is cosine distance, `<->` is L2, `<#>` is negative inner product.

### HNSW and IVFFlat indexes in pgvector
| Index | Fits when |
| --- | --- |
| No index (exact scan) | under 50,000 rows after filtering |
| HNSW | the usual choice; good recall, slow build, RAM-hungry |
| IVFFlat | fast build, needs existing data to cluster |

### Permission filtering with an HNSW index
The index picks `hnsw.ef_search` candidates (default 40), then applies `WHERE`. Without iterative scans, a condition matching 10% of rows leaves about 4 results on average.

```sql
SET hnsw.iterative_scan = strict_order; -- pgvector 0.8; on by default since 1.0
```

### Remember
- Filter permissions in SQL by the authenticated principal.
- Store `embedding_model` next to the vector.
- Indexes go up to 2,000 dimensions (`vector`), 4,000 (`halfvec`).
### Interview points
- Why not let the LLM filter permissions? → Anything in the prompt can leak.
- Why does `WHERE` lose results? → The index filters after scanning; use iterative scans, a partial index or a B-tree.
- When do you need a separate vector database? → With hundreds of millions of vectors, or when searches slow OLTP.
### Common mistakes
- Taking `tenant` from a request parameter instead of the token.
- Building filter strings from user input.
- Mixing vectors from two embedding models in one column.
::::

A company has 12 branches, 40,000 internal documents and a bot that answers questions from them. An employee in Da Nang asked about "the Tet bonus policy" and got a very thorough answer, including the salary and bonus table of the Hanoi branch. The prompt already contained the line "only answer according to the user's permissions".

That line couldn't help. By the time the model read it, the salary table was sitting right underneath.

## RAG and filtering permissions in the retrieval SQL

This kind of bot uses RAG (retrieval-augmented generation). Ahead of time, documents are cut into passages of a few hundred tokens, and each one goes through an embedding model that turns it into a list of numbers. Passages with similar meaning get similar numbers. When a question arrives, it is turned into numbers the same way, the nearest passages are found and pasted into the prompt, and only then is the model called.

```mermaid
flowchart LR
  Q["Question + user"] --> E["Embed the question"]
  E --> S["SQL: WHERE permissions<br/>ORDER BY distance"]
  S --> P["Prompt + 5 chunks"]
  P --> L["LLM answers with sources"]
```

So the leak is in the search step. Look closely and it is just a `SELECT` with an `ORDER BY` distance, and it was missing its `WHERE`. Permissions work here exactly as they do on an orders table:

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

`tenantId` and the groups come from the logged-in user. Take them from a request parameter and anyone can change them. When a document's permissions change, update `acl_groups` on all of its passages in the same transaction. You can do that because the vectors live in the same database as the original data, and to me that is the biggest reason to use pgvector.

## HNSW indexes filter WHERE after scanning and return too few rows

A large table needs an index, usually HNSW with `vector_cosine_ops`. That operator class goes with `<=>`; write `<->` by mistake and PostgreSQL scans the whole table.

HNSW searches approximately, and it filters afterwards. It picks about 40 nearest passages from the entire table (`hnsw.ef_search`), and only then looks at the `WHERE`. A branch with 10% of the passages is left with 4 on average, and one with 1% often has none. The bot says "no information" while the document is right there.

pgvector 1.0, released in December 2026, changed the default: when there are too few results, the index keeps scanning. Version 0.8 has the feature too, but switched off, so you have to run `SET hnsw.iterative_scan = strict_order` yourself. Check which version you have with `SELECT extversion FROM pg_extension WHERE extname = 'vector'`, because hosted databases are often slow to upgrade.

The extra scanning stops as well, at about 20,000 rows. So for a small branch, a B-tree on `tenant_id` is the safer choice: narrow down to a few thousand passages first, then compare the distance to each one, which is exact and still fast. A really large branch can have its own partial index.

## Limits of pgvector and when to use a separate vector database

Below about 50,000 passages after filtering, you don't need a vector index. From there to a few million, pgvector with HNSW works well as long as the index fits in RAM. At hundreds of millions, or when searches slow down your main transactions, consider a separate vector database, and remember that permissions then have to be synchronised to a second place.

There is one kind of question vectors handle badly: exact codes such as "error E1042". If you get many of those, add [keyword search](https://steelreed.com/en/posts/tim-kiem-lai-full-text-vector-rerank/) next to it.

Last, the name of the embedding model, the `embedding_model` column in the SQL. Vectors from two different models can't be compared. Changing the model means computing everything again: add a new column, fill it in the background, and only then switch the query over. If you never stored the name, the day search results turn to nonsense you won't know which row came from which model.

## Exercises

### Exercise 1: Check a RAG endpoint that filters by department

This endpoint was introduced as "already filtered by department". Find the bugs and write a test that proves them.

```java
@GetMapping("/ask")
String ask(@RequestParam String q, @RequestParam String dept) {
    var docs = vectorStore.similaritySearch(SearchRequest.builder()
            .query(q).topK(5)
            .filterExpression("dept == '" + dept + "'").build());
    return chat.prompt().user(q + "\n\n" + join(docs)).call().content();
}
```

::::deep[Solution for Exercise 1]
`dept` comes from a query parameter, so anyone can send `dept=hr`. The department has to come from the logged-in user, through `@AuthenticationPrincipal`.

The filter string is also glued together by hand. Send `dept=x' || dept != 'x` and the condition is always true, which opens every department.

The test: log in as someone from `sales`, call `/ask?dept=hr`, then call it with the string above. Use a fake `ChatModel` to capture the prompt, and check that it contains no passage from outside `sales`.

The fix: build the condition with `FilterExpressionBuilder`, `b.eq("dept", principal.dept())`.
::::

### Exercise 2: pgvector returns too few results for small branches

The system runs pgvector 0.8. After the `tenant_id` condition was added, "no information" answers went from 4% to 31%, almost all in small branches. `EXPLAIN` shows `Index Scan using chunk_embedding_idx`. AI suggests raising `topK` to 50. What do you think?

::::deep[Solution for Exercise 2]
Raising `topK` doesn't help. How many passages HNSW picks is decided by `ef_search`: still the 40 nearest in the whole table, and a small branch rarely has any among them. For a large branch, a `topK` of 50 also stuffs unrelated passages into the prompt.

The quick fix: turn on `hnsw.iterative_scan = strict_order` with `ALTER DATABASE`, or upgrade to pgvector 1.0, where it is already on.

The real fix: filter small branches with a B-tree and compare exactly, and give large branches a partial index. Then measure again with a set of questions that have known answers, separately for each group of branches.
::::

## Useful phrases for interviews

- "RAG lets the model answer from our documents instead of its training data."
- "We store the embedding next to the chunk and its ACL."
- "Chunks are 500 tokens with 15% overlap."
- "HNSW is an approximate nearest neighbour index, so recall isn't 100%."
- "Recall dropped for small tenants after we added the filter."
- "Post-filtering is why the query returned one row instead of five."
- "Tenant isolation is enforced in SQL, never in the prompt."
