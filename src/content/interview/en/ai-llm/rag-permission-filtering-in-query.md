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

Filter by permission inside the vector query, with tenant and groups taken from the authenticated user. Once a chunk is in the prompt, the model can use it.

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

## 1. Filter by tenant and group in the vector query

Someone at the Hue branch asks about the dealer discount. The vector query takes the 8 chunks closest to the question with no tenant condition, so Da Nang's discount table lands in the prompt too. The model sees a number and answers with it, and the instruction in the prompt doesn't stop that.

Put the condition in that same query:

```java
var filter = new FilterExpressionBuilder();
vectorStore.similaritySearch(SearchRequest.builder().query(question).topK(8)
    .filterExpression(filter.and(filter.eq("tenant_id", principal.tenantId()),
                                 filter.in("acl_group", principal.groups().toArray())).build()).build());
```

## 2. Three mistakes that leak data despite a filter

If data still leaks with a filter in place, it is usually one of these:

- The tenant is read from a param, the body or the question, so a client sees another branch by changing the value.
- The filter is built by joining strings, so user input can rewrite the condition. Use the builder as above.
- A document's permissions changed but its chunks still carry the old `acl_group`.

## 3. Test permissions with Testcontainers and a fake ChatModel

Run PostgreSQL with pgvector in Testcontainers, load documents for tenants A and B, then have a user of A ask something only B's documents can answer. A fake `ChatModel` keeps the prompt it receives, and the test fails if any chunk of B is in it.

## Follow-up questions

- **Can you take the top-k and filter in Java afterwards?** Better not. If 6 of the 8 chunks belong to other tenants you are left with 2, and one forgotten filter is a leak.
- **Is caching answers dangerous?** Yes, if the cache key doesn't include tenant and permissions.
- **Trap:** Making the prompt stricter and trusting it after a few good tries. The chunk is still in the context, so a clever question gets the data out again.
