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
  wrong:
    - "Other branches' chunks are still in the context. However strict, a prompt is advice, not a permission check."
    - "By then the data has already reached the model; a model is not access control and a clever question still extracts it."
    - "A client can send any tenant, so anyone reads another branch just by changing the parameter."
---

## Short answer

**Prompts don't enforce permissions**: the model uses every word in its context. Permissions belong **in the vector query**, with tenant and groups taken **from the authenticated user**.

```mermaid
flowchart TD
  U["User logs in"] --> P["Principal: tenant, groups"]
  P --> Q["Vector query filters<br/>tenant, acl_groups"]
  Q --> C["Only allowed chunks"]
  C --> M["Build prompt, call model"]
```

**3 points to say:**

1. Filter at retrieval, before calling the model.
2. Never take the tenant from params or the question.
3. Update chunks in the same transaction as permission changes.

## 1. How do permissions follow the data?

Like a library that only brings out the books you may borrow: the librarian filters at the shelf, rather than handing you the whole stock and saying "don't read what isn't yours".

```java
var filter = new FilterExpressionBuilder();
vectorStore.similaritySearch(SearchRequest.builder().query(question).topK(8)
    .filterExpression(filter.and(filter.eq("tenant_id", principal.tenantId()),
                                 filter.in("acl_group", principal.groups().toArray())).build()).build());
```

## 2. Where else does it break?

- The tenant taken from a param, the body, or the user's question.
- Concatenated filter strings instead of the builder.
- Changing a document's permissions but forgetting its chunks' `acl_group`.

## 3. How do you prove it with tests?

Testcontainers runs PostgreSQL + pgvector, a fake `ChatModel` captures the prompt; assert a tenant-A user **never** gets tenant B's chunks.

## Follow-up questions

- **Filter after taking the top-k?** You easily lose results and still risk leaks; filter inside the query.
- **Is caching answers dangerous?** Yes, if the cache key doesn't include tenant and permissions.
- **Trap:** "Telling the prompt 'answer only within permissions' is enough." The model uses every word in context; filter in the query.
