---
title: "A multi-tenant RAG bot quotes another branch's documents even though the prompt says “answer only within the user's permissions”. How do you fix it?"
level: senior
access: pro
order: 530
subtopic: rag-search
tags: [rag, authorization, multi-tenant, pgvector]
posts: [rag-postgresql-pgvector]
related: [what-is-rag-and-when-pgvector-is-enough, agent-tool-authorization-least-privilege]
quiz:
  question: "A multi-tenant RAG bot quotes another branch's documents although the prompt says to answer only within permissions. Where do you fix it?"
  options:
    - "Rewrite the prompt more strictly and repeat the rule at the end"
    - "Filter by tenant in the vector query, taking tenant from the authenticated user"
    - "Let the model drop chunks from other tenants itself before answering"
    - "Take the tenant from a request parameter so the client can pick the branch"
  answer: 1
  why: "A prompt does not enforce permissions: the model uses every word in its context. Permissions belong in the retrieval step, like `WHERE tenant_id = ?`, and the tenant never comes from a param, body or the question."
---

## Short answer

**The prompt doesn't enforce permissions**: the model uses every word in its context. Permissions must live **in the vector query itself**, with tenant and groups taken **from the authenticated principal**.

```mermaid
flowchart TD
  U["User logs in"] --> P["Principal: tenant, groups"]
  P --> Q["Vector query filters<br/>tenant, acl_groups"]
  Q --> C["Only allowed chunks"]
  C --> M["Build prompt, call model"]
```

**3 points to say:**

1. The bug is in **the retrieval step, before the model is called**, like a `SELECT` missing `WHERE tenant_id = ?`; tenant **never** comes from a param, body or the question.
2. Build filters with **`FilterExpressionBuilder`**, not string concatenation; when a document's permissions change, update its chunks' `acl_groups` **in the same transaction**.
3. Prove it with **Testcontainers** + **a fake `ChatModel` that captures the prompt**: a tenant A user **never** gets tenant B's chunks.

## 1. How do permissions travel with the data?

Each chunk stores `tenant_id` and `acl_groups`; the query has both conditions:

```sql
SELECT id, text, source FROM chunk
WHERE tenant_id = :tenant
  AND acl_groups && CAST(:groups AS text[])
ORDER BY embedding <=> CAST(:q AS vector)
LIMIT 5;
```

`:tenant` and `:groups` come from **the JWT or session**, never from query params, the body, or the question text.

## 2. Other common breakages?

- **Tenant from a request param**: anyone can send `?dept=hr`.
- **String-built filters**: in Spring AI, `FILTER_EXPRESSION` is a string; concatenating user input into it is **injection**, just like SQL. Use **`FilterExpressionBuilder`**.
- **Document permissions change but chunk permissions don't**: update every chunk's `acl_groups` **in the same transaction** as the documents table; a big advantage of keeping vectors next to the source data in PostgreSQL.

## 3. How do you prove it with a test?

- **Testcontainers** with the `pgvector/pgvector` image, loading chunks for two tenants with nearly identical content.
- Log in as a tenant-A user and ask about exactly B's content.
- Replace the model with **a fake `ChatModel` that captures the prompt**; assert **no B chunk** got in.

## Follow-up questions

- **After adding the tenant filter, small tenants often get "no information"?** Post-filtering after the HNSW index; use iterative scan or partial indexes.
- **The underlying principle?** Anything in the prompt can be said by the model, especially under prompt injection.
- **Trap:** "Filter the results after the LLM answers." By then the data was already in the prompt.

::::deep[Why keeping vectors next to the source data helps with permissions]
When a document's permissions change (someone leaves a department, a document is withdrawn), every chunk's permissions must change **at the same moment**. In PostgreSQL, `UPDATE document` and `UPDATE chunk SET acl_groups = …` sit in **one transaction**: there's no instant where chunks keep the old permissions. A separate vector database synced via Kafka/CDC always lags seconds to minutes, and in that window someone who just lost access can still find the chunks.
::::
