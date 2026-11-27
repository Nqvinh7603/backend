---
title: "A multi-tenant RAG bot quotes another branch's documents even though the prompt says “answer only within the user's permissions”. How do you fix it?"
level: senior
access: pro
order: 200
tags: [rag, authorization, multi-tenant, pgvector]
posts: [rag-postgresql-pgvector]
related: [pgvector-filter-returns-fewer-results, what-is-rag-and-when-pgvector-is-enough, agent-tool-authorization-least-privilege]
---

## Short answer

A prompt doesn't enforce permissions: the model uses every word in its context. The bug is in retrieval, before the model is called, just like a `SELECT` missing `WHERE tenant_id = ?`. I put the tenant and visible-group conditions into the vector query itself, taking the values from the authenticated principal, then write a test proving a tenant A user never gets tenant B chunks.

## Deep dive

### Permissions travel with the data, not the prompt

Every chunk is stored with `tenant_id` and `acl_groups`. The search query has both conditions:

```sql
SELECT id, text, source FROM chunk
WHERE tenant_id = :tenant
  AND acl_groups && CAST(:groups AS text[])
ORDER BY embedding <=> CAST(:q AS vector)
LIMIT 5;
```

`:tenant` and `:groups` come from the JWT or session, never from a query parameter, the body or the question text.

### Other common failure points

- **Tenant from a request parameter**: anyone can send `?dept=hr`.
- **Concatenated filter strings**: in Spring AI, `FILTER_EXPRESSION` is a string; concatenating user input into it is injection, just like concatenating SQL. Use `FilterExpressionBuilder`.
- **Document permissions change, chunk permissions don't**: update every chunk's `acl_groups` in the same transaction as the document table. That's a big advantage of keeping vectors next to the source data in PostgreSQL.

### Prove it with a test

Testcontainers with the `pgvector/pgvector` image, load chunks for two tenants with near-identical content, log in as a tenant A user and ask about B's exact content. Replace the model with a fake `ChatModel` that captures the prompt, and assert no B chunk gets in.

## Tips & follow-ups

- Follow-up: "After adding the tenant filter, small tenants often get 'no information'?" → post-filtering after the HNSW index; see the question on iterative scans.
- State the principle: anything that reaches the prompt can come out of the model, including through prompt injection.
- **Common misconception:** filtering results after the LLM answers. By then the data is already in the prompt.
