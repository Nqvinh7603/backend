---
status: hidden
title: "Multi-tenant data design: shared tables with tenant_id, a schema per tenant, or a database per tenant?"
level: senior
access: pro
order: 450
subtopic: domain-cases
tier: extended
tags: [multi-tenant, saas, data-isolation]
posts: [sharding-chon-shard-key-va-resharding]
related: [shard-key-selection-cross-shard-queries, sql-view-vs-materialized-view]
quiz:
  question: "A SaaS uses shared tables with a `tenant_id` on every row. What is the biggest risk to guard against?"
  options:
    - "None, because a `tenant_id` foreign key filters by the logged-in tenant"
    - "Only noisy neighbors; putting `tenant_id` last in the primary key fixes it"
    - "One query forgetting to filter `tenant_id` leaks data; block it with RLS or automatic filters"
    - "The schema can no longer change, so move to a database per tenant now"
  answer: 2
  why: "Shared tables mean tenants are separated by a single `WHERE` clause; forget it once and data leaks. An FK filters nothing, and `tenant_id` should lead the key, not trail it."
  wrong:
    - "A foreign key only checks that the value exists; it filters nothing. A query without `WHERE tenant_id` still returns every tenant's rows."
    - "Noisy neighbors are real but less serious than a data leak, and `tenant_id` belongs first in the key so tenant filters use the index."
    - "A shared table can still change schema, and more easily, since one migration covers every tenant."
---

## Short answer

There are three levels: shared tables with `tenant_id`, a schema per tenant, and a database per tenant. Small tenants usually share tables, while large ones or those with legal requirements move out.

```mermaid
flowchart TD
  R["Request with tenant"] --> M["Routing table<br/>tenant → location"]
  M -->|"small tenant"| S["Shared tables<br/>tenant_id + RLS"]
  M -->|"large tenant"| SC["Own schema"]
  M -->|"legal needs"| D["Own database"]
```

**3 points to say:**

1. More separation: safer and costlier.
2. Shared tables: block a forgotten `WHERE` automatically.
3. Move big tenants out.

## 1. A missing `WHERE tenant_id` leaks data

`SELECT * FROM invoice WHERE status = 'UNPAID'` is valid SQL and passes a test with one tenant, but on a shared table it returns every customer's invoices. Don't rely on whoever writes the query to remember. PostgreSQL Row-Level Security (RLS) adds the filter for you:

```sql
ALTER TABLE invoice ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON invoice
  USING (tenant_id = current_setting('app.tenant_id')::bigint);
```

Superusers and the table owner bypass RLS, so the app must connect as a different role. `FORCE ROW LEVEL SECURITY` applies the policy to the owner too, but still doesn't stop superusers. Hibernate offers `@TenantId`, though native queries are not filtered.

Put `tenant_id` first in the key, `PRIMARY KEY (tenant_id, id)`, so tenant filters can use the index.

## 2. Separate schemas and databases cost more to run

Shared tables can hold tens of thousands of tenants, and a migration runs once. A schema each suits hundreds of tenants and a database each suits tens, because every migration has to run again for each tenant. In return, data is less likely to leak across tenants and backing up one customer is easier.

## 3. A routing table makes later moves easier

Start with shared tables. Separate a tenant when its data must stay in a specific country, it needs its own encryption key, or its load slows everyone else. With a `tenant → location` table from the start, the move doesn't touch business code.

## Follow-up questions

- **How do you move a big tenant to its own DB?** Copy by `tenant_id`, catch up on changes with CDC, then update the routing table.
- **Where do cross-tenant reports run?** A separate analytics store, not the operational DB.
- **Trap:** With a session-level `SET` behind PgBouncer in transaction mode, the tenant id can carry over into another request. Use `SET LOCAL` in every transaction.
